'use client';
import { mbFetch } from '@/lib/mbFetch';
import { useEffect, useMemo, useRef, useState } from 'react';
import { uid, useStore } from '@/lib/store';
import { normalize } from '@/lib/match';
import { PREVIEW } from '@/lib/store';
import { bestAlbums, Busy, findArtists, searchAll, type BestAlbum, type SearchAlbum, type SearchArtist } from '@/lib/mbSearch';
import type { Profile } from '@/lib/types';
import { Avatar, CloseButton, Cover, Info } from './ui';
import { useAppUi } from './appui';
import { genitive } from '@/lib/text';

// Sök: fritext mot MusicBrainz (öppen musikdatabas) direkt från telefonen, artistens bästa
// album enligt MusicBrainz-betyg, och sökländer till Tradera, Blocket och Discogs.

type Result = { artists: SearchArtist[]; albums: SearchAlbum[] };
type Best = { artist: string; albums: BestAlbum[] };

const key = (artist: string, title: string) => normalize(artist) + '|' + normalize(title);

export function shopLinks(artist: string, title: string) {
  const q = encodeURIComponent(`${artist} ${title}`);
  return [
    { label: 'Tradera', href: `https://www.tradera.com/search?q=${q}%20vinyl` },
    { label: 'Blocket', href: `https://www.blocket.se/recommerce/forsale/search?q=${q}%20vinyl` },
    { label: 'Discogs', href: `https://www.discogs.com/search/?q=${q}&type=all&format_exact=Vinyl` },
    { label: 'Spotify', href: `https://open.spotify.com/search/${q}` },
  ];
}

export function SokTab() {
  const { data, me, dispatch } = useStore();
  const { setTab, announceAdded } = useAppUi();
  const [q, setQ] = useState('');
  const [qa, setQa] = useState('');
  const [pick, setPick] = useState<SearchArtist[] | null>(null);
  const [res, setRes] = useState<Result | null>(null);
  const [best, setBest] = useState<Best | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const seq = useRef(0);

  // Vad jag och vännerna redan har, per artist + titel.
  const mine = useMemo(() => {
    const m = new Map<string, 'owned' | 'wanted'>();
    for (const r of data.records) {
      if (r.ownerId !== me.id) continue;
      const rel = data.releases.find((x) => x.id === r.releaseId);
      if (!rel) continue;
      const k = key(rel.artist, rel.title);
      if (m.get(k) !== 'owned') m.set(k, r.status);
    }
    return m;
  }, [data, me.id]);
  const friendsOwning = useMemo(() => {
    const m = new Map<string, Profile[]>();
    for (const r of data.records) {
      if (r.ownerId === me.id || r.status !== 'owned') continue;
      const rel = data.releases.find((x) => x.id === r.releaseId);
      const p = data.profiles.find((x) => x.id === r.ownerId);
      if (!rel || !p) continue;
      const k = key(rel.artist, rel.title);
      const list = m.get(k) ?? [];
      if (!list.includes(p)) list.push(p);
      m.set(k, list);
    }
    return m;
  }, [data, me.id]);

  const run = async (job: () => Promise<unknown>, onOk: (d: unknown) => void) => {
    const n = ++seq.current;
    setLoading(true);
    setError(null);
    try {
      const d = await job();
      if (n === seq.current) onOk(d);
    } catch (e) {
      if (n !== seq.current) return;
      setError(e instanceof Busy ? 'Musikdatabasen är upptagen just nu. Försök igen om en minut.' : 'Sökningen fungerade inte just nu. Kontrollera internet och försök igen.');
    } finally {
      if (n === seq.current) setLoading(false);
    }
  };

  const offline = () => {
    if (!PREVIEW) return false;
    setError('Sökningen fungerar i den riktiga appen, inte i förhandsvisningen.');
    return true;
  };

  // Sök LP-utgåvor: artist och/eller album.
  const searchAlbums = () => {
    const t = q.trim();
    if (t.length < 2 || offline()) return;
    setBest(null);
    setPick(null);
    run(() => searchAll(mbFetch, t), (d) => setRes(d as Result));
  };

  // Artistens bästa album: hitta artisten, välj själv om flera heter likadant.
  const searchBest = () => {
    const t = qa.trim();
    if (t.length < 2 || offline()) return;
    setRes(null);
    setPick(null);
    run(
      () => findArtists(mbFetch, t),
      (d) => {
        const artists = d as SearchArtist[];
        const words = normalize(t).split(' ').filter(Boolean);
        const strong = artists.filter((a) => words.every((w) => normalize(a.name).includes(w)));
        const first = strong[0] ?? artists[0];
        if (first) {
          showBest(first);
          setPick(artists.filter((a) => a.mbid !== first.mbid));
        } else setError('Ingen artist med det namnet hittades. Prova att stava på ett annat sätt.');
      },
    );
  };

  const showBest = (a: SearchArtist) => {
    setBest({ artist: a.name, albums: [] });
    setOpen(null);
    run(() => bestAlbums(mbFetch, a.mbid), (d) => setBest(d as Best));
  };

  const add = (al: SearchAlbum, status: 'owned' | 'wanted') => {
    if (mine.has(key(al.artist, al.title))) return;
    const id = uid();
    dispatch({
      type: 'addRecord',
      id,
      status,
      condition: 'inte_bedomt',
      release: { artist: al.artist, title: al.title, year: al.year, mbReleaseGroupId: al.mbid },
    });
    announceAdded(id, status);
    setTab('samlingen');
  };

  const row = (al: SearchAlbum | BestAlbum, rank?: number) => {
    const k = key(al.artist, al.title);
    const have = mine.get(k);
    const friends = friendsOwning.get(k) ?? [];
    const isOpen = open === al.mbid;
    const rating = 'rating' in al ? al.rating : null;
    return (
      <li key={al.mbid} className={'srow' + (isOpen ? ' open' : '')}>
        <button type="button" className="srow-main" onClick={() => setOpen(isOpen ? null : al.mbid)} aria-expanded={isOpen}>
          {rank !== undefined && <span className="srank">{rank}</span>}
          <span className="sthumb">
            <Cover release={{ artist: al.artist, title: al.title }} />
            {friends.length > 0 && (
              <span className="sfriends">
                <Avatar profile={friends[0]} size={20} />
              </span>
            )}
          </span>
          <span className="stext">
            <b>{al.title}</b>
            <span className="muted small">
              {al.artist}
              {al.year ? ` · ${al.year}` : ''}
              {al.type !== 'Album' ? ` · ${al.type}` : ''}
              {rating !== null && 'votes' in al ? ` · ★ ${rating.toFixed(1)} (${al.votes})` : ''}
            </span>
            {have && <span className="sbadge">{have === 'owned' ? 'Du äger den' : 'På din önskelista'}</span>}
          </span>
        </button>
        {isOpen && (
          <div className="sdetail">
            {friends.length > 0 && <p className="muted small">Ägs av {friends.map((p) => p.name).join(', ')}</p>}
            {!have && (
              <div className="row-btns">
                <button type="button" className="btn btn-green btn-sm" onClick={() => add(al, 'owned')}>
                  Jag äger den
                </button>
                <button type="button" className="btn btn-green btn-sm" onClick={() => add(al, 'wanted')}>
                  Lägg till i önskelistan
                </button>
              </div>
            )}
            <div className="chips">
              {shopLinks(al.artist, al.title).map((l) => (
                <a key={l.label} className="chip" href={l.href} target="_blank" rel="noreferrer">
                  {l.label} ↗
                </a>
              ))}
            </div>
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="page">
      <h1 className="tab-title">Sök</h1>
      <section className="card search-card">
        <h2>
          Sök skivor på nätet <Info text="Svaren kommer från MusicBrainz, en öppen musikdatabas. Tryck på ett album för att lägga till det i samlingen eller önskelistan, eller leta efter det hos Tradera, Blocket och Discogs." />
        </h2>
        <div className="subcard">
          <h3>
            Artistens bästa album <Info text="Visar artistens studioalbum sorterade efter betyg från MusicBrainz användare. Album med få röster räknas försiktigt." />
          </h3>
          <form
            className="search-row"
            onSubmit={(e) => {
              e.preventDefault();
              searchBest();
            }}
          >
            <input type="search" inputMode="search" enterKeyHint="search" placeholder="Artist" value={qa} onChange={(e) => setQa(e.target.value)} aria-label="Artist" />
            <button type="submit" className="btn btn-green" disabled={qa.trim().length < 2 || loading}>
              Visa bästa album
            </button>
          </form>
        </div>
        <div className="subcard">
          <h3>
            Sök LP-utgåvor på nätet <Info text="Skriv artist, album eller båda. Du får album som finns på vinyl-LP, med år och typ." />
          </h3>
          <form
            className="search-row"
            onSubmit={(e) => {
              e.preventDefault();
              searchAlbums();
            }}
          >
            <input type="search" inputMode="search" enterKeyHint="search" placeholder="Artist och/eller album" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Artist och/eller album" />
            <button type="submit" className="btn btn-green" disabled={q.trim().length < 2 || loading}>
              Sök
            </button>
          </form>
        </div>
      </section>

      {loading && <p className="status-box">Söker …</p>}
      {error && <p className="status-box">{error}</p>}

      {pick && pick.length > 0 && best && (
        <section className="card">
          <h2>Menade du någon annan?</h2>
          <div className="chips">
            {pick.map((a) => (
              <button key={a.mbid} type="button" className="chip on" onClick={() => { setPick((p) => [...(p ?? []).filter((x) => x.mbid !== a.mbid)]); showBest(a); }}>
                {a.name}
                {a.info ? ` (${a.info})` : ''}
              </button>
            ))}
          </div>
        </section>
      )}
      {best ? (
        <section className="card">
          <div className="sheet-head">
            <h2>{best.artist ? `${genitive(best.artist)} bästa album` : 'Bästa album'}</h2>
            <CloseButton onClick={() => setBest(null)} />
          </div>
          <p className="muted small">
            Studioalbum sorterade efter betyg från MusicBrainz användare. Album med få röster räknas försiktigt. Källa: MusicBrainz.
          </p>
          {!loading && best.albums.length === 0 && !error && <p className="muted">Inga album hittades.</p>}
          <ul className="slist">{best.albums.map((al, i) => row(al, i + 1))}</ul>
        </section>
      ) : (
        res && (
          <>
            {res.artists.length > 0 && (
              <div className="chips">
                {res.artists.map((a) => (
                  <button key={a.mbid} type="button" className="chip on" onClick={() => { setPick((p) => [...(p ?? []).filter((x) => x.mbid !== a.mbid)]); showBest(a); }}>
                    ★ {genitive(a.name)} bästa album{a.info ? ` (${a.info})` : ''}
                  </button>
                ))}
              </div>
            )}
            {res.albums.length === 0 && res.artists.length === 0 ? (
              <p className="muted">Inget hittades. Prova att stava på ett annat sätt eller skriv bara artisten.</p>
            ) : (
              <ul className="slist">{res.albums.map((al) => row(al))}</ul>
            )}
          </>
        )
      )}
    </div>
  );
}

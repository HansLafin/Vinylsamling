'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { uid, useStore } from '@/lib/store';
import { normalize } from '@/lib/match';
import { dbEnabled } from '@/lib/db';
import { bestAlbums, Busy, searchAll, type BestAlbum, type SearchAlbum, type SearchArtist } from '@/lib/mbSearch';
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

  // Sök en stund efter att man slutat skriva, inte för varje bokstav.
  useEffect(() => {
    const t = q.trim();
    if (t.length < 2) {
      seq.current++;
      setRes(null);
      setLoading(false);
      setError(null);
      return;
    }
    if (!dbEnabled) {
      setError('Sökningen fungerar i den riktiga appen, inte i förhandsvisningen.');
      return;
    }
    const h = setTimeout(() => run(() => searchAll((u, i) => fetch(u, i), t), (d) => setRes(d as Result)), 700);
    return () => clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const clear = () => {
    setQ('');
    setRes(null);
    setBest(null);
    setOpen(null);
  };
  const showBest = (a: SearchArtist) => {
    setBest({ artist: a.name, albums: [] });
    setOpen(null);
    run(() => bestAlbums((u, i) => fetch(u, i), a.mbid), (d) => setBest(d as Best));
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
      <div className="search">
        <input
          type="search"
          inputMode="search"
          enterKeyHint="search"
          placeholder="Artist eller album"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setBest(null);
          }}
          aria-label="Sök artist eller album"
        />
        {q && (
          <button type="button" className="clear" aria-label="Rensa sökningen" onClick={clear}>
            ✕
          </button>
        )}
      </div>
      <p className="muted small">
        Sök på artist eller album. Svaren kommer från MusicBrainz, en öppen musikdatabas.{' '}
        <Info text="Tryck på ett album för att lägga till det eller leta efter det hos Tradera, Blocket och Discogs. Tryck på en artist för att se artistens bästa album enligt betyg från MusicBrainz användare." />
      </p>

      {loading && <p className="status-box">Söker …</p>}
      {error && <p className="status-box">{error}</p>}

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
                  <button key={a.mbid} type="button" className="chip on" onClick={() => showBest(a)}>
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

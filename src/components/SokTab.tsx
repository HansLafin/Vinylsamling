'use client';
import { criticsBest, type CriticAlbum } from '@/lib/critics';
import { mbFetch } from '@/lib/mbFetch';
import { useEffect, useMemo, useRef, useState } from 'react';
import { uid, useStore } from '@/lib/store';
import { normalize } from '@/lib/match';
import { PREVIEW } from '@/lib/store';
import { bestAlbums, Busy, findArtists, searchAll, type BestAlbum, type SearchAlbum, type SearchArtist } from '@/lib/mbSearch';
import { albumPrice, artistCandidates, type AlbumPrice, discogsBest, deezerAlbums, deezerArtists, deezerBest, discogsPrices, discogsVinyl, type VinylRelease } from '@/lib/webSearch';
import { DiscogsError } from '@/lib/discogs';
import { SpotifyButton, prefetchSpotify } from './SpotifyButton';
import type { Profile } from '@/lib/types';
import { Avatar, CloseButton, Cover, Info } from './ui';
import { useAppUi } from './appui';
import { genitive } from '@/lib/text';

// Sök: fritext mot MusicBrainz (öppen musikdatabas) direkt från telefonen, artistens bästa
// album enligt MusicBrainz-betyg, och sökländer till Tradera, Blocket och Discogs.

type Result = { artists: SearchArtist[]; albums: SearchAlbum[]; source: 'MusicBrainz' | 'Deezer'; note?: string; suggest?: string[] };
type Vinyl = { state: 'loading' | 'done' | 'error' | 'notoken'; list: VinylRelease[]; msg?: string };
type Best = { artist: string; albums: BestAlbum[]; note?: string };

const key = (artist: string, title: string) => normalize(artist) + '|' + normalize(title);

/** Populära album först: Deezers ordning (efter lyssningar), med MusicBrainz uppgifter när samma album finns där. */
function mergeByPopularity(mb: SearchAlbum[], dz: SearchAlbum[]): SearchAlbum[] {
  const byKey = new Map(mb.map((a) => [key(a.artist, a.title), a]));
  const out: SearchAlbum[] = [];
  const used = new Set<string>();
  for (const d of dz.slice(0, 8)) {
    const k = key(d.artist, d.title);
    if (used.has(k)) continue;
    used.add(k);
    out.push(byKey.get(k) ?? d);
  }
  for (const a of mb) {
    const k = key(a.artist, a.title);
    if (!used.has(k)) {
      used.add(k);
      out.push(a);
    }
  }
  return out.slice(0, 20);
}

export function shopLinks(artist: string, title: string) {
  const q = encodeURIComponent(`${artist} ${title}`);
  return [
    { label: 'Tradera', href: `https://www.tradera.com/search?q=${q}%20vinyl` },
    { label: 'Blocket', href: `https://www.blocket.se/recommerce/forsale/search?q=${q}%20vinyl` },
    { label: 'Discogs', href: `https://www.discogs.com/search/?q=${q}&type=all&format_exact=Vinyl` },
    { label: 'eBay', href: `https://www.ebay.com/sch/i.html?_nkw=${q}%20vinyl%20lp` },
  ];
}

const kr = (p: { value: number; currency: string }) => `${Math.round(p.value)} ${p.currency === 'SEK' ? 'kr' : p.currency}`;

/** Var finns skivan, och till vilket pris? Bara Discogs-priset hämtas automatiskt (med din nyckel). */
function PriceBox({ artist, title, token }: { artist: string; title: string; token?: string | null }) {
  const [p, setP] = useState<AlbumPrice | 'loading' | 'error' | null>(null);
  useEffect(() => {
    if (!token || PREVIEW) return;
    let live = true;
    setP('loading');
    albumPrice(fetch, token, artist, title).then((x) => live && setP(x), () => live && setP('error'));
    return () => {
      live = false;
    };
  }, [artist, title, token]);
  const links = shopLinks(artist, title);
  return (
    <div className="pricebox">
      <p className="pricebox-head">
        <b>Köp den</b>{' '}
        <Info text="Bara Discogs-priset hämtas automatiskt, med din egen Discogs-nyckel. Alla utgåvor visar lägsta priset bland de vanligaste vinylutgåvorna just nu, begagnade och nya, plus frakt. Nyaste pressningen visar lägsta priset för den senaste vinylutgåvan. Där säljs ofta nya, oöppnade ex, så det ger en bra bild av vad en nypressad LP kostar. Det är Discogs-säljarnas pris, inte butikernas. Tradera, Blocket och eBay har ingen öppen tjänst för appen, så de knapparna öppnar deras egen sökning på skivan." />
      </p>
      <div className="price-line">
        <span>Discogs, alla utgåvor</span>
        <span className="vprice">
          {!token
            ? 'Lägg in Discogs-nyckeln under Min profil för pris'
            : p === 'loading'
              ? 'Hämtar pris …'
              : p === 'error' || !p
                ? 'Pris kunde inte hämtas'
                : p.lowest
                  ? `Från ${kr(p.lowest)} · ${p.forSale} till salu`
                  : 'Ingen till salu just nu'}
        </span>
      </div>
      {token && p && typeof p === 'object' && p.newest && (
        <div className="price-line">
          <span>Nyaste pressningen ({p.newest.year})</span>
          <a className="vprice" href={p.newest.url} target="_blank" rel="noreferrer">
            {p.newest.lowest && p.newest.forSale ? `Från ${kr(p.newest.lowest)} · ${p.newest.forSale} till salu ↗` : 'Ingen till salu just nu ↗'}
          </a>
        </div>
      )}
      <div className="shop-btns">
        {links.map((l) => (
          <a key={l.label} className="btn btn-dark btn-sm" href={l.href} target="_blank" rel="noreferrer">
            Visa på {l.label} ↗
          </a>
        ))}
      </div>
      {token && (
        <p className="muted small">
          <a href="https://www.discogs.com" target="_blank" rel="noreferrer">
            Data provided by Discogs
          </a>
        </p>
      )}
    </div>
  );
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
  const [vinyl, setVinyl] = useState<Vinyl | null>(null);
  const [lastQ, setLastQ] = useState('');
  const [suggest, setSuggest] = useState<string[] | null>(null);
  const [suggestKind, setSuggestKind] = useState<'best' | 'lp'>('lp');
  const seq = useRef(0);
  const token = data.settings?.discogsToken;
  // Tömmer båda sökrutorna och alla träffar. En sökning som pågår räknas inte längre.
  const clearAll = () => {
    seq.current++;
    setQ('');
    setQa('');
    setPick(null);
    setRes(null);
    setBest(null);
    setLoading(false);
    setError(null);
    setOpen(null);
    setVinyl(null);
    setLastQ('');
    setSuggest(null);
  };
  // Letar upp Spotify-albumen för de översta träffarna i förväg, så att ▶ oftast öppnar albumet direkt.
  const preSig = [...(best?.albums ?? []).slice(0, 6), ...(res?.albums ?? []).slice(0, 6)].map((a) => `${a.artist}|${a.title}`).join('~');
  useEffect(() => {
    if (!preSig) return;
    let live = true;
    const list = preSig.split('~').map((x) => ({ artist: x.split('|')[0], title: x.split('|')[1] }));
    const t = setTimeout(() => prefetchSpotify(list, () => live), 1500);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [preSig]);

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
      setError(e instanceof Busy ? 'Ingen av källorna svarade just nu. Kontrollera internet och försök igen om en minut.' : 'Sökningen fungerade inte just nu. Kontrollera internet och försök igen.');
    } finally {
      if (n === seq.current) setLoading(false);
    }
  };

  const offline = () => {
    if (!PREVIEW) return false;
    setError('Sökningen fungerar i den riktiga appen, inte i förhandsvisningen.');
    return true;
  };

  // Sök LP-utgåvor: MusicBrainz (album), Discogs (vinylutgåvor och pris), Tradera och Blocket (länkar).
  // Är MusicBrainz upptaget eller hittar inget prövar vi felstavning och sedan Deezer.
  const searchAlbums = (text?: string) => {
    const t = (text ?? q).trim();
    if (t.length < 2 || offline()) return;
    if (text) setQ(text);
    setBest(null);
    setPick(null);
    setRes(null);
    setSuggest(null);
    setOpen(null);
    setLastQ(t);
    run(
      async (): Promise<Result> => {
        // Deezer parallellt: snabb, och sorterar efter hur populärt albumet är.
        const dzP = deezerAlbums(t).catch(() => [] as SearchAlbum[]);
        const candP = artistCandidates(t).catch(() => [] as string[]);
        let busyMb = false;
        let mb: Result | null = null;
        try {
          // MusicBrainz får högst 6 sekunder; annars svarar de andra källorna.
          const r = await Promise.race([searchAll(mbFetch, t), new Promise<never>((_, rej) => setTimeout(() => rej(new Busy('långsam')), 6000))]);
          if (r.albums.length >= 3 || r.artists.length) mb = { ...r, source: 'MusicBrainz' };
          else {
            const z = await searchAll(mbFetch, t, true);
            if (z.albums.length || z.artists.length) mb = { ...z, source: 'MusicBrainz', note: `Inget hittades för "${t}". Här är träffar med liknande stavning.` };
          }
        } catch (e) {
          // Upptaget eller nås inte: Deezer får svara i stället.
          busyMb = true;
          if (!(e instanceof Busy)) console.warn('MusicBrainz', e);
        }
        const [dz, names] = await Promise.all([dzP, candP]);
        // Felstavat? Föreslå artisten som troligen menas ("Kizz" ger KISS).
        const words = normalize(t).split(' ').filter(Boolean);
        const suggest = names.filter((n) => !words.every((w) => normalize(n).includes(w))).slice(0, 3);
        if (mb) return { ...mb, albums: mergeByPopularity(mb.albums, dz), suggest };
        if (dz.length) return { artists: [], albums: dz, source: 'Deezer', note: undefined, suggest };
        if (names.length) return { artists: [], albums: [], source: 'Deezer', suggest: names.slice(0, 3) };
        if (busyMb) throw new Busy('upptaget');
        return { artists: [], albums: [], source: 'MusicBrainz', suggest: [] };
      },
      (d) => {
        const r = d as Result;
        setRes(r);
        if (r.suggest?.length) {
          setSuggestKind('lp');
          setSuggest(r.suggest);
        }
      },
    );
    if (!token) setVinyl({ state: 'notoken', list: [] });
    else {
      const n = seq.current;
      setVinyl({ state: 'loading', list: [] });
      discogsVinyl(fetch, token, t)
        .then((list) => {
          if (n !== seq.current) return;
          setVinyl({ state: 'done', list });
          return discogsPrices(fetch, token, list, (r) => {
            if (n === seq.current) setVinyl((v) => (v ? { ...v, list: v.list.map((x) => (x.id === r.id ? r : x)) } : v));
          });
        })
        .catch((e) => n === seq.current && setVinyl({ state: 'error', list: [], msg: e instanceof DiscogsError ? e.message : 'Discogs svarade inte just nu.' }));
    }
  };

  // Artistens bästa album: hitta artisten, välj själv om flera heter likadant. Tål felstavning.
  const searchBest = (text?: string) => {
    const t = (text ?? qa).trim();
    if (t.length < 2 || offline()) return;
    if (text) setQa(text);
    setRes(null);
    setPick(null);
    setBest(null);
    setVinyl(null);
    setSuggest(null);
    // Först kritikernas bild (Wikidata). Vet den inte nog: Discogs-betyg med nyckel, annars MusicBrainz.
    const n0 = ++seq.current;
    setLoading(true);
    setError(null);
    // Vilken artist menas? Tål felstavning ("Kizz" ger KISS, "Springsteen" ger Bruce Springsteen).
    // Sedan kritikernas bild. Vet den inte nog: Discogs-betyg med nyckel, annars MusicBrainz, sist Deezer.
    (async () => {
      const names = await artistCandidates(t).catch(() => [] as string[]);
      const main = names[0] ?? t;
      const tries = [...new Set([main, t])];
      let c: Awaited<ReturnType<typeof criticsBest>> = null;
      for (const name of tries) {
        c = await criticsBest(name).catch(() => null);
        if (c && c.albums.length >= 3) break;
        c = null;
      }
      return { names, main, c };
    })().then(({ names, main, c }) => {
      if (n0 !== seq.current) return;
      setLoading(false);
      const others = names.filter((x) => normalize(x) !== normalize(c?.artist ?? main));
      if (c) setBest({ artist: c.artist, albums: c.albums, note: 'Bäst först: de mest hyllade och omskrivna albumen, med kritikernas betyg när de finns.' });
      else otherBest(main);
      if (others.length) {
        setSuggestKind('best');
        setSuggest(others);
      }
    });
  };

  const otherBest = (t: string) => {
    if (token) {
      const n = ++seq.current;
      setLoading(true);
      setError(null);
      discogsBest(fetch, token, t, (b) => {
        if (n !== seq.current) return;
        setLoading(false);
        const rated = b.albums.filter((a) => a.rating !== null).length;
        setBest({ artist: b.artist, albums: b.albums, note: b.done ? 'Betyg från Discogs användare, bäst först.' : `Hämtar betyg … (${rated} av ${b.albums.length})` });
      })
        .then((ok) => {
          if (!ok && n === seq.current) mbBest(t);
        })
        .catch(() => n === seq.current && mbBest(t));
      return;
    }
    mbBest(t);
  };

  const mbBest = (t: string) => {
    run(
      async () => {
        try {
          let artists = await findArtists(mbFetch, t);
          let fuzzy = false;
          if (!artists.length) {
            artists = await findArtists(mbFetch, t, true);
            fuzzy = true;
          }
          if (!artists.length) return { artists, fuzzy, alt: await deezerArtists(t).catch(() => []), chosen: null };
          // Flera artister kan passa ("Kizz" och KISS). Välj den vars album flest har betygsatt.
          let chosen: { a: SearchArtist; b: Best; votes: number } | null = null;
          for (const a of artists.slice(0, 3)) {
            const b = await bestAlbums(mbFetch, a.mbid);
            const votes = b.albums.reduce((n, x) => n + x.votes, 0);
            if (!chosen || votes > chosen.votes) chosen = { a, b, votes };
            if (votes >= 40) break;
          }
          return { artists, fuzzy, alt: [], chosen };
        } catch (e) {
          // MusicBrainz upptaget eller nås inte: visa artistens mest sparade album på Deezer i stället.
          const dz = await deezerBest(t).catch(() => null);
          if (!dz || !dz.albums.length) throw e;
          const a: SearchArtist = { mbid: 'deezer', name: dz.artist, info: null };
          return { artists: [a], fuzzy: false, alt: [], chosen: { a, b: { artist: dz.artist, albums: dz.albums.map((x) => ({ ...x, rating: null, votes: 0 })), note: 'Sorterade efter hur populära de är.' }, votes: 0 } };
        }
      },
      (d) => {
        const { artists, fuzzy, alt, chosen } = d as { artists: SearchArtist[]; fuzzy: boolean; alt: string[]; chosen: { a: SearchArtist; b: Best } | null };
        if (chosen) {
          setBest({ artist: chosen.b.artist || chosen.a.name, albums: chosen.b.albums, note: chosen.b.note });
          setOpen(null);
          setPick(artists.filter((a) => a.mbid !== chosen.a.mbid));
          if (fuzzy) setSuggest([]);
        } else if (alt.length) {
          setSuggestKind('best');
          setSuggest(alt);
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
      release: { artist: al.artist, title: al.title, year: al.year, ...(/^[0-9a-f-]{36}$/.test(al.mbid) ? { mbReleaseGroupId: al.mbid } : {}) },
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
        <div className="srow-head">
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
              {'critics' in al
                ? (al as CriticAlbum).critic !== null
                  ? ` · ★ ${(al as CriticAlbum).critic!.toFixed(1).replace('.', ',')} hos kritiker`
                  : ''
                : rating !== null && 'votes' in al
                  ? ` · ★ ${rating.toFixed(1).replace('.', ',')} (${al.votes} röster)`
                  : ''}
            </span>
            {have && <span className="sbadge">{have === 'owned' ? 'Du äger den' : 'På din önskelista'}</span>}
          </span>
        </button>
        <SpotifyButton className="play-round" artist={al.artist} title={al.title}>
          ▶
        </SpotifyButton>
        </div>
        {isOpen && (
          <div className="sdetail">
            {friends.length > 0 && <p className="muted small">Ägs av {friends.map((p) => p.name).join(', ')}</p>}
            <SpotifyButton className="btn btn-green btn-sm" artist={al.artist} title={al.title} busyLabel="Letar upp albumet …">
              ▶ Öppna i Spotify
            </SpotifyButton>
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
            <PriceBox artist={al.artist} title={al.title} token={token} />
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="page">
      {(q || qa || res || best || pick || error || suggest || vinyl || loading) && (
        <div className="float-top">
          <button type="button" className="btn btn-green btn-clear-search" onClick={clearAll}>
            ✕ Rensa sökning
          </button>
        </div>
      )}
      <h1 className="tab-title">Sök</h1>
      <section className="card search-card">
        <h2>
          Sök skivor på nätet <Info text="Appen letar i flera öppna musikdatabaser och hos Discogs, Tradera och Blocket. Felstavningar går bra, appen föreslår vad du kanske menade. Tryck på ett album för att lyssna, lägga till det eller leta hos butikerna." />
        </h2>
        <div className="subcard">
          <h3>
            Artistens bästa album <Info text="Visar artistens studioalbum, bäst först, efter vad andra skivsamlare tycker. Album med få röster räknas försiktigt." />
          </h3>
          <form
            className="search-row"
            onSubmit={(e) => {
              e.preventDefault();
              if (loading) return;
              if (qa.trim().length < 2) {
                setError('Skriv en artist först, minst två bokstäver.');
                (e.currentTarget.querySelector('input') as HTMLInputElement | null)?.focus();
                return;
              }
              searchBest();
            }}
          >
            <input type="search" inputMode="search" enterKeyHint="search" placeholder="Artist" value={qa} onChange={(e) => setQa(e.target.value)} aria-label="Artist" />
            <button type="submit" className="btn btn-green">
              Visa bästa album
            </button>
          </form>
        </div>
        <div className="subcard">
          <h3>
            Sök LP-utgåvor på nätet <Info text="Skriv artist, album eller båda, till exempel The River. Du får albumen, vinylutgåvorna på Discogs med pris, och knappar till Tradera och Blocket." />
          </h3>
          <form
            className="search-row"
            onSubmit={(e) => {
              e.preventDefault();
              if (loading) return;
              if (q.trim().length < 2) {
                setError('Skriv en artist eller ett album först, minst två bokstäver.');
                (e.currentTarget.querySelector('input') as HTMLInputElement | null)?.focus();
                return;
              }
              searchAlbums();
            }}
          >
            <input type="search" inputMode="search" enterKeyHint="search" placeholder="Artist och/eller album" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Artist och/eller album" />
            <button type="submit" className="btn btn-green">
              Sök
            </button>
          </form>
        </div>
      </section>

      {loading && <p className="status-box">Söker …</p>}
      {error && <p className="status-box">{error}</p>}

      {suggest && suggest.length > 0 && (
        <section className="card">
          <h2>{best || res?.albums.length ? "Menade du någon annan?" : "Menade du?"}</h2>
          <div className="chips">
            {suggest.map((name) => (
              <button key={name} type="button" className="chip on" onClick={() => (suggestKind === 'best' ? searchBest(name) : searchAlbums(name))}>
                {name}
              </button>
            ))}
          </div>
        </section>
      )}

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
            <h2>
              {best.artist ? `${genitive(best.artist)} bästa album` : 'Bästa album'}{' '}
              <Info text="Studioalbum, bäst först. I första hand efter hur hyllade och omskrivna albumen är och vad kritikerna gett för betyg. Saknas det används betyg från andra skivsamlare. Knapparna öppnar sajter med fler betyg. Tryck på ett album för att lyssna eller lägga till det." />
            </h2>
            <CloseButton onClick={() => setBest(null)} />
          </div>
          {suggest && suggest.length === 0 && <p className="muted small">Visar träffar med liknande stavning.</p>}
          {best.note && <p className="muted small">{best.note}</p>}
          {best.artist && (
            <div className="shop-btns">
              <a className="btn btn-dark btn-sm" href={`https://rateyourmusic.com/search?searchtype=a&searchterm=${encodeURIComponent(best.artist)}`} target="_blank" rel="noopener">
                Rate Your Music ↗
              </a>
              <a className="btn btn-dark btn-sm" href={`https://www.albumoftheyear.org/search/?q=${encodeURIComponent(best.artist)}`} target="_blank" rel="noopener">
                Album of the Year ↗
              </a>
              <a className="btn btn-dark btn-sm" href={`https://www.metacritic.com/search/${encodeURIComponent(best.artist)}/?category=13`} target="_blank" rel="noopener">
                Metacritic ↗
              </a>
            </div>
          )}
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
            <section className="card">
              <h2>
                Album <Info text={`Albumen som matchar din sökning, LP-album först. Tryck på ett album för att lyssna, lägga till det eller leta hos butikerna.`} />
              </h2>
              {res.note && <p className="muted small">{res.note}</p>}
              {res.albums.length === 0 && res.artists.length === 0 ? (
                <p className="muted">Inget hittades. Prova att stava på ett annat sätt eller skriv bara artisten.</p>
              ) : (
                <ul className="slist">{res.albums.map((al) => row(al))}</ul>
              )}
            </section>
          </>
        )
      )}

      {lastQ && !best && (res || vinyl) && (
        <>
          <section className="card">
            <h2>
              Vinylutgåvor på Discogs <Info text="Discogs är världens största register över skivutgåvor och en marknadsplats. Här ser du olika pressningar av skivan, med land, katalognummer och lägsta pris just nu. Priserna hämtas färskt varje gång." />
            </h2>
            {vinyl?.state === 'notoken' && (
              <p className="muted small">Lägg in din gratis Discogs-nyckel under Min profil, så visas utgåvor och priser här.</p>
            )}
            {vinyl?.state === 'loading' && <p className="status-box">Hämtar från Discogs …</p>}
            {vinyl?.state === 'error' && <p className="status-box">{vinyl.msg}</p>}
            {vinyl?.state === 'done' && vinyl.list.length === 0 && <p className="muted small">Discogs hittade ingen vinylutgåva för "{lastQ}".</p>}
            {vinyl && vinyl.list.length > 0 && (
              <ul className="slist">
                {vinyl.list.map((v) => (
                  <li key={v.id} className="srow">
                    <a className="srow-main" href={v.url} target="_blank" rel="noreferrer">
                      <span className="sthumb">{v.thumb ? <img src={v.thumb} alt="" loading="lazy" /> : <span className="vthumb-empty" />}</span>
                      <span className="stext">
                        <b>{v.title}</b>
                        <span className="muted small">{[v.year, v.country, v.label, v.catno].filter(Boolean).join(' · ')}</span>
                        {v.format && <span className="muted small">{v.format}</span>}
                        <span className="vprice">
                          {!v.priced ? (vinyl.list.indexOf(v) < 6 ? 'Hämtar pris …' : 'Se pris på Discogs ↗') : v.lowest && v.forSale ? `Från ${Math.round(v.lowest.value)} ${v.lowest.currency === 'SEK' ? 'kr' : v.lowest.currency} · ${v.forSale} till salu` : 'Ingen till salu just nu'}
                        </span>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
            {token && (
              <p className="muted small">
                <a href="https://www.discogs.com" target="_blank" rel="noreferrer">
                  Data provided by Discogs
                </a>
              </p>
            )}
          </section>

          <section className="card">
            <h2>
              Tradera och Blocket <Info text="Tradera och Blocket har ingen öppen tjänst som appen får hämta annonser från. Knapparna öppnar deras egen sökning på just din sökning, med vinyl." />
            </h2>
            <div className="shop-cards">
              <a className="shop-card" href={`https://www.tradera.com/search?q=${encodeURIComponent(lastQ + ' vinyl')}`} target="_blank" rel="noreferrer">
                <b>Tradera</b>
                <span className="muted small">Auktioner och köp nu</span>
                <span className="btn btn-green btn-sm">Se annonser ↗</span>
              </a>
              <a className="shop-card" href={`https://www.blocket.se/recommerce/forsale/search?q=${encodeURIComponent(lastQ + ' vinyl')}`} target="_blank" rel="noreferrer">
                <b>Blocket</b>
                <span className="muted small">Privatpersoner i hela Sverige</span>
                <span className="btn btn-green btn-sm">Se annonser ↗</span>
              </a>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

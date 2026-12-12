import { normalize } from './match';

// Hittar omslag och Spotify-album för artist + titel, utan nycklar:
// 1. iTunes Search API ger albumet och omslaget (600 px).
// 2. Odesli (song.link) översätter albumet till Spotify-albumet.
// Reserv för omslag: MusicBrainz + Cover Art Archive.
// Behaviour-lärdomen: sök på artist + titel utan utgåveord, välj vanliga albumet före deluxe,
// och returnera hellre "hittades inte" än fel album.

export interface AlbumInfo {
  coverUrl: string | null;
  spotifyAlbumId: string | null;
  source: string[];
}

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

const UA = 'Vinylsamling/0.1 ( https://vinylsamling.netlify.app )';
const EDITION = /\b(remaster(ed)?|deluxe|super deluxe|expanded|anniversary|edition|bonus|version|reissue)\b/i;

export function cleanTitle(t: string): string {
  return t
    .replace(/\((?=[^)]*(remaster|deluxe|edition|anniversary|expanded|bonus|version))[^)]*\)/gi, '')
    .replace(/\[(?=[^\]]*(remaster|deluxe|edition|anniversary|expanded|bonus|version))[^\]]*\]/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

interface ItunesAlbum {
  artistName: string;
  collectionName: string;
  artworkUrl100?: string;
  collectionViewUrl?: string;
  collectionType?: string;
  trackCount?: number;
}

/** Välj bästa träff: rätt artist, rätt titel, vanliga albumet före deluxe. */
export function pickItunes(results: ItunesAlbum[], artist: string, title: string): ItunesAlbum | null {
  const na = normalize(artist);
  const nt = normalize(cleanTitle(title));
  const ok = results.filter((r) => {
    const ra = normalize(r.artistName);
    const rt = normalize(cleanTitle(r.collectionName));
    const artistOk = ra === na || ra.includes(na) || na.includes(ra);
    const titleOk = rt === nt || rt.startsWith(nt) || nt.startsWith(rt);
    return artistOk && titleOk && rt.length > 0;
  });
  if (!ok.length) return null;
  const score = (r: ItunesAlbum) => {
    const rt = normalize(cleanTitle(r.collectionName));
    return (rt === nt ? 0 : 10) + (EDITION.test(r.collectionName) ? 5 : 0) + (/single|ep\b/i.test(r.collectionName) ? 20 : 0);
  };
  return [...ok].sort((a, b) => score(a) - score(b))[0];
}

async function itunes(f: Fetch, artist: string, title: string, country: string): Promise<ItunesAlbum | null> {
  const term = encodeURIComponent(`${artist} ${cleanTitle(title)}`);
  const res = await f(`https://itunes.apple.com/search?term=${term}&entity=album&limit=25&country=${country}`, { headers: { 'User-Agent': UA } });
  if (!res.ok) return null;
  const data = (await res.json()) as { results?: ItunesAlbum[] };
  return pickItunes(data.results ?? [], artist, title);
}

export function spotifyIdFromUrl(u: string | undefined | null): string | null {
  const m = u?.match(/open\.spotify\.com\/album\/([A-Za-z0-9]{22})/);
  return m ? m[1] : null;
}

async function odesliSpotify(f: Fetch, itunesUrl: string): Promise<string | null> {
  const res = await f(`https://api.song.link/v1-alpha.1/links?url=${encodeURIComponent(itunesUrl)}&userCountry=SE`, { headers: { 'User-Agent': UA } });
  if (!res.ok) return null;
  const data = (await res.json()) as { linksByPlatform?: { spotify?: { url?: string } } };
  return spotifyIdFromUrl(data.linksByPlatform?.spotify?.url);
}

async function coverArtArchive(f: Fetch, artist: string, title: string): Promise<string | null> {
  const q = encodeURIComponent(`releasegroup:"${cleanTitle(title)}" AND artist:"${artist}"`);
  const res = await f(`https://musicbrainz.org/ws/2/release-group/?query=${q}&fmt=json&limit=5`, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
  if (!res.ok) return null;
  const data = (await res.json()) as { 'release-groups'?: { id: string; title: string; score?: number; 'artist-credit'?: { name: string }[] }[] };
  const hit = (data['release-groups'] ?? []).find(
    (g) => (g.score ?? 0) >= 90 && normalize(cleanTitle(g.title)) === normalize(cleanTitle(title)) &&
      (g['artist-credit'] ?? []).some((c) => normalize(c.name) === normalize(artist)),
  );
  if (!hit) return null;
  const url = `https://coverartarchive.org/release-group/${hit.id}/front-500`;
  const head = await f(url, { method: 'HEAD', redirect: 'manual' });
  return head.status >= 200 && head.status < 400 ? url : null;
}

export async function lookupAlbum(f: Fetch, artist: string, title: string): Promise<AlbumInfo> {
  const out: AlbumInfo = { coverUrl: null, spotifyAlbumId: null, source: [] };
  let hit: ItunesAlbum | null = null;
  try {
    hit = (await itunes(f, artist, title, 'SE')) ?? (await itunes(f, artist, title, 'US'));
  } catch {}
  if (hit?.artworkUrl100) {
    out.coverUrl = hit.artworkUrl100.replace(/\/\d+x\d+bb\./, '/600x600bb.');
    out.source.push('iTunes');
  }
  if (hit?.collectionViewUrl) {
    try {
      out.spotifyAlbumId = await odesliSpotify(f, hit.collectionViewUrl);
      if (out.spotifyAlbumId) out.source.push('Odesli');
    } catch {}
  }
  if (!out.coverUrl) {
    try {
      out.coverUrl = await coverArtArchive(f, artist, title);
      if (out.coverUrl) out.source.push('Cover Art Archive');
    } catch {}
  }
  return out;
}

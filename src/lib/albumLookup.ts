import { normalize } from './match';

// Hittar omslag och Spotify-album för artist + titel, utan nycklar:
// 1. iTunes Search API ger albumet och omslaget (600 px).
// 2. Odesli (song.link) översätter albumet till Spotify-albumet.
// Reserv för omslag: MusicBrainz + Cover Art Archive.
// Behaviour-lärdomen: sök på artist + titel utan utgåveord, välj vanliga albumet före deluxe,
// och returnera hellre "hittades inte" än fel album.

export interface LookupResult {
  coverUrl: string | null;
  spotifyAlbumId: string | null;
  /** Albumet hos Apple Music; telefonen kan själv fråga Odesli om Spotify med den. */
  appleUrl: string | null;
  source: string[];
}

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

const UA = 'MyVinylWorld/0.2 ( https://github.com/HansLafin/Vinylsamling )';
// I webbläsaren skickas ingen User-Agent (telefonen sätter sin egen, och huvudet ger extra CORS-frågor).
const onServer = typeof window === 'undefined';
const uaHeaders = (): Record<string, string> => (onServer ? { 'User-Agent': UA } : {});
const EDITION = /\b(remaster(ed)?|deluxe|super deluxe|expanded|anniversary|edition|bonus|version|reissue)\b/i;

export function cleanTitle(t: string): string {
  return t
    .replace(/\((?=[^)]*(remaster|deluxe|edition|anniversary|expanded|bonus|version))[^)]*\)/gi, '')
    .replace(/\[(?=[^\]]*(remaster|deluxe|edition|anniversary|expanded|bonus|version))[^\]]*\]/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

interface ItunesAlbum {
  _id?: string;
  artistName: string;
  collectionName: string;
  artworkUrl100?: string;
  collectionViewUrl?: string;
  collectionType?: string;
  trackCount?: number;
  primaryGenreName?: string;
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

export async function itunes(f: Fetch, artist: string, title: string, country: string): Promise<ItunesAlbum | null> {
  // Apostrofer gör att iTunes inte svarar alls, så de tas bort ur sökorden.
  const term = encodeURIComponent(`${artist} ${cleanTitle(title)}`.replace(/['’`´]/g, ''));
  const res = await f(`https://itunes.apple.com/search?term=${term}&entity=album&limit=25&country=${country}`, { headers: uaHeaders() });
  if (!res.ok) return null;
  const data = (await res.json()) as { results?: ItunesAlbum[] };
  return pickItunes(data.results ?? [], artist, title);
}

export function spotifyIdFromUrl(u: string | undefined | null): string | null {
  const m = u?.match(/open\.spotify\.com\/album\/([A-Za-z0-9]{22})/);
  return m ? m[1] : null;
}

async function odesliSpotify(f: Fetch, itunesUrl: string): Promise<string | null> {
  const res = await f(`https://api.song.link/v1-alpha.1/links?url=${encodeURIComponent(itunesUrl)}&userCountry=SE`, { headers: uaHeaders() });
  if (!res.ok) return null;
  const data = (await res.json()) as { linksByPlatform?: { spotify?: { url?: string } } };
  return spotifyIdFromUrl(data.linksByPlatform?.spotify?.url);
}

type ReleaseGroup = { id: string; title: string; score?: number; 'primary-type'?: string; 'secondary-types'?: string[]; 'artist-credit'?: { name: string }[] };
const mbHeaders = () => ({ ...uaHeaders(), Accept: 'application/json' });

const sameArtist = (a: string, b: string) => {
  const x = normalize(a).replace(/\band\b/g, ' ').replace(/\s+/g, ' ');
  const y = normalize(b).replace(/\band\b/g, ' ').replace(/\s+/g, ' ');
  return x === y || x.includes(y) || y.includes(x);
};

/** Albumet i MusicBrainz. Vanliga album före singlar och samlingar med samma namn. */
export async function mbReleaseGroups(f: Fetch, artist: string, title: string): Promise<ReleaseGroup[]> {
  const q = encodeURIComponent(`releasegroup:"${cleanTitle(title)}" AND artist:"${artist}"`);
  const res = await f(`https://musicbrainz.org/ws/2/release-group/?query=${q}&fmt=json&limit=10`, { headers: mbHeaders() });
  if (!res.ok) return [];
  const data = (await res.json()) as { 'release-groups'?: ReleaseGroup[] };
  const nt = normalize(cleanTitle(title));
  const rank = (g: ReleaseGroup) => (g['primary-type'] === 'Album' ? 0 : g['primary-type'] === 'EP' ? 1 : 2) + (g['secondary-types']?.length ? 2 : 0);
  return (data['release-groups'] ?? [])
    .filter((g) => (g.score ?? 0) >= 85 && normalize(cleanTitle(g.title)) === nt && (g['artist-credit'] ?? []).some((c) => sameArtist(c.name, artist)))
    .sort((a, b) => rank(a) - rank(b));
}

export async function mbReleaseGroup(f: Fetch, artist: string, title: string): Promise<ReleaseGroup | null> {
  return (await mbReleaseGroups(f, artist, title))[0] ?? null;
}

export async function coverArtArchive(f: Fetch, group: ReleaseGroup): Promise<string | null> {
  const url = `https://coverartarchive.org/release-group/${group.id}/front-500`;
  if (!onServer)
    // I webbläsaren: prova att ladda bilden i stället för en HEAD-fråga.
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(url);
      img.onerror = () => resolve(null);
      img.src = url;
    });
  const head = await f(url, { method: 'HEAD', redirect: 'manual' });
  return head.status >= 200 && head.status < 400 ? url : null;
}

/** MusicBrainz-utgåvor har ofta en länk till Spotify-albumet. */
export async function musicbrainzSpotify(f: Fetch, group: ReleaseGroup): Promise<string | null> {
  const res = await f(`https://musicbrainz.org/ws/2/release?release-group=${group.id}&inc=url-rels&fmt=json&limit=100`, { headers: mbHeaders() });
  if (!res.ok) return null;
  const data = (await res.json()) as { releases?: { relations?: { url?: { resource?: string } }[] }[] };
  for (const r of data.releases ?? [])
    for (const rel of r.relations ?? []) {
      const id = spotifyIdFromUrl(rel.url?.resource);
      if (id) return id;
    }
  return null;
}

interface SpotifyAlbum {
  id: string;
  name: string;
  album_type?: string;
  artists?: { name: string }[];
}

let token: { value: string; until: number } | null = null;
async function spotifyToken(f: Fetch, id: string, secret: string): Promise<string | null> {
  if (token && token.until > Date.now()) return token.value;
  const res = await f('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { Authorization: 'Basic ' + btoa(`${id}:${secret}`), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
  });
  if (!res.ok) return null;
  const d = (await res.json()) as { access_token: string; expires_in: number };
  token = { value: d.access_token, until: Date.now() + (d.expires_in - 60) * 1000 };
  return token.value;
}

/** Välj rätt Spotify-album: rätt artist och titel, vanliga albumet före deluxe och singlar. */
export function pickSpotify(items: SpotifyAlbum[], artist: string, title: string): SpotifyAlbum | null {
  const asItunes = items.map((a) => ({
    artistName: (a.artists ?? []).map((x) => x.name).join(' '),
    collectionName: a.album_type && a.album_type !== 'album' && a.album_type !== 'compilation' ? `${a.name} - single` : a.name,
    _id: a.id,
  }));
  const hit = pickItunes(asItunes, artist, title) as (typeof asItunes)[number] | null;
  return hit ? items.find((a) => a.id === hit._id) ?? null : null;
}

/** Spotifys egen sökning (Client Credentials, ingen användarinloggning). Används om nycklar finns. */
async function spotifySearch(f: Fetch, artist: string, title: string, id: string, secret: string): Promise<string | null> {
  const t = await spotifyToken(f, id, secret);
  if (!t) return null;
  const q = encodeURIComponent(`album:${cleanTitle(title)} artist:${artist}`);
  const res = await f(`https://api.spotify.com/v1/search?q=${q}&type=album&limit=10&market=SE`, { headers: { Authorization: `Bearer ${t}` } });
  if (!res.ok) return null;
  const d = (await res.json()) as { albums?: { items?: SpotifyAlbum[] } };
  return pickSpotify(d.albums?.items ?? [], artist, title)?.id ?? null;
}

export async function lookupAlbum(f: Fetch, artist: string, title: string, keys?: { spotifyId?: string; spotifySecret?: string }): Promise<LookupResult> {
  const out: LookupResult = { coverUrl: null, spotifyAlbumId: null, appleUrl: null, source: [] };
  if (keys?.spotifyId && keys.spotifySecret) {
    try {
      out.spotifyAlbumId = await spotifySearch(f, artist, title, keys.spotifyId, keys.spotifySecret);
      if (out.spotifyAlbumId) out.source.push('Spotify');
    } catch {}
  }
  let hit: ItunesAlbum | null = null;
  try {
    hit = (await itunes(f, artist, title, 'SE')) ?? (await itunes(f, artist, title, 'US'));
  } catch {}
  if (hit?.artworkUrl100) {
    out.coverUrl = hit.artworkUrl100.replace(/\/\d+x\d+bb\./, '/600x600bb.');
    out.source.push('iTunes');
  }
  out.appleUrl = hit?.collectionViewUrl ?? null;
  if (hit?.collectionViewUrl && !out.spotifyAlbumId) {
    try {
      out.spotifyAlbumId = await odesliSpotify(f, hit.collectionViewUrl);
      if (out.spotifyAlbumId) out.source.push('Odesli');
    } catch {}
  }
  if (!out.coverUrl || !out.spotifyAlbumId) {
    try {
      const group = await mbReleaseGroup(f, artist, title);
      if (group && !out.spotifyAlbumId) {
        out.spotifyAlbumId = await musicbrainzSpotify(f, group);
        if (out.spotifyAlbumId) out.source.push('MusicBrainz');
      }
      if (group && !out.coverUrl) {
        out.coverUrl = await coverArtArchive(f, group);
        if (out.coverUrl) out.source.push('Cover Art Archive');
      }
    } catch {}
  }
  return out;
}

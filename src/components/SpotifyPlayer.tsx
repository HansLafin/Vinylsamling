'use client';
import { useEffect, useRef, useState } from 'react';
import type { Release } from '@/lib/types';
import { useAlbumInfo } from '@/lib/albumInfo';
import { dbEnabled } from '@/lib/db';
import { CloseButton, Cover, Info } from './ui';

// Spotifys officiella iFrame Embed API. Spelaren förladdas när skivan öppnas och
// play anropas i samma tryck, så att första låten startar direkt (spec avsnitt 8).

interface Controller {
  play(): void;
  pause(): void;
  destroy(): void;
  addListener(ev: 'ready' | 'playback_update', cb: (e: { data: { isPaused: boolean; position: number; duration: number } }) => void): void;
}
interface IFrameAPI {
  createController(el: HTMLElement, opts: { uri: string; width?: string | number; height?: number }, cb: (c: Controller) => void): void;
}
declare global {
  interface Window {
    onSpotifyIframeApiReady?: (api: IFrameAPI) => void;
  }
}

let apiPromise: Promise<IFrameAPI> | null = null;
function loadApi(): Promise<IFrameAPI> {
  if (!apiPromise) {
    apiPromise = new Promise((resolve, reject) => {
      window.onSpotifyIframeApiReady = (api) => resolve(api);
      const s = document.createElement('script');
      s.src = 'https://open.spotify.com/embed/iframe-api/v1';
      s.async = true;
      s.onerror = () => {
        apiPromise = null;
        reject(new Error('Spotify kunde inte laddas'));
      };
      document.body.appendChild(s);
    });
  }
  return apiPromise;
}

export function SpotifyPlayer({ release }: { release: Release }) {
  const { spotifyAlbumId, done } = useAlbumInfo(release.artist, release.title, { coverUrl: release.coverUrl, spotifyAlbumId: release.spotifyAlbumId }, true);
  const host = useRef<HTMLDivElement>(null);
  const ctrl = useRef<Controller | null>(null);
  const wantPlay = useRef(false);
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  // Förladda spelaren så fort albumet är känt.
  useEffect(() => {
    if (!spotifyAlbumId || !host.current) return;
    let alive = true;
    const el = document.createElement('div');
    host.current.appendChild(el);
    loadApi()
      .then((api) =>
        api.createController(el, { uri: `spotify:album:${spotifyAlbumId}`, width: '100%', height: 152 }, (c) => {
          if (!alive) return c.destroy();
          ctrl.current = c;
          c.addListener('ready', () => {
            setReady(true);
            if (wantPlay.current) c.play();
          });
          c.addListener('playback_update', (e) => {
            const p = !e.data.isPaused && e.data.position >= 0;
            setPlaying(p);
            if (p) setStatus(null);
            if (e.data.duration) setProgress(Math.min(1, e.data.position / e.data.duration));
          });
        }),
      )
      .catch(() => setFailed(true));
    return () => {
      alive = false;
      try {
        ctrl.current?.destroy();
      } catch {}
      ctrl.current = null;
      setReady(false);
    };
  }, [spotifyAlbumId]);

  // Blockerade iPhone autostart? Säg det ärligt.
  useEffect(() => {
    if (!open || playing) return;
    const t = setTimeout(() => setStatus('Tryck på play i spelaren nedan.'), 2500);
    return () => clearTimeout(t);
  }, [open, playing]);

  const albumUrl = spotifyAlbumId
    ? `https://open.spotify.com/album/${spotifyAlbumId}`
    : `https://open.spotify.com/search/${encodeURIComponent(`${release.artist} ${release.title}`)}`;

  const play = () => {
    setOpen(true);
    setStatus(null);
    wantPlay.current = true;
    // Anropas direkt i trycket, så att Safari tillåter uppspelning.
    if (ctrl.current && ready) ctrl.current.play();
    else setStatus('Laddar spelaren …');
  };
  const close = () => {
    wantPlay.current = false;
    try {
      ctrl.current?.pause();
    } catch {}
    setOpen(false);
    setPlaying(false);
    setStatus(null);
  };

  const notFound = dbEnabled && done && !spotifyAlbumId;
  const canPlay = !!spotifyAlbumId && !failed;

  return (
    <section className="card">
      <h2>
        Lyssna på Spotify{' '}
        <Info text="Är du inte inloggad på Spotify i webbläsaren spelar Spotify bara 30 sekunder per låt. Logga in på open.spotify.com en gång i Safari för hela låtar. Öppna i Spotify fungerar alltid." />
      </h2>
      {open && (
        <div className={'player' + (playing ? ' playing' : '')}>
          <div className="player-top">
            <CloseButton onClick={close} />
          </div>
          <div className="deck" aria-hidden>
            <div className="deck-record">
              <div className="deck-label">
                <Cover release={release} />
              </div>
            </div>
            <div className="deck-arm" style={{ ['--p' as string]: progress }}>
              <span className="arm-head" />
            </div>
          </div>
          <p className="needle">{playing ? 'Nålen är på' : status ?? 'Laddar …'}</p>
        </div>
      )}
      <div className={'embed-host' + (open ? ' show' : '')} ref={host} />
      {!open && (
        <div className="row-btns">
          <button type="button" className="btn btn-green" disabled={!canPlay} onClick={play}>
            ▶ Spela i Spotify
          </button>
          <a className="btn btn-green" href={albumUrl} target="_blank" rel="noreferrer">
            Öppna i Spotify
          </a>
        </div>
      )}
      {!dbEnabled && <p className="muted small">Spelaren fungerar i den riktiga appen, inte i förhandsvisningen.</p>}
      {notFound && <p className="muted small">Albumet hittades inte på Spotify.</p>}
      {failed && <p className="muted small">Spotify-spelaren kunde inte laddas. Öppna i Spotify fungerar.</p>}
    </section>
  );
}

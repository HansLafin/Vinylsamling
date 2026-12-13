'use client';
import { useEffect, useRef, useState } from 'react';
import type { Release } from '@/lib/types';
import { keyFor, rememberSpotify, spotifyTrace, useAlbumInfo } from '@/lib/albumInfo';
import { PREVIEW, useOptionalStore } from '@/lib/store';
import { spotifyIdFromUrl } from '@/lib/albumLookup';
import { Info, scrollInView } from './ui';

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

/** temp: skivan finns inte i samlingen (t.ex. ett sökresultat). Då sparas en inklistrad länk bara i telefonens minne för omslag och Spotify. */
export function SpotifyPlayer({ release, temp = false, autoOpen = false }: { release: Pick<Release, 'id' | 'artist' | 'title'> & Partial<Release>; temp?: boolean; autoOpen?: boolean }) {
  const [pastedId, setPastedId] = useState<string | null>(null);
  const found = useAlbumInfo(release.artist, release.title, { coverUrl: release.coverUrl, spotifyAlbumId: release.spotifyAlbumId || pastedId }, true);
  const { spotifyAlbumId, done } = found;
  const store = useOptionalStore();
  const [paste, setPaste] = useState('');
  const [pasteMsg, setPasteMsg] = useState<string | null>(null);
  const savePaste = () => {
    const id = spotifyIdFromUrl(paste);
    if (!id) return setPasteMsg('Det där ser inte ut som en länk till ett album på Spotify.');
    setPastedId(id);
    rememberSpotify(release.artist, release.title, id);
    if (!temp && store) store.dispatch({ type: 'setReleaseInfo', releaseId: release.id, patch: { spotifyAlbumId: id } });
    setPaste('');
    setPasteMsg(null);
  };
  const host = useRef<HTMLDivElement>(null);
  const ctrl = useRef<Controller | null>(null);
  const wantPlay = useRef(false);
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  // Berättar för skivsidan att skivan spelar, så att skivan kan snurra.
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('mvw-playing', { detail: { id: release.id, playing } }));
  }, [playing, release.id]);
  useEffect(() => () => void window.dispatchEvent(new CustomEvent('mvw-playing', { detail: { id: release.id, playing: false } })), [release.id]);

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

  // Huvudknappen öppnar Spotify-appen direkt på albumet (hela låtar med Premium).
  // Hittas inget album öppnas en sökning i Spotify-appen i stället, så knappen fungerar alltid.
  const q = `${release.artist} ${release.title}`;
  const appUrl = spotifyAlbumId ? `spotify:album:${spotifyAlbumId}` : `spotify:search:${encodeURIComponent(q)}`;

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

  const notFound = !PREVIEW && done && !spotifyAlbumId;
  const canPlay = !!spotifyAlbumId && !failed;

  // Från en Lyssna-knapp: öppna spelaren direkt i appen så fort albumet är hittat.
  const autoDone = useRef(false);
  const card = useRef<HTMLElement>(null);
  useEffect(() => {
    if (autoOpen) setTimeout(() => scrollInView(card.current, 'center'), 300);
  }, [autoOpen]);
  useEffect(() => {
    if (!autoOpen || !canPlay || autoDone.current) return;
    autoDone.current = true;
    setOpen(true);
    wantPlay.current = true;
    if (ctrl.current && ready) ctrl.current.play();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpen, canPlay]);

  return (
    <section className="card" ref={card}>
      <h2>
        Lyssna på Spotify{' '}
        <Info text="Spela här spelar skivan inne i appen. På iPhone tillåter Spotify bara 30 sekunder per låt i andra appar och webbsidor. Hela albumet i Spotify öppnar Spotify-appen på skivan, där du trycker play." />
      </h2>
      {open && (
        <div className={'player' + (playing ? ' playing' : '')}>
          <div className="deck" aria-hidden>
            <div className="deck-record">
              <div className="deck-label" />
            </div>
            <div className="deck-arm" style={{ ['--p' as string]: progress }}>
              <span className="arm-head" />
            </div>
          </div>
          <div className="player-row">
            <p className="needle">{playing ? 'Nålen är på – spelar från Spotify' : status ?? 'Laddar …'}</p>
            <button type="button" className="btn btn-green btn-sm" onClick={close}>
              × Stäng
            </button>
          </div>
          <p className="open-row">
            <a className="btn btn-green open-album" href={appUrl}>
              Öppna albumet i Spotify
            </a>{' '}
            <Info text="Står det Preview spelar Spotify 30 sekunder per låt här i appen. Det är Spotifys regel för appar och webbsidor. Hela låtar får du i Spotify-appen." />
          </p>
        </div>
      )}
      <div className={'embed-host' + (open ? ' show' : '')} ref={host} />
      {!open && (done || PREVIEW) && (
        <div className="row-btns">
          {canPlay ? (
            <button type="button" className="btn btn-green" onClick={play}>
              ▶ Spela här
            </button>
          ) : null}
          <a className="btn btn-dark" href={appUrl}>
            {canPlay ? 'Öppna Spotify-appen ↗' : 'Sök i Spotify-appen ↗'}
          </a>
        </div>
      )}
      {PREVIEW && <p className="muted small">Spelaren fungerar i den riktiga appen, inte i förhandsvisningen.</p>}
      {!PREVIEW && !done && <p className="status-box">Letar efter albumet på Spotify …</p>}
      {notFound && (
        <div className="paste-box">
          <p className="muted small">
            Appen hittade inte albumet själv. Klistra in länken från Spotify, så spelas det här.{' '}
            <Info
              label="Så kopierar du länken"
              text={`Tryck på Sök albumet i Spotify. Leta upp albumet, tryck på de tre prickarna, Dela och Kopiera länk. Kom tillbaka hit, tryck i rutan och välj Klistra in. Appen kommer ihåg albumet sedan.${spotifyTrace.get(keyFor(release.artist, release.title)) ? ` (Sökt i: ${spotifyTrace.get(keyFor(release.artist, release.title))})` : ''}`}
            />
          </p>
          <form
            className="inline-form"
            onSubmit={(e) => {
              e.preventDefault();
              savePaste();
            }}
          >
            <input value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="Klistra in Spotify-länk" aria-label="Spotify-länk till albumet" inputMode="url" />
            <button type="submit" className="btn btn-green" disabled={!paste.trim()}>
              Spara
            </button>
          </form>
          {pasteMsg && <p className="status-box">{pasteMsg}</p>}
        </div>
      )}
      {failed && <p className="muted small">Spelaren kunde inte laddas. Hela albumet i Spotify fungerar ändå.</p>}
    </section>
  );
}

'use client';
import { useEffect, useState } from 'react';
import { decodeList, type SharedList } from '@/lib/shareList';
import { Cover } from './ui';
import { SpotifyPlayer } from './SpotifyPlayer';

export default function SharedView() {
  const [list, setList] = useState<SharedList | null | 'fel'>(null);
  const [playing, setPlaying] = useState<number | null>(null);
  const [q, setQ] = useState('');
  const [shown, setShown] = useState(60);
  useEffect(() => {
    const load = () => {
      const code = location.hash.slice(1);
      setList(null);
      if (!code) return setList('fel');
      decodeList(code).then((d) => setList(d ?? 'fel'));
    };
    load();
    window.addEventListener('hashchange', load);
    return () => window.removeEventListener('hashchange', load);
  }, []);
  const home = (process.env.NEXT_PUBLIC_BASE_PATH ?? '') + '/';

  return (
    <div className="shared">
      <header className="shared-head">
        <a href={home} className="shared-brand">
          MyVinylWorld
        </a>
      </header>
      {list === null && <p className="muted">Laddar …</p>}
      {list === 'fel' && <p className="status-box">Länken är trasig eller ofullständig. Be om en ny länk.</p>}
      {list && list !== 'fel' && (
        <>
          <h1>{list.who}</h1>
          <p className="muted">
            {list.items.length} {list.items.length === 1 ? 'skiva' : 'skivor'}
          </p>
          {list.items.length > 12 && (
            <input className="shared-search" type="search" placeholder="Sök artist eller album" value={q} onChange={(e) => { setQ(e.target.value); setShown(60); }} aria-label="Sök i listan" />
          )}
          <ul className="shared-grid">
            {list.items
              .map((it, i) => ({ it, i }))
              .filter(({ it }) => !q.trim() || `${it.a} ${it.t}`.toLowerCase().includes(q.trim().toLowerCase()))
              .slice(0, shown)
              .map(({ it, i }) => (
              <li key={i} className={playing === i ? 'wide' : ''}>
                <button type="button" className="shared-item" onClick={() => setPlaying(playing === i ? null : i)} aria-label={`Lyssna på ${it.t}`}>
                  <Cover release={{ artist: it.a, title: it.t }} />
                  <span className="play-round on-cover" aria-hidden>
                    ▶
                  </span>
                </button>
                <b>{it.t}</b>
                <span className="muted small">
                  {it.a}
                  {it.y ? ` · ${it.y}` : ''}
                </span>
                {playing === i && <SpotifyPlayer release={{ id: `delad-${i}`, artist: it.a, title: it.t }} temp autoOpen />}
              </li>
            ))}
          </ul>
          {list.items.length > shown && !q.trim() && (
            <button type="button" className="btn btn-dark wide" onClick={() => setShown(shown + 60)}>
              Visa fler ({list.items.length - shown} kvar)
            </button>
          )}
        </>
      )}
      <footer className="shared-foot">
        <p className="muted small">Vill du ha en egen samling? Det är gratis och sparas bara i din telefon.</p>
        <a className="btn btn-green" href={home}>
          Öppna MyVinylWorld
        </a>
      </footer>
    </div>
  );
}

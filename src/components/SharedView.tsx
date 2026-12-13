'use client';
import { useEffect, useState } from 'react';
import { decodeList, type SharedList } from '@/lib/shareList';
import { Cover } from './ui';

export default function SharedView() {
  const [list, setList] = useState<SharedList | null | 'fel'>(null);
  const [shown, setShown] = useState(150);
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

  return (
    <div className="shared">
      {list === null && <p className="muted">Laddar …</p>}
      {list === 'fel' && <p className="status-box">Länken är trasig eller ofullständig. Be om en ny länk.</p>}
      {list && list !== 'fel' && (
        <>
          <h1>{list.who}</h1>
          {list.order && <p className="muted small">{list.order}</p>}
          <ul className="shared-grid">
            {list.items.slice(0, shown).map((it, i) => (
              <li key={i}>
                <a href={`https://open.spotify.com/search/${encodeURIComponent(`${it.a} ${it.t}`)}`} target="_blank" rel="noopener" aria-label={`${it.t} i Spotify`}>
                  <Cover release={{ artist: it.a, title: it.t }} />
                </a>
                <b>{it.t}</b>
                <span className="muted small">{it.a}</span>
              </li>
            ))}
          </ul>
          {list.items.length > shown && (
            <button type="button" className="btn btn-dark wide" onClick={() => setShown(shown + 150)}>
              Visa fler ({list.items.length - shown} kvar)
            </button>
          )}
        </>
      )}
    </div>
  );
}

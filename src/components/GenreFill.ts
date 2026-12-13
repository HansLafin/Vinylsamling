'use client';
// Fyller i genre för skivor som saknar den, en skiva i taget i bakgrunden.
// null betyder "letat, ingen källa visste", så att samma skiva inte frågas om och om igen.
// Svarar ingen källa alls (till exempel utan internet) prövas skivan igen nästa gång appen öppnas.
import { useEffect, useRef } from 'react';
import { findGenre } from '@/lib/albumInfo';
import { PREVIEW, useStore } from '@/lib/store';

export function useGenreFill() {
  const { data, dispatch } = useStore();
  const busy = useRef(false);
  const tried = useRef(new Set<string>());
  const missing = data.releases.filter((r) => r.genre === undefined && !tried.current.has(r.id) && data.records.some((x) => x.releaseId === r.id));
  const sig = missing.map((r) => r.id).join(',');
  useEffect(() => {
    if (PREVIEW || !missing.length || busy.current) return;
    let alive = true;
    busy.current = true;
    const t = setTimeout(async () => {
      for (const r of missing) {
        if (!alive) break;
        tried.current.add(r.id);
        try {
          const g = await findGenre(r.artist, r.title);
          if (alive) dispatch({ type: 'setReleaseInfo', releaseId: r.id, patch: { genre: g } });
        } catch {}
      }
      busy.current = false;
    }, 4000);
    return () => {
      alive = false;
      clearTimeout(t);
      busy.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
}

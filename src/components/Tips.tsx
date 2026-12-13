'use client';
// Tips för dig: högst upp i samlingen. Bygger på ditt eget betyg (Mycket bra / Bra / Dålig).
import { useEffect, useMemo, useState } from 'react';
import { uid, useStore } from '@/lib/store';
import { visibleRecords } from '@/lib/selectors';
import { normalize } from '@/lib/match';
import { knownSpotify } from '@/lib/albumInfo';
import { makeTips, type Tip } from '@/lib/tips';
import { Cover, Info } from './ui';

const key = (a: string, t: string) => normalize(a) + '|' + normalize(t);

export function TipsCard() {
  const { data, me, dispatch } = useStore();
  const all = useMemo(() => visibleRecords(data, me.id, me.id), [data, me.id]);
  const { liked, owned, bad } = useMemo(() => {
    const w = new Map<string, { artist: string; weight: number; bad: number }>();
    for (const v of all) {
      const r = v.record.myRating;
      if (!r || v.record.status !== 'owned') continue;
      const a = v.release.artist;
      const cur = w.get(normalize(a)) ?? { artist: a, weight: 0, bad: 0 };
      if (r === 'mycket_bra') cur.weight += 2;
      else if (r === 'bra') cur.weight += 1;
      else cur.bad += 1;
      w.set(normalize(a), cur);
    }
    const list = [...w.values()];
    return {
      liked: list.filter((x) => x.weight > 0).sort((a, b) => b.weight - a.weight).map(({ artist, weight }) => ({ artist, weight })),
      bad: new Set(list.filter((x) => x.weight === 0 && x.bad > 0).map((x) => normalize(x.artist))),
      owned: new Set(all.map((v) => key(v.release.artist, v.release.title))),
    };
  }, [all]);
  const sig = liked.map((l) => l.artist + l.weight).join(',');
  const [tips, setTips] = useState<Tip[] | null>(null);
  const [added, setAdded] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!liked.length) return setTips(null);
    let live = true;
    setTips([]);
    makeTips(liked, owned, bad, (t) => live && setTips(t)).catch(() => live && setTips((t) => t ?? []));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  const rated = all.filter((v) => v.record.myRating).length;
  if (!liked.length) {
    if (all.length < 3) return null;
    return (
      <section className="card tips">
        <h2>Tips för dig</h2>
        <p className="muted small">
          {rated ? 'Ge några skivor betyget Mycket bra eller Bra, så får du tips här.' : 'Öppna en skiva och tryck Mycket bra, Bra eller Dålig under Mitt betyg. Då får du tips här på skivor du kan gilla.'}
        </p>
      </section>
    );
  }

  const want = (t: Tip) => {
    dispatch({ type: 'addRecord', id: uid(), status: 'wanted', condition: 'inte_bedomt', release: { artist: t.artist, title: t.title, year: t.year } });
    setAdded((s) => new Set(s).add(key(t.artist, t.title)));
  };

  return (
    <section className="card tips">
      <h2>
        Tips för dig <Info text="Bygger på ditt eget betyg. Fler album av artister du gillar, kritikernas bästa först, och liknande artister. Skivor du redan har och artister du gett Dålig visas inte." />
      </h2>
      {tips && tips.length === 0 && <p className="muted small">Letar efter tips …</p>}
      <ul className="tip-row">
        {(tips ?? []).filter((t) => !owned.has(key(t.artist, t.title)) || added.has(key(t.artist, t.title))).map((t) => {
          const k = key(t.artist, t.title);
          const id = knownSpotify(t.artist, t.title);
          return (
            <li key={k} className="tip">
              <Cover release={{ artist: t.artist, title: t.title }} />
              <b>{t.title}</b>
              <span className="muted small">{t.artist}</span>
              <span className="tip-why">{t.why}</span>
              <div className="tip-btns">
                {added.has(k) ? (
                  <span className="ok-text small">✓ På önskelistan</span>
                ) : (
                  <button type="button" className="btn btn-green btn-sm" onClick={() => want(t)}>
                    ＋ Önskelista
                  </button>
                )}
                <a className="play-round" href={id ? `spotify:album:${id}` : `spotify:search:${encodeURIComponent(`${t.artist} ${t.title}`)}`} aria-label={`Öppna ${t.title} i Spotify`}>
                  ▶
                </a>
                <a className="btn btn-dark btn-sm" href={`https://www.tradera.com/search?q=${encodeURIComponent(`${t.artist} ${t.title} vinyl`)}`} target="_blank" rel="noreferrer">
                  Köp ↗
                </a>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

'use client';
// Tips för dig: högst upp i samlingen. Bygger på ditt eget betyg (Mycket bra / Bra / Dålig).
import { useEffect, useMemo, useRef, useState } from 'react';
import { uid, useStore } from '@/lib/store';
import { visibleRecords } from '@/lib/selectors';
import { normalize } from '@/lib/match';
import { SpotifyButton, prefetchSpotify } from './SpotifyButton';
import { makeTips, tipKey, type Tip } from '@/lib/tips';
import { Cover, Info, scrollInView } from './ui';
import { MY_RATING_LABEL, type MyRating } from '@/lib/types';

const key = tipKey;
/** Så många tips visas åt gången. */
const SHOW = 12;

export function TipsCard() {
  const { data, me, dispatch } = useStore();
  const all = useMemo(() => visibleRecords(data, me.id, me.id), [data, me.id]);
  const { liked, owned, bad } = useMemo(() => {
    const w = new Map<string, { artist: string; weight: number; bad: number }>();
    for (const v of all) {
      const r = v.record.myRating;
      if (!r) continue;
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
  const dismissed = useMemo(() => new Set(data.settings?.dismissedTips ?? []), [data.settings?.dismissedTips]);
  const sig = liked.map((l) => l.artist + l.weight).join(',');
  const [tips, setTips] = useState<Tip[] | null>(null);
  const tipsRef = useRef<Tip[] | null>(null);
  tipsRef.current = tips;
  // Tips du lagt på önskelistan nu: tipsets nyckel → skivans id.
  const [added, setAdded] = useState<Map<string, string>>(new Map());
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const [picked, setPicked] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const pickRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (picked) scrollInView(pickRef.current);
  }, [picked]);

  // En körning åt gången. Den stoppas bara när du lämnar Tips, eller om alla betyg tas bort.
  const run = useRef(0);
  useEffect(() => () => void run.current++, []);
  useEffect(() => {
    if (!liked.length) {
      run.current++;
      return setTips(null);
    }
    // Ändrar du ett betyg medan tipsen visas (till exempel på ett tips du just lagt på önskelistan)
    // blandas listan inte om. Nya tips räknas fram nästa gång du öppnar Tips.
    if (tipsRef.current !== null) return;
    const me = ++run.current;
    const live = () => run.current === me;
    setTips([]);
    setDone(false);
    makeTips(liked, new Set([...owned, ...dismissed]), bad, (t) => live() && setTips(t))
      .catch(() => live() && setTips((t) => t ?? []))
      .finally(() => live() && setDone(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  const tipSig = (tips ?? []).map((t) => t.title).join('|');
  useEffect(() => {
    if (!tips?.length) return;
    let live = true;
    const t = setTimeout(() => prefetchSpotify(tips.slice(0, 12), () => live), 1500);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tipSig]);

  const rated = all.filter((v) => v.record.myRating).length;
  if (!liked.length) {
    if (all.length < 1) return <p className="empty">Lägg till skivor i samlingen först, så får du tips här.</p>;
    return (
      <section className="card tips">
        <p className="muted small">
          {rated ? 'Ge några skivor betyget Mycket bra eller Bra, så får du tips här.' : 'Öppna en skiva och tryck Mycket bra, Bra eller Dålig under Mitt betyg. Då får du tips här på skivor du kan gilla.'}
        </p>
      </section>
    );
  }

  const want = (t: Tip) => {
    const id = uid();
    dispatch({ type: 'addRecord', id, status: 'wanted', condition: 'inte_bedomt', release: { artist: t.artist, title: t.title, year: t.year } });
    setAdded((s) => new Map(s).set(key(t.artist, t.title), id));
  };

  const list = (tips ?? [])
    .filter((t) => !dismissed.has(key(t.artist, t.title)))
    .filter((t) => !owned.has(key(t.artist, t.title)) || added.has(key(t.artist, t.title)))
    .slice(0, SHOW);
  // Båda knapparna döljer tipset för alltid. Inget läggs i samlingen; den skivan fotar du själv.
  const dismiss = (t: Tip, have: boolean) => {
    dispatch({ type: 'updateSettings', patch: { dismissedTips: [...(data.settings?.dismissedTips ?? []), key(t.artist, t.title)] } });
    setPicked(null);
    setNote(have ? `${t.title} visas inte igen. Fota den när du vill lägga in den i samlingen.` : `${t.title} är borttagen och visas inte igen.`);
  };
  const sel = list.find((t) => key(t.artist, t.title) === picked) ?? null;

  return (
    <div className="tips">
      <p className="muted small">
        Skivor du kan gilla, utifrån ditt betyg. Tryck på en skiva för att lägga den på önskelistan, lyssna, köpa eller ta bort den.{' '}
        <Info text="Fler album av artister du gillar, kritikernas bästa först, och liknande artister. Skivor du redan har, skivor du tagit bort och artister du gett Dålig visas inte. Tar du bort ett tips kommer ett nytt i stället." />
      </p>
      {note && !sel && <p className="ok-text">{note}</p>}
      {sel && (
        <section className="card tip-pick" ref={pickRef}>
          <div className="tip-pick-head">
            <b>{sel.title}</b>
            <span className="muted small">{sel.artist}</span>
            <span className="tip-why">{sel.why}</span>
          </div>
          <div className="row-btns">
            {added.has(picked!) ? (
              <span className="ok-text">✓ På önskelistan</span>
            ) : (
              <button type="button" className="btn btn-green btn-sm" onClick={() => want(sel)}>
                ＋ Önskelista
              </button>
            )}
            <SpotifyButton className="btn btn-green btn-sm" artist={sel.artist} title={sel.title} busyLabel="Letar upp albumet …">
              ▶ Spotify
            </SpotifyButton>
            <a className="btn btn-dark btn-sm" href={`https://www.tradera.com/search?q=${encodeURIComponent(`${sel.artist} ${sel.title} vinyl`)}`} target="_blank" rel="noreferrer">
              Köp ↗
            </a>
            <button type="button" className="btn btn-dark btn-sm" onClick={() => dismiss(sel, true)}>
              ✓ Har den redan
            </button>
            <button type="button" className="btn btn-dark btn-sm" onClick={() => dismiss(sel, false)}>
              ✕ Inte intresserad
            </button>
          </div>
          {picked && added.has(picked) && (() => {
            const recId = added.get(picked)!;
            const cur = data.records.find((r) => r.id === recId)?.myRating ?? null;
            if (skipped.has(picked) && !cur) return null;
            return (
              <div className="tip-rate">
                <span className="muted small">{cur ? `✓ Ditt betyg: ${MY_RATING_LABEL[cur]}` : 'Vill du sätta ditt betyg?'}</span>
                <div className="rate-btns">
                  {(['mycket_bra', 'bra', 'dalig'] as MyRating[]).map((k) => (
                    <button key={k} type="button" className={'btn btn-sm ' + (cur === k ? 'btn-green' : 'btn-dark')} aria-pressed={cur === k} onClick={() => dispatch({ type: 'setMyRating', id: recId, rating: cur === k ? null : k })}>
                      {MY_RATING_LABEL[k]}
                    </button>
                  ))}
                </div>
                {!cur && (
                  <button type="button" className="link" onClick={() => setSkipped((s) => new Set(s).add(picked))}>
                    Hoppa över
                  </button>
                )}
              </div>
            );
          })()}
        </section>
      )}
      {tips && list.length === 0 && <p className="status-box">{done ? 'Inga fler tips just nu. Ge fler skivor betyg, så kommer nya.' : 'Letar efter tips …'}</p>}
      <ul className="gallery">
        {list.map((t) => {
          const k = key(t.artist, t.title);
          return (
            <li key={k}>
              <button type="button" className={'cell press' + (k === picked ? ' picked' : '')} onClick={() => {
                  setNote(null);
                  setPicked(k === picked ? null : k);
                }}>
                <span className="cover-wrap">
                  <Cover release={{ artist: t.artist, title: t.title }} />
                  {added.has(k) && <span className="new-badge">✓</span>}
                </span>
                <span className="cell-artist">{t.artist}</span>
                <span className="cell-title">{t.title}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

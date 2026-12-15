'use client';
import { mbFetch } from '@/lib/mbFetch';
import { useEffect, useMemo, useRef, useState } from 'react';
import { uid, useStore } from '@/lib/store';
import { CONDITION_LABEL, CONDITION_ORDER } from '@/lib/selectors';
import type { Condition, EditableField, Release } from '@/lib/types';
import { type BarcodeHit } from '@/lib/mbBarcode';
import { lookupByBarcode, lookupByCatno } from '@/lib/barcodeLookup';
import { readText } from '@/lib/ocr';
import { catnoGuesses, dedupe, scoreCandidate, type Candidate } from '@/lib/identify';
import { releaseMatrix } from '@/lib/discogs';
import { readBarcode } from '@/lib/barcode';
import { PREVIEW } from '@/lib/store';
import { Cover, Info } from './ui';
import { GuideVideo } from './GuideVideo';
import { useAlbumInfo } from '@/lib/albumInfo';
import { FIELDS } from './RecordDetail';
import { useAppUi } from './appui';
import { GUIDES } from '@/data/guides';


const DRAFT = 'vinylsamling.fota.utkast';

type Hit = BarcodeHit;

type Kind = 'barcode' | 'label' | 'runout' | 'cover';
const KIND_LABEL: Record<Kind, string> = { barcode: 'Streckkoden', label: 'Etiketten', runout: 'Matrisnumret', cover: 'Omslaget' };
const KIND_HELP: Record<Kind, string> = {
  barcode: 'Streckkoden sitter på omslagets baksida. Fota rakt framifrån i bra ljus. Äldre skivor saknar ofta streckkod.',
  label: 'Etiketten är den runda pappersbiten mitt på skivan. Fota den rakt uppifrån så att texten syns skarpt. Där står katalognummer, skivbolag och ofta land.',
  runout: 'Matrisnumret är inristat i den blanka ytan mellan sista spåret och etiketten. Luta skivan mot en lampa så att tecknen syns och fota nära. Det avgör vilken pressning du har.',
  cover: 'Fota framsidan av omslaget om appen inte hittar rätt bild själv.',
};
const DRAFT_KEY = 'vinylsamling.fota.v2';

/** Gör en liten JPEG av en bild, så att den inte tar mycket plats i telefonen. */
async function smallJpeg(f: File, size = 360): Promise<string> {
  const url = URL.createObjectURL(f);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = bad;
      i.src = url;
    });
    const s = Math.min(img.naturalWidth, img.naturalHeight);
    const c = document.createElement('canvas');
    c.width = c.height = size;
    c.getContext('2d')!.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, size, size);
    return c.toDataURL('image/jpeg', 0.72);
  } finally {
    URL.revokeObjectURL(url);
  }
}

interface FotaDraft {
  vals: Record<EditableField, string>;
  extra: Pick<Release, 'mbReleaseGroupId' | 'discogsReleaseId'>;
  photo: string | null;
  done: Kind[];
  cands: Candidate[];
  chosen: string | null;
  lines: string[];
}

export function FotaTab() {
  const { data, dispatch } = useStore();
  const token = data.settings?.discogsToken;
  const { setTab, announceAdded } = useAppUi();
  const empty = () => Object.fromEntries(FIELDS.map((f) => [f.key, ''])) as Record<EditableField, string>;
  const fresh = (): FotaDraft => ({ vals: empty(), extra: {}, photo: null, done: [], cands: [], chosen: null, lines: [] });
  // Allt sparas i telefonen medan du fotar, så inget försvinner om appen startas om.
  const [d, setD] = useState<FotaDraft>(() => {
    try {
      const x = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null') as FotaDraft | null;
      if (x && x.vals) return { ...fresh(), ...x, vals: { ...empty(), ...x.vals } };
    } catch {}
    return fresh();
  });
  const [cond, setCond] = useState<Condition>('inte_bedomt');
  const [condNote, setCondNote] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [edit, setEdit] = useState(false);
  const [showCands, setShowCands] = useState(false);
  const [typed, setTyped] = useState('');
  const [kindOverride, setKindOverride] = useState<Kind | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const vals = d.vals;
  const ready = !!(vals.artist.trim() && vals.title.trim());
  // Det riktiga omslaget hämtas alltid. Ditt eget foto används bara om inget hittas.
  const auto = useAlbumInfo(vals.artist.trim(), vals.title.trim(), { coverUrl: ready ? null : '-' });
  const autoCover = ready && auto.coverUrl && auto.coverUrl !== '-' ? auto.coverUrl : null;
  const coverMissing = ready && auto.done && !autoCover;

  useEffect(() => {
    try {
      const has = Object.values(d.vals).some((v) => v) || d.photo || d.done.length;
      if (has) localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
      else localStorage.removeItem(DRAFT_KEY);
    } catch {}
  }, [d]);

  // Utgåvorna sorterade efter hur väl de stämmer med det du fotat.
  const ranked = useMemo(
    () => d.cands.map((c) => ({ c, ...scoreCandidate(c, d.lines) })).sort((a, b) => b.score - a.score),
    [d.cands, d.lines],
  );
  const chosen = ranked.find((r) => r.c.mbReleaseId === d.chosen) ?? ranked[0] ?? null;
  const unsure = ranked.length > 1 && ranked[0].score === ranked[1].score && !d.chosen;

  // Vilket foto behövs härnäst?
  const nextKind: Kind | null = (() => {
    if (!d.done.includes('barcode') && !ranked.length && !ready) return 'barcode';
    if (!d.done.includes('label') && (unsure || !ready || !ranked.length)) return 'label';
    if (!d.done.includes('runout') && unsure) return 'runout';
    if (coverMissing && !d.photo && !d.done.includes('cover')) return 'cover';
    return null;
  })();
  const kind: Kind = kindOverride ?? nextKind ?? 'cover';

  // Fyll i kortet från vald utgåva. Det du själv skrivit och som saknas i utgåvan ligger kvar.
  const apply = (c: Candidate | null, base: FotaDraft): FotaDraft => {
    if (!c) return base;
    const v = { ...base.vals };
    for (const f of FIELDS) {
      const x = (c as unknown as Record<string, unknown>)[f.key];
      if (x !== null && x !== undefined && String(x) !== '' && f.key !== 'matrixA' && f.key !== 'matrixB') v[f.key] = String(x);
    }
    return { ...base, vals: v, extra: { mbReleaseGroupId: c.mbReleaseGroupId ?? null, discogsReleaseId: c.discogsReleaseId ?? null } };
  };

  const setCands = (cands: Candidate[], lines: string[], base: FotaDraft): FotaDraft => {
    const next = { ...base, cands: dedupe(cands).slice(0, 25), chosen: null, lines };
    const best = next.cands.map((c) => ({ c, ...scoreCandidate(c, lines) })).sort((a, b) => b.score - a.score)[0];
    return apply(best?.c ?? null, next);
  };

  // Hämta matrisnummer från Discogs för de utgåvor som fortfarande är möjliga (med nyckel).
  const loadMatrix = async (base: FotaDraft): Promise<FotaDraft> => {
    if (!token) return base;
    const todo = base.cands.filter((c) => c.discogsReleaseId && !c.matrix).slice(0, 8);
    if (!todo.length) return base;
    const cands = [...base.cands];
    for (const c of todo) {
      setBusy(`Hämtar matrisnummer från Discogs (${todo.indexOf(c) + 1} av ${todo.length}) …`);
      try {
        const m = await releaseMatrix(fetch, token, c.discogsReleaseId!);
        const i = cands.findIndex((x) => x.mbReleaseId === c.mbReleaseId);
        cands[i] = { ...cands[i], matrix: m };
      } catch {
        break;
      }
      await new Promise((r) => setTimeout(r, 1100));
    }
    return { ...base, cands };
  };

  const byBarcode = async (c: string) => {
    setBusy('Letar efter skivan …');
    const { hits } = await lookupByBarcode(c, token);
    setD((cur) => {
      const base = { ...cur, done: [...new Set([...cur.done, 'barcode' as Kind])], vals: { ...cur.vals, barcode: c } };
      return hits.length ? setCands(hits, cur.lines, base) : base;
    });
    setMsg(
      hits.length
        ? `Streckkoden ${c} gav ${dedupe(hits).length === 1 ? 'en träff' : `${dedupe(hits).length} möjliga utgåvor`}.`
        : `Streckkoden ${c} hittades inte, men den sparas.${token ? '' : ' Med en gratis Discogs-nyckel under Min profil hittas fler skivor.'}`,
    );
  };

  const onPhoto = async (f: File | undefined) => {
    if (!f) return;
    if (PREVIEW) return setMsg('Fotot fungerar i den riktiga appen, inte i förhandsvisningen.');
    const k = kind;
    setKindOverride(null);
    setMsg(null);
    try {
      if (k === 'cover') {
        const photo = await smallJpeg(f);
        setD((cur) => ({ ...cur, photo, done: [...new Set([...cur.done, 'cover' as Kind])] }));
        setMsg(autoCover ? 'Ditt foto är sparat, men appen använder det riktiga omslaget som hittades.' : !auto.done ? 'Ditt foto är sparat. Appen letar fortfarande efter det riktiga omslaget och använder det om det hittas.' : 'Hittade inget omslag, så ditt foto används.');
        return;
      }
      if (k === 'barcode') {
        setBusy('Läser streckkoden …');
        const c = await readBarcode(f);
        if (!c) {
          setMsg('Hittade ingen streckkod i bilden. Ta en ny bild rakt framifrån, skriv siffrorna nedan, eller tryck "Ingen streckkod".');
          return;
        }
        await byBarcode(c);
        return;
      }
      // Etikett eller matris: läs texten i telefonen.
      setBusy(k === 'label' ? 'Läser texten på etiketten … (första gången tar det en stund)' : 'Läser matrisnumret … (första gången tar det en stund)');
      const lines = await readText(f, { bothWays: true });
      let base: FotaDraft = { ...d, done: [...new Set([...d.done, k])], lines: [...d.lines, ...lines] };
      let note = lines.length ? '' : 'Jag kunde inte läsa någon text. Ta en skarpare bild närmare, eller skriv in det själv.';
      // Ingen utgåva ännu: leta på katalognummer som syns i texten.
      if (!base.cands.length && k === 'label') {
        for (const g of catnoGuesses(lines)) {
          setBusy(`Letar efter katalognummer ${g} …`);
          const { hits } = await lookupByCatno(g, token).catch(() => ({ hits: [] as Candidate[] }));
          if (hits.length) {
            base = setCands(hits, base.lines, base);
            note = `Hittade katalognumret ${g} på etiketten.`;
            break;
          }
        }
      } else if (base.cands.length > 1) {
        base = await loadMatrix(base);
        base = setCands(base.cands, base.lines, base);
      }
      if (k === 'runout' && lines.length && !base.vals.matrixA) base = { ...base, vals: { ...base.vals, matrixA: lines.slice(0, 2).join(' ').slice(0, 60) } };
      setD(base);
      const top = base.cands.map((c) => ({ c, ...scoreCandidate(c, base.lines) })).sort((a, b) => b.score - a.score);
      if (top[0]?.why.length) note = `Stämmer med utgåvan från ${top[0].c.country ?? 'okänt land'}: ${top[0].why.join(', ')}.`;
      else if (lines.length && !note) note = `Jag läste: "${lines.slice(0, 3).join(' · ')}".`;
      setMsg(note);
    } catch {
      setMsg('Bilden kunde inte läsas just nu. Prova igen, eller skriv in uppgifterna själv.');
    } finally {
      setBusy(null);
    }
  };

  const typedBarcode = async () => {
    const c = typed.replace(/\D/g, '');
    if (c.length < 8) return setMsg('Streckkoden ska vara 8–14 siffror.');
    setMsg(null);
    try {
      await byBarcode(c);
      setTyped('');
    } catch {
      setMsg('Uppslaget fungerade inte just nu. Kontrollera internet och försök igen.');
    } finally {
      setBusy(null);
    }
  };

  const choose = (c: Candidate) => {
    setD((cur) => apply(c, { ...cur, chosen: c.mbReleaseId }));
    setShowCands(false);
    setMsg(null);
  };

  const skip = (k: Kind) => setD((cur) => ({ ...cur, done: [...new Set([...cur.done, k])] }));
  const reset = () => {
    setD(fresh());
    setCond('inte_bedomt');
    setCondNote('');
    setMsg(null);
    setEdit(false);
    setShowCands(false);
    setKindOverride(null);
  };

  const add = (status: 'owned' | 'wanted') => {
    const id = uid();
    const r = Object.fromEntries(
      FIELDS.map((f) => {
        const t = vals[f.key].trim();
        return [f.key, t === '' ? null : f.numeric ? Number(t) || null : t];
      }),
    );
    dispatch({
      type: 'addRecord',
      id,
      status,
      condition: cond,
      conditionNote: condNote.trim(),
      release: { ...(r as Record<string, unknown>), ...d.extra, ...(autoCover ? { coverUrl: autoCover } : d.photo ? { coverUrl: d.photo } : {}), artist: vals.artist.trim(), title: vals.title.trim() },
    });
    reset();
    announceAdded(id, status);
    setTab('samlingen');
  };

  const filled = FIELDS.filter((f) => vals[f.key].trim());
  const started = filled.length > 0 || d.done.length > 0;
  const tip =
    kind === 'barcode'
      ? 'Börja med streckkoden på baksidan.'
      : kind === 'label'
        ? ranked.length > 1
          ? `${ranked.length} utgåvor kan stämma. Fota etiketten mitt på skivan, så ser jag vilken det är.`
          : 'Fota etiketten mitt på skivan. Där står katalognummer, skivbolag och land.'
        : kind === 'runout'
          ? 'Fortfarande flera möjliga utgåvor. Fota matrisnumret i den blanka ytan närmast etiketten.'
          : coverMissing && !d.photo
            ? 'Hittade inget omslag på nätet. Fota framsidan, så används ditt foto. Eller tryck Spara.'
            : ready
            ? 'Skivan är identifierad. Kolla uppgifterna och tryck Spara.'
            : 'Skriv in artist och album nedan, så kan du spara.';

  return (
    <div className="page fota">
      <div className="sheet-head">
        <h1 className="tab-title">
          Fota skiva <Info label="Film: så fotar du en skiva" text={<GuideVideo name="fota-skiva" caption="Film med röst och musik, drygt 2 minuter. Slå på ljudet på telefonen." />} />
        </h1>
        {started && (
          <button type="button" className="btn btn-dark btn-sm" onClick={reset}>
            Börja om
          </button>
        )}
      </div>

      <section className="card next-shot">
        <p className="next-tip">
          <b>{nextKind || kindOverride ? `Nästa foto: ${KIND_LABEL[kind]}` : 'Klart att spara'}</b> <Info text={KIND_HELP[kind]} label="Så fotar du" />
        </p>
        <p className="muted small">{tip}</p>
        {busy && <p className="status-box">{busy}</p>}
        {msg && !busy && <p className="status-box">{msg}</p>}
        {kind === 'barcode' && (
          <form
            className="inline-form"
            onSubmit={(e) => {
              e.preventDefault();
              typedBarcode();
            }}
          >
            <input inputMode="numeric" placeholder="Eller skriv siffrorna" value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="Streckkodens siffror" />
            <button type="submit" className="btn btn-dark" disabled={!!busy}>
              Sök
            </button>
          </form>
        )}
        <div className="chips other-shot">
          {(['barcode', 'label', 'runout', 'cover'] as Kind[]).map((k) => (
            <button key={k} type="button" className={'chip' + (k === kind ? ' on' : '')} onClick={() => setKindOverride(k)}>
              {d.done.includes(k) ? '✓ ' : ''}
              {KIND_LABEL[k]}
            </button>
          ))}
        </div>
        {nextKind && !kindOverride && (
          <button type="button" className="textlink" onClick={() => skip(nextKind)}>
            {nextKind === 'barcode' ? 'Skivan har ingen streckkod' : 'Hoppa över det här fotot'}
          </button>
        )}
      </section>

      <section className="card disc-card">
        <div className="disc-top">
          <div className="disc-cover">
            {autoCover ? <img src={autoCover} alt="Omslaget" /> : d.photo ? <img src={d.photo} alt="Ditt foto av omslaget" /> : ready ? <Cover release={{ artist: vals.artist.trim(), title: vals.title.trim() }} /> : <span className="disc-empty" />}
          </div>
          <div>
            <b className="disc-title">{vals.title || 'Album saknas'}</b>
            <span className="muted">{vals.artist || 'Artist saknas'}</span>
            {ready && (
              <span className={'small ' + (autoCover ? 'ok-text' : 'muted')}>
                {!auto.done ? 'Letar efter omslaget …' : autoCover ? '✓ Omslaget hittades' : d.photo ? 'Hittade inget omslag. Ditt foto används.' : 'Hittade inget omslag. Fota det, så används ditt foto.'}
              </span>
            )}
            {chosen && (
              <button type="button" className="textlink" onClick={() => setShowCands(!showCands)}>
                {ranked.length > 1 ? `Utgåva 1 av ${ranked.length} möjliga · byt` : 'Hittad automatiskt · ändra nedan om något är fel'}
              </button>
            )}
          </div>
        </div>
        {showCands && (
          <ul className="slist">
            {ranked.map(({ c, why }) => (
              <li key={c.mbReleaseId} className={'srow' + (c.mbReleaseId === chosen?.c.mbReleaseId ? ' picked' : '')}>
                <button type="button" className="srow-main" onClick={() => choose(c)}>
                  <span className="stext">
                    <b>{[c.country, c.label, c.catalogNo].filter(Boolean).join(' · ') || c.title}</b>
                    <span className="muted small">{[c.year, c.format, c.source].filter(Boolean).join(' · ')}</span>
                    {why.length > 0 && <span className="vprice">Stämmer: {why.join(', ')}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {edit ? (
          FIELDS.map((f) => (
            <label key={f.key} className="erow">
              <span className="flabel">
                {f.label} <Info text={f.help} label={`Om ${f.label}`} />
              </span>
              <input value={vals[f.key]} inputMode={f.numeric ? 'numeric' : 'text'} placeholder="Saknas" onChange={(e) => setD((cur) => ({ ...cur, vals: { ...cur.vals, [f.key]: e.target.value } }))} />
            </label>
          ))
        ) : (
          <ul className="disc-fields">
            {FIELDS.filter((f) => f.key !== 'artist' && f.key !== 'title').map((f) => (
              <li key={f.key}>
                <span className="muted">{f.label}</span>
                <span className={vals[f.key] ? '' : 'missing'}>{vals[f.key] || 'Saknas'}</span>
              </li>
            ))}
          </ul>
        )}
        <button type="button" className="btn btn-dark btn-sm" onClick={() => setEdit(!edit)}>
          {edit ? 'Klar med ändringar' : '✎ Ändra eller skriv in själv'}
        </button>
        <div className="erow">
          <span className="flabel">
            Skick <Info text="Ditt eget omdöme om skivans skick. Påverkar värdet. Läs mer under Guider." label="Om skick" />
          </span>
          <div className="chips">
            {CONDITION_ORDER.map((c) => (
              <button key={c} type="button" className={'chip' + (cond === c ? ' on' : '')} onClick={() => setCond(c)}>
                {CONDITION_LABEL[c]}
              </button>
            ))}
          </div>
          <input value={condNote} onChange={(e) => setCondNote(e.target.value)} placeholder="Egen anteckning, t.ex. lite knaster på sida A" aria-label="Anteckning om skicket" />
        </div>
      </section>

      <div className="fota-bar">
        <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { onPhoto(e.target.files?.[0]); e.target.value = ''; }} />
        <button type="button" className={'btn wide ' + (nextKind || kindOverride ? 'btn-green' : 'btn-dark')} disabled={!!busy} onClick={() => fileRef.current?.click()}>
          📷 Fota {KIND_LABEL[kind].toLowerCase()}
        </button>
        <div className="row-btns">
          <button type="button" className={'btn ' + (nextKind ? 'btn-dark' : 'btn-green')} disabled={!ready || !!busy} onClick={() => add('owned')}>
            Spara i samlingen
          </button>
          <button type="button" className="btn btn-dark" disabled={!ready || !!busy} onClick={() => add('wanted')}>
            Önskelistan
          </button>
        </div>
      </div>
    </div>
  );
}

export function LaterTab({ title, step, text }: { title: string; step: number; text: string }) {
  return (
    <div className="page">
      <h1 className="tab-title">{title}</h1>
      <div className="later">
        <p>{text}</p>
        <p className="muted">Byggs i steg {step}.</p>
      </div>
    </div>
  );
}

export function GuiderTab() {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className="page">
      <h1 className="tab-title">Guider</h1>
      <ul className="guides">
        {GUIDES.map((g, i) => (
          <li key={g.title}>
            <button type="button" className="guide-btn press" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
              {g.title}
              <span aria-hidden>{open === i ? '−' : '+'}</span>
            </button>
            {open === i && (
              <div className="guide-body">
                {g.video && <GuideVideo name={g.video} />}
                {g.paragraphs.map((p) =>
                  p.startsWith('## ') ? (
                    <h3 key={p} className="guide-h">{p.slice(3)}</h3>
                  ) : (
                    <p key={p}>{p}</p>
                  ),
                )}
                <button type="button" className="btn btn-green btn-close" onClick={() => setOpen(null)}>
                  ✕ Stäng
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

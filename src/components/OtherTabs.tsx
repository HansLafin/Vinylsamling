'use client';
import { mbFetch } from '@/lib/mbFetch';
import { useEffect, useRef, useState } from 'react';
import { uid, useStore } from '@/lib/store';
import { CONDITION_LABEL, CONDITION_ORDER } from '@/lib/selectors';
import type { Condition, EditableField, Release } from '@/lib/types';
import { type BarcodeHit } from '@/lib/mbBarcode';
import { lookupByBarcode, lookupByCatno } from '@/lib/barcodeLookup';
import { readBarcode } from '@/lib/barcode';
import { PREVIEW } from '@/lib/store';
import { Cover, Info } from './ui';
import { FIELDS } from './RecordDetail';
import { useAppUi } from './appui';
import { GUIDES } from '@/data/guides';


const DRAFT = 'vinylsamling.fota.utkast';

type Hit = BarcodeHit;

const STEPS = ['Streckkod', 'Etikett', 'Matris', 'Omslag', 'Spara'] as const;
const STEP_HELP = [
  'Fota streckkoden på baksidan, eller skriv siffrorna. Appen letar upp skivan i Discogs, MusicBrainz, Deezer och Apple. Äldre skivor saknar ofta streckkod: tryck då Hoppa över.',
  'Titta på etiketten mitt på skivan och på omslagets baksida och rygg. Där står artist, album, katalognummer (t.ex. SHVL 804), skivbolag, land ("Made in Sweden") och ofta år. Har du katalognumret kan appen leta upp skivan åt dig.',
  'Matrisnumret (runout) är inristat i den blanka ytan mellan sista spåret och etiketten. Luta skivan i snett ljus för att läsa det. Det visar om skivan är en förstautgåva. Hoppa över om du inte orkar.',
  'Appen hämtar omslaget själv. Hittas inget kan du fota omslaget, så sparas bilden i telefonen.',
  'Kolla att uppgifterna stämmer, välj skick och spara.',
];
const DRAFT_STEP = 'vinylsamling.fota.steg';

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

export function FotaTab() {
  const { data, dispatch } = useStore();
  const token = data.settings?.discogsToken;
  const { setTab, announceAdded } = useAppUi();
  const empty = () => Object.fromEntries(FIELDS.map((f) => [f.key, ''])) as Record<EditableField, string>;
  const draft = () => {
    try {
      return JSON.parse(localStorage.getItem(DRAFT) ?? 'null') as Record<string, unknown> | null;
    } catch {
      return null;
    }
  };
  // Utkastet sparas i telefonen, så inget försvinner om appen startas om mitt i.
  const [vals, setVals] = useState<Record<EditableField, string>>(() => {
    const d = draft();
    const base = empty();
    if (d) for (const k of Object.keys(base) as EditableField[]) if (typeof d[k] === 'string') base[k] = d[k] as string;
    return base;
  });
  const [extra, setExtra] = useState<Pick<Release, 'mbReleaseGroupId' | 'discogsReleaseId'>>(() => {
    const d = draft();
    return {
      mbReleaseGroupId: typeof d?._mb === 'string' ? d._mb : null,
      discogsReleaseId: typeof d?._dc === 'number' ? d._dc : null,
    };
  });
  const [photo, setPhoto] = useState<string | null>(() => {
    const d = draft();
    return typeof d?._photo === 'string' ? d._photo : null;
  });
  const [step, setStep] = useState<number>(() => {
    const n = Number(typeof localStorage !== 'undefined' ? localStorage.getItem(DRAFT_STEP) : 0);
    return n >= 0 && n < STEPS.length ? n : 0;
  });
  const [cond, setCond] = useState<Condition>('inte_bedomt');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const coverRef = useRef<HTMLInputElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const ready = !!(vals.artist.trim() && vals.title.trim());

  useEffect(() => {
    try {
      if (Object.values(vals).some((v) => v) || photo)
        localStorage.setItem(DRAFT, JSON.stringify({ ...vals, _mb: extra.mbReleaseGroupId ?? null, _dc: extra.discogsReleaseId ?? null, _photo: photo }));
      else localStorage.removeItem(DRAFT);
      localStorage.setItem(DRAFT_STEP, String(step));
    } catch {}
  }, [vals, extra, photo, step]);

  const go = (n: number) => {
    setStep(Math.max(0, Math.min(STEPS.length - 1, n)));
    setMsg(null);
    setHits(null);
    setBusy(null);
    setTimeout(() => topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30);
  };

  const showHits = (found: Hit[]) => {
    setHits(found);
    setPicked(null);
  };

  const lookup = async (raw: string) => {
    const c = raw.replace(/\D/g, '');
    if (c.length < 8) return setMsg('Streckkoden ska vara 8–14 siffror.');
    if (PREVIEW) return setMsg('Uppslaget fungerar i den riktiga appen, inte i förhandsvisningen.');
    setCode(c);
    setVals((v) => ({ ...v, barcode: c }));
    setBusy('Letar efter skivan …');
    setMsg(null);
    setHits(null);
    try {
      const { hits: found } = await lookupByBarcode(c, token);
      if (!found.length)
        setMsg(`Streckkoden ${c} hittades inte. Den sparas ändå. Tryck Nästa och skriv in uppgifterna från etiketten.${token ? '' : ' Med en gratis Discogs-nyckel under Min profil hittas många fler skivor.'}`);
      else showHits(found);
    } catch (e) {
      setMsg((e as Error).message === 'upptaget' ? 'Musikdatabasen är upptagen just nu. Försök igen om en minut, eller tryck Nästa.' : 'Uppslaget fungerade inte just nu. Kontrollera internet, eller tryck Nästa.');
    } finally {
      setBusy(null);
    }
  };

  const lookupCat = async () => {
    const c = vals.catalogNo.trim();
    if (c.length < 2) return;
    if (PREVIEW) return setMsg('Uppslaget fungerar i den riktiga appen, inte i förhandsvisningen.');
    setBusy('Letar efter katalognumret …');
    setMsg(null);
    setHits(null);
    try {
      const { hits: found } = await lookupByCatno(c, token);
      if (!found.length) setMsg(`Katalognumret ${c} hittades inte. Fyll i resten själv och tryck Nästa.`);
      else showHits(found);
    } catch {
      setMsg('Uppslaget fungerade inte just nu. Fyll i själv och tryck Nästa.');
    } finally {
      setBusy(null);
    }
  };

  const onPhoto = async (f: File | undefined) => {
    if (!f) return;
    setBusy('Läser streckkoden …');
    setMsg(null);
    setHits(null);
    try {
      const c = await readBarcode(f);
      if (!c) {
        setBusy(null);
        setMsg('Hittade ingen streckkod i bilden. Ta en ny bild rakt framifrån i bra ljus, skriv siffrorna, eller tryck Hoppa över.');
        return;
      }
      await lookup(c);
    } catch {
      setBusy(null);
      setMsg('Bilden kunde inte läsas. Prova igen eller tryck Hoppa över.');
    }
  };

  const onCover = async (f: File | undefined) => {
    if (!f) return;
    try {
      setPhoto(await smallJpeg(f));
    } catch {
      setMsg('Bilden kunde inte läsas. Prova igen.');
    }
  };

  // Välj en träff: fyll i det som finns och gå vidare. Det du redan skrivit och som saknas i träffen ligger kvar.
  const pick = (h: Hit) => {
    setVals((v) => {
      const next = { ...v };
      for (const f of FIELDS) {
        const x = (h as unknown as Record<string, unknown>)[f.key];
        if (x !== null && x !== undefined && String(x) !== '') next[f.key] = String(x);
      }
      return next;
    });
    setExtra({ mbReleaseGroupId: h.mbReleaseGroupId ?? null, discogsReleaseId: h.discogsReleaseId ?? null });
    setPicked(h.mbReleaseId);
    setHits(null);
    setMsg(`Vald: ${h.artist} – ${h.title}${h.country ? ` (${h.country})` : ''}. Tryck Nästa.`);
  };

  const reset = () => {
    setVals(empty());
    setExtra({});
    setPhoto(null);
    setCond('inte_bedomt');
    setHits(null);
    setPicked(null);
    setCode('');
    setMsg(null);
    setStep(0);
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
      release: { ...(r as Record<string, unknown>), ...extra, ...(photo ? { coverUrl: photo } : {}), artist: vals.artist.trim(), title: vals.title.trim() },
    });
    reset();
    announceAdded(id, status);
    setTab('samlingen');
  };

  const field = (k: EditableField) => {
    const f = FIELDS.find((x) => x.key === k)!;
    return (
      <label key={k} className="erow">
        <span className="flabel">
          {f.label} <Info text={f.help} label={`Om ${f.label}`} />
        </span>
        <input value={vals[k]} inputMode={f.numeric ? 'numeric' : 'text'} placeholder="Saknas" onChange={(e) => setVals((v) => ({ ...v, [k]: e.target.value }))} />
      </label>
    );
  };

  const hitList = hits && (
    <>
      <p className="muted small">Välj den som stämmer med din skiva. Kolla land och skivbolag på etiketten.</p>
      <ul className="slist">
        {hits.map((h) => (
          <li key={h.mbReleaseId} className="srow">
            <button type="button" className="srow-main" onClick={() => pick(h)}>
              <span className="stext">
                <b>
                  {h.artist} – {h.title}
                </b>
                <span className="muted small">{[h.year, h.country, h.label, h.catalogNo, h.format].filter(Boolean).join(' · ')}</span>
                {h.source && <span className="muted small">Källa: {h.source}</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="btn btn-dark wide" onClick={() => setHits(null)}>
        Ingen stämmer
      </button>
    </>
  );

  const last = step === STEPS.length - 1;
  const canNext = step === 0 || step === 2 || step === 3 || (step === 1 && ready);

  return (
    <div className="page">
      <div ref={topRef} />
      <div className="sheet-head">
        <h1 className="tab-title">Fota skiva</h1>
        {(Object.values(vals).some((v) => v) || step > 0) && (
          <button type="button" className="btn btn-dark btn-sm" onClick={reset}>
            Börja om
          </button>
        )}
      </div>

      <ol className="steps" aria-label="Steg">
        {STEPS.map((s, i) => (
          <li key={s}>
            <button type="button" className={'step' + (i === step ? ' on' : i < step ? ' done' : '')} aria-current={i === step ? 'step' : undefined} onClick={() => (i <= 1 || ready ? go(i) : undefined)}>
              <span className="step-n">{i < step ? '✓' : i + 1}</span>
              <span className="step-t">{s}</span>
            </button>
          </li>
        ))}
      </ol>

      <section className="card fstep">
        <h2>
          {['1. Streckkod', '2. Etiketten', '3. Matrisnummer', '4. Omslag', '5. Granska och spara'][step]} <Info text={STEP_HELP[step]} label="Så gör du" />
        </h2>

        {step === 0 && (
          <>
            <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { onPhoto(e.target.files?.[0]); e.target.value = ''; }} />
            <button type="button" className="btn btn-green wide" disabled={!!busy} onClick={() => fileRef.current?.click()}>
              📷 Fota streckkoden
            </button>
            <form
              className="inline-form"
              onSubmit={(e) => {
                e.preventDefault();
                lookup(code);
              }}
            >
              <input inputMode="numeric" placeholder="Eller skriv siffrorna" value={code} onChange={(e) => setCode(e.target.value)} aria-label="Streckkodens siffror" />
              <button type="submit" className="btn btn-dark" disabled={!!busy || code.replace(/\D/g, '').length < 8}>
                Sök
              </button>
            </form>
          </>
        )}

        {step === 1 && (
          <>
            {field('artist')}
            {field('title')}
            <div className="erow">
              <span className="flabel">
                Katalognummer <Info text={FIELDS.find((f) => f.key === 'catalogNo')!.help} label="Om Katalognummer" />
              </span>
              <form
                className="inline-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  lookupCat();
                }}
              >
                <input value={vals.catalogNo} placeholder="T.ex. 825 776-1" autoCapitalize="characters" aria-label="Katalognummer" onChange={(e) => setVals((v) => ({ ...v, catalogNo: e.target.value }))} />
                <button type="submit" className="btn btn-dark" disabled={!!busy || vals.catalogNo.trim().length < 2}>
                  Sök
                </button>
              </form>
            </div>
            {field('label')}
            {field('country')}
            {field('year')}
          </>
        )}

        {step === 2 && (
          <>
            {field('matrixA')}
            {field('matrixB')}
          </>
        )}

        {step === 3 && (
          <div className="fcover">
            <div className="fcover-img">
              {photo ? <img src={photo} alt="Ditt foto av omslaget" /> : ready ? <Cover release={{ artist: vals.artist.trim(), title: vals.title.trim() }} /> : <span className="muted small">Fyll i artist och album först.</span>}
            </div>
            <input ref={coverRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { onCover(e.target.files?.[0]); e.target.value = ''; }} />
            <div className="row-btns">
              <button type="button" className="btn btn-dark" onClick={() => coverRef.current?.click()}>
                📷 {photo ? 'Fota igen' : 'Fota omslaget själv'}
              </button>
              {photo && (
                <button type="button" className="btn btn-dark" onClick={() => setPhoto(null)}>
                  Använd appens bild
                </button>
              )}
            </div>
          </div>
        )}

        {step === 4 && (
          <>
            {!ready && <p className="status-box">Artist och albumtitel behövs. Fyll i dem här nedan.</p>}
            {FIELDS.map((f) => field(f.key))}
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
            </div>
          </>
        )}

        {busy && <p className="status-box">{busy}</p>}
        {msg && <p className="status-box">{msg}</p>}
        {hitList}
        {picked && !hits && step === 0 && <p className="muted small">Fel skiva? Sök igen eller rätta i nästa steg.</p>}
      </section>

      <div className="step-nav">
        {last ? (
          <>
            <button type="button" className="btn btn-green wide" disabled={!ready} onClick={() => add('owned')}>
              Lägg till i samlingen
            </button>
            <button type="button" className="btn btn-green wide" disabled={!ready} onClick={() => add('wanted')}>
              Lägg till i önskelistan
            </button>
          </>
        ) : (
          <button type="button" className="btn btn-green wide" disabled={!canNext || !!busy} onClick={() => go(step + 1)}>
            {step === 1 && !ready ? 'Fyll i artist och album' : step === 1 || (step === 0 && (picked || vals.barcode)) ? 'Nästa' : step === 0 ? 'Hoppa över, skriv in själv' : 'Nästa (eller hoppa över)'}
          </button>
        )}
        {step > 0 && (
          <button type="button" className="btn btn-dark wide" onClick={() => go(step - 1)}>
            ← Tillbaka
          </button>
        )}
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
                {g.paragraphs.map((p) => (
                  <p key={p}>{p}</p>
                ))}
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

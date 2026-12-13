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
import { Info } from './ui';
import { FIELDS } from './RecordDetail';
import { useAppUi } from './appui';
import { GUIDES } from '@/data/guides';


const DRAFT = 'vinylsamling.fota.utkast';

type Hit = BarcodeHit;

export function FotaTab() {
  const { data, dispatch } = useStore();
  const token = data.settings?.discogsToken;
  const [catno, setCatno] = useState('');
  const { setTab, announceAdded } = useAppUi();
  const empty = () => Object.fromEntries(FIELDS.map((f) => [f.key, ''])) as Record<EditableField, string>;
  // Utkastet sparas i telefonen, så inget försvinner om appen startas om mitt i.
  const [vals, setVals] = useState<Record<EditableField, string>>(() => {
    try {
      const d = JSON.parse(localStorage.getItem(DRAFT) ?? 'null');
      if (d && typeof d === 'object') {
        const base = empty();
        for (const k of Object.keys(base) as EditableField[]) if (typeof d[k] === 'string') base[k] = d[k];
        return base;
      }
    } catch {}
    return empty();
  });
  const [manual, setManual] = useState(() => Object.values(vals).some((v) => v));
  const [extra, setExtra] = useState<Pick<Release, 'mbReleaseGroupId' | 'discogsReleaseId'>>(() => {
    try {
      const mb = JSON.parse(localStorage.getItem(DRAFT) ?? 'null')?._mb;
      return typeof mb === 'string' ? { mbReleaseGroupId: mb } : {};
    } catch {
      return {};
    }
  });
  const [cond, setCond] = useState<Condition>('inte_bedomt');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [hits, setHits] = useState<Hit[] | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const ready = vals.artist.trim() && vals.title.trim();

  useEffect(() => {
    try {
      if (Object.values(vals).some((v) => v)) localStorage.setItem(DRAFT, JSON.stringify({ ...vals, _mb: extra.mbReleaseGroupId ?? null }));
      else localStorage.removeItem(DRAFT);
    } catch {}
  }, [vals, extra]);

  const lookup = async (raw: string) => {
    const c = raw.replace(/\D/g, '');
    if (c.length < 8) return setMsg('Streckkoden ska vara 8–14 siffror.');
    if (PREVIEW) return setMsg('Uppslaget fungerar i den riktiga appen, inte i förhandsvisningen.');
    setCode(c);
    setBusy('Letar efter skivan …');
    setMsg(null);
    setHits(null);
    try {
      const { hits: found, trace } = await lookupByBarcode(c, token);
      if (!found.length) {
        setMsg(`Streckkoden ${c} hittades inte (${trace}). ${token ? '' : 'Med en gratis Discogs-nyckel under Min profil hittas många fler skivor. '}Sök på katalognumret nedan, eller skriv in skivan manuellt, så sparas streckkoden med.`);
        setVals((v) => ({ ...v, barcode: c }));
        setManual(true);
      } else setHits(found);
    } catch (e) {
      setMsg((e as Error).message === 'upptaget' ? 'Musikdatabasen är upptagen just nu. Försök igen om en minut.' : 'Uppslaget fungerade inte just nu. Kontrollera internet och försök igen.');
    } finally {
      setBusy(null);
    }
  };

  const lookupCat = async () => {
    const c = catno.trim();
    if (c.length < 2) return;
    if (PREVIEW) return setMsg('Uppslaget fungerar i den riktiga appen, inte i förhandsvisningen.');
    setBusy('Letar efter katalognumret …');
    setMsg(null);
    setHits(null);
    try {
      const { hits: found, trace } = await lookupByCatno(c, token);
      if (!found.length) {
        setMsg(`Katalognumret ${c} hittades inte (${trace}). Skriv in skivan manuellt.`);
        setVals((v) => ({ ...v, catalogNo: c }));
      } else setHits(found);
    } catch {
      setMsg('Uppslaget fungerade inte just nu. Kontrollera internet och försök igen.');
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
        setMsg('Hittade ingen streckkod i bilden. Ta en ny bild rakt framifrån i bra ljus, eller skriv siffrorna under strecken.');
        return;
      }
      await lookup(c);
    } catch {
      setBusy(null);
      setMsg('Bilden kunde inte läsas. Prova igen.');
    }
  };

  const pick = (h: Hit) => {
    const next = empty();
    for (const f of FIELDS) {
      const v = (h as unknown as Record<string, unknown>)[f.key];
      if (v !== null && v !== undefined) next[f.key] = String(v);
    }
    setVals(next);
    setExtra({ mbReleaseGroupId: h.mbReleaseGroupId ?? null, discogsReleaseId: h.discogsReleaseId ?? null });
    setHits(null);
    setManual(true);
  };

  const reset = () => {
    setVals(empty());
    setExtra({});
    setCond('inte_bedomt');
    setManual(false);
    setHits(null);
    setCode('');
    setMsg(null);
  };

  const add = (status: 'owned' | 'wanted') => {
    const id = uid();
    const r = Object.fromEntries(
      FIELDS.map((f) => {
        const t = vals[f.key].trim();
        return [f.key, t === '' ? null : f.numeric ? Number(t) || null : t];
      }),
    );
    dispatch({ type: 'addRecord', id, status, condition: cond, release: { ...(r as Record<string, unknown>), ...extra, artist: vals.artist.trim(), title: vals.title.trim() } });
    reset();
    announceAdded(id, status);
    setTab('samlingen');
  };

  return (
    <div className="page">
      <h1 className="tab-title">Fota skiva</h1>

      <section className="card">
        <h2>
          Streckkod <Info text="Fota streckkoden på baksidan. Telefonen läser siffrorna själv och letar upp skivan i MusicBrainz, en öppen musikdatabas. Äldre skivor från före 1980-talet saknar ofta streckkod, skriv då in dem manuellt." />
        </h2>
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
        <form
          className="inline-form"
          onSubmit={(e) => {
            e.preventDefault();
            lookupCat();
          }}
        >
          <input placeholder="Eller katalognummer, t.ex. 825 776-1" value={catno} onChange={(e) => setCatno(e.target.value)} aria-label="Katalognummer" autoCapitalize="characters" />
          <button type="submit" className="btn btn-dark" disabled={!!busy || catno.trim().length < 2}>
            Sök
          </button>
        </form>
        {busy && <p className="status-box">{busy}</p>}
        {msg && (
          <div className="status-box">
            <p>{msg}</p>
            <button
              type="button"
              className="btn btn-green btn-sm"
              onClick={() => {
                setManual(true);
                setTimeout(() => document.getElementById('manuell')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
              }}
            >
              {vals.barcode ? 'Fortsätt och skriv in skivan' : 'Fortsätt utan streckkod'}
            </button>
          </div>
        )}
        <p className="muted small">Streckkoden är frivillig. Saknas den, eller hittas den inte, skriv in skivan manuellt.</p>
        {hits && (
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
          </>
        )}
      </section>

      <section className="card">
        <h2>
          Var hittar jag uppgifterna? <Info text="De här uppgifterna och ditt bedömda skick räcker för att hitta exakt rätt utgåva och värdera den. Omslagsbilden hämtar appen själv." />
        </h2>
        <ul className="where">
          <li><b>Artist och albumtitel:</b> omslaget och etiketten.</li>
          <li><b>Katalognummer:</b> omslagets rygg, baksidan och skivans mittetikett (t.ex. SHVL 804).</li>
          <li><b>Matrisnummer (runout):</b> inristat i den blanka ytan mellan sista spåret och etiketten. Läs i snett ljus.</li>
          <li><b>Skivbolag och utgivningsland:</b> etiketten och baksidan ("Made in Sweden", "Printed in UK").</li>
          <li><b>Utgivningsår och streckkod:</b> etiketten och baksidan, om de finns.</li>
        </ul>
      </section>

      {!manual ? (
        <button type="button" className="btn btn-green wide" onClick={() => setManual(true)}>
          Skriv in manuellt
        </button>
      ) : (
        <section className="card" id="manuell">
          <div className="sheet-head">
            <h2>{extra.mbReleaseGroupId ? 'Stämmer uppgifterna?' : 'Skriv in manuellt'}</h2>
            <button type="button" className="btn btn-green btn-close" onClick={reset}>
              ✕ Stäng
            </button>
          </div>
          {FIELDS.map((f) => (
            <label key={f.key} className="erow">
              <span className="flabel">
                {f.label} <Info text={f.help} label={`Om ${f.label}`} />
              </span>
              <input value={vals[f.key]} inputMode={f.numeric ? 'numeric' : 'text'} placeholder="Saknas" onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })} />
            </label>
          ))}
          <div className="erow">
            <span className="flabel">Skick</span>
            <div className="chips">
              {CONDITION_ORDER.map((c) => (
                <button key={c} type="button" className={'chip' + (cond === c ? ' on' : '')} onClick={() => setCond(c)}>
                  {CONDITION_LABEL[c]}
                </button>
              ))}
            </div>
          </div>
          {ready && (
            <div className="row-btns">
              <button type="button" className="btn btn-green" onClick={() => add('owned')}>
                Lägg till i samlingen
              </button>
              <button type="button" className="btn btn-green" onClick={() => add('wanted')}>
                Lägg till i önskelistan
              </button>
            </div>
          )}
        </section>
      )}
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

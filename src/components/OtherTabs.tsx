'use client';
import { useState } from 'react';
import { uid, useStore } from '@/lib/store';
import { CONDITION_LABEL, CONDITION_ORDER } from '@/lib/selectors';
import type { Condition, EditableField } from '@/lib/types';
import { Info } from './ui';
import { FIELDS } from './RecordDetail';
import { useAppUi } from './appui';

const PHOTO_SLOTS = [
  { key: 'etikett', label: 'Etikett', help: 'Ger artist, titel, katalognummer, skivbolag, etikettdesign, pressningsland och år.' },
  { key: 'baksida', label: 'Baksida', help: 'Ger katalognummer, "Printed in …", år och ©/℗-text.' },
  { key: 'streckkod', label: 'Streckkod', help: 'Hittar albumet snabbt, men inte alltid exakt land.' },
  { key: 'deadwax', label: 'Deadwax A/B', help: 'Matrisnummer. Behövs bara för att skilja nästan likadana pressningar åt. Ta närbild i vinklat ljus.' },
];

export function FotaTab() {
  const { dispatch } = useStore();
  const { setTab, announceAdded } = useAppUi();
  const [manual, setManual] = useState(false);
  const empty = () => Object.fromEntries(FIELDS.map((f) => [f.key, ''])) as Record<EditableField, string>;
  const [vals, setVals] = useState(empty);
  const [cond, setCond] = useState<Condition>('inte_bedomt');
  const ready = vals.artist.trim() && vals.title.trim();

  const add = (status: 'owned' | 'wanted') => {
    const id = uid();
    const r = Object.fromEntries(
      FIELDS.map((f) => {
        const t = vals[f.key].trim();
        return [f.key, t === '' ? null : f.numeric ? Number(t) || null : t];
      }),
    );
    dispatch({ type: 'addRecord', id, status, condition: cond, release: { ...(r as Record<string, unknown>), artist: vals.artist.trim(), title: vals.title.trim() } });
    setVals(empty());
    setCond('inte_bedomt');
    setManual(false);
    announceAdded(id, status);
    setTab('samlingen');
  };

  return (
    <div className="page">
      <h1 className="tab-title">Fota skiva</h1>
      <div className="slots">
        {PHOTO_SLOTS.map((s) => (
          <div key={s.key} className="slot">
            <button type="button" className="slot-btn" disabled aria-label={`Fota ${s.label}`}>
              <span aria-hidden>＋</span>
            </button>
            <span className="slot-label">
              {s.label} <Info text={s.help} label={`Om ${s.label}`} />
            </span>
          </div>
        ))}
      </div>
      <div className="row-btns">
        <span className="muted">Kameran och avläsningen kommer i steg 3</span>
        <Info text="Foton läses av med bildigenkänning på servern, som kräver ett konto hos Anthropic. Manuell inmatning fungerar redan nu." />
      </div>

      {!manual ? (
        <button type="button" className="btn btn-green wide" onClick={() => setManual(true)}>
          Skriv in manuellt
        </button>
      ) : (
        <section className="card">
          <div className="sheet-head">
            <h2>Skriv in manuellt</h2>
            <button type="button" className="btn btn-green btn-close" onClick={() => setManual(false)}>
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
  const guides = [
    ['Så identifierar du en pressning', 'Börja med katalognumret på etiketten eller ryggen. Kontrollera pressningsland ("Made in …") och år på etiketten. Matrisnumret i deadwax är den säkraste identifieraren när två pressningar ser likadana ut.'],
    ['"Made in EEC" är inte ett land', 'Skivor märkta "Made in EEC" räknas som Europa. Discogs listar dem så. Fyll aldrig i ett visst land bara utifrån EEC-märkningen.'],
    ['Deadwax och runout', 'Deadwax är den blanka ringen mellan sista spåret och etiketten. Där står matrisnumret ingraverat. Fota i vinklat ljus, gärna med en ficklampa från sidan.'],
  ];
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className="page">
      <h1 className="tab-title">Guider</h1>
      <ul className="guides">
        {guides.map(([t, body], i) => (
          <li key={t}>
            <button type="button" className="guide-btn press" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
              {t}
              <span aria-hidden>{open === i ? '−' : '+'}</span>
            </button>
            {open === i && <p className="guide-body">{body}</p>}
          </li>
        ))}
      </ul>
      <p className="muted small">Fler guider kommer i steg 10.</p>
    </div>
  );
}

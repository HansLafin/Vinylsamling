'use client';
import { useState } from 'react';
import { uid, useStore } from '@/lib/store';
import { CONDITION_LABEL, CONDITION_ORDER, formatDate, formatSek, friendsWith, profileById, visibleRecords } from '@/lib/selectors';
import { matchReleases, pressingLabel } from '@/lib/match';
import type { Condition, EditableField, RecordView } from '@/lib/types';
import { Avatar, CloseButton, Confirm, Cover, Info } from './ui';
import { useStack } from './stack';
import { SpotifyPlayer } from './SpotifyPlayer';
import { ValueCard } from './ValueCard';

export const FIELDS: { key: EditableField; label: string; help: string; numeric?: boolean }[] = [
  { key: 'artist', label: 'Artist', help: 'Artisten eller gruppen.' },
  { key: 'title', label: 'Titel', help: 'Albumets titel.' },
  { key: 'catalogNo', label: 'Katalognummer', help: 'Skivbolagets kod för utgåvan. Står på etikett, rygg eller baksida.' },
  { key: 'matrixA', label: 'Matris A', help: 'Matrisnumret ingraverat i deadwax på sida A. Den säkraste identifieraren.' },
  { key: 'matrixB', label: 'Matris B', help: 'Matrisnumret ingraverat i deadwax på sida B.' },
  { key: 'country', label: 'Pressningsland', help: 'Landet där pressningen gjordes. "Made in EEC" betyder Europa, inte ett visst land.' },
  { key: 'year', label: 'Pressningsår', help: 'Året för just den här pressningen, inte albumets första utgåva.', numeric: true },
  { key: 'label', label: 'Skivbolag', help: 'Till exempel Parlophone, CBS, EMI eller Sonet.' },
  { key: 'labelDesign', label: 'Etikettdesign', help: 'Färger, logga och randtext. Hjälper att datera utgåvan.' },
  { key: 'barcode', label: 'Streckkod', help: 'EAN-koden på baksidan. Samma kod kan finnas på pressningar från flera länder.' },
];

/** En rad: etikett + värde eller "Saknas". Egen skiva kan redigeras direkt på raden. */
function FieldRow({ label, help, value, editable, numeric, onSave }: { label: string; help: string; value: string | number | null | undefined; editable: boolean; numeric?: boolean; onSave: (v: string | number | null) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const empty = value == null || value === '';
  const save = () => {
    const t = draft.trim();
    onSave(t === '' ? null : numeric ? Number(t) || null : t);
    setEditing(false);
  };
  return (
    <div className="frow">
      <span className="flabel">
        {label} <Info text={help} label={`Om ${label}`} />
      </span>
      {editing ? (
        <form
          className="finput"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <input autoFocus value={draft} inputMode={numeric ? 'numeric' : 'text'} onChange={(e) => setDraft(e.target.value)} onBlur={save} aria-label={label} />
        </form>
      ) : editable ? (
        <button
          type="button"
          className={'fval editable' + (empty ? ' missing' : '')}
          onClick={() => {
            setDraft(empty ? '' : String(value));
            setEditing(true);
          }}
        >
          {empty ? 'Saknas' : String(value)}
        </button>
      ) : (
        <span className={'fval' + (empty ? ' missing' : '')}>{empty ? 'Saknas' : String(value)}</span>
      )}
    </div>
  );
}

function ConditionRows({ view, editable }: { view: RecordView; editable: boolean }) {
  const { dispatch } = useStore();
  const [open, setOpen] = useState(false);
  const [cond, setCond] = useState<Condition>(view.record.condition);
  const [note, setNote] = useState(view.record.conditionNote);
  return (
    <>
      <div className="frow">
        <span className="flabel">
          Skick <Info text="Sätts av dig. Skicket ändrar inte marknadsvärdet automatiskt i den här versionen." label="Om Skick" />
        </span>
        {editable ? (
          <button type="button" className={'fval editable' + (view.record.condition === 'inte_bedomt' ? ' missing' : '')} onClick={() => setOpen(!open)}>
            {CONDITION_LABEL[view.record.condition]}
          </button>
        ) : (
          <span className="fval">{CONDITION_LABEL[view.record.condition]}</span>
        )}
      </div>
      {view.record.conditionNote && !open && (
        <div className="frow sub">
          <span className="flabel" />
          <span className="fval note">{view.record.conditionNote}</span>
        </div>
      )}
      {open && (
        <div className="cond-edit">
          <div className="chips">
            {CONDITION_ORDER.map((c) => (
              <button key={c} type="button" className={'chip' + (cond === c ? ' on' : '')} onClick={() => setCond(c)}>
                {CONDITION_LABEL[c]}
              </button>
            ))}
          </div>
          <input value={note} onChange={(e) => setNote(e.target.value)} aria-label="Kommentar om skicket" />
          <div className="row-btns">
            <button type="button" className="btn btn-dark" onClick={() => setOpen(false)}>
              ✕ Stäng
            </button>
            <button
              type="button"
              className="btn btn-green"
              onClick={() => {
                dispatch({ type: 'updateRecord', id: view.record.id, fields: {}, condition: cond, conditionNote: note.trim() });
                setOpen(false);
              }}
            >
              Spara skick
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function RecordDetail({ recordId }: { recordId: string }) {
  const { data, me, dispatch } = useStore();
  const { push, pop, popWhile } = useStack();
  const [story, setStory] = useState(false);
  const [photos, setPhotos] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [added, setAdded] = useState(false);

  const rec = data.records.find((r) => r.id === recordId);
  if (!rec) return null;
  const isMine = true;
  const view = visibleRecords(data, me.id, me.id).find((v) => v.record.id === recordId);
  if (!view) {
    return (
      <div className="page">
        <div className="detail-top"><CloseButton onClick={pop} /></div>
        <p className="empty">Skivan är inte längre synlig.</p>
      </div>
    );
  }
  const r = view.release;

  return (
    <div className="page detail">
      <div className="detail-top">
        <CloseButton onClick={pop} />
      </div>
      <header className="detail-head">
        <Cover release={r} />
        <div>
          <h1>{r.title}</h1>
          <p className="artist">{r.artist}</p>
          {isMine && rec.status === 'wanted' && <p className="pill">Önskelista</p>}
        </div>
      </header>

      {rec.status === 'wanted' && (
        <div className="row-btns">
          <button type="button" className="btn btn-green" onClick={() => dispatch({ type: 'moveRecord', id: rec.id, status: 'owned' })}>
            Jag har köpt den
          </button>
        </div>
      )}

      <section className="card">
        <h2>Om skivan</h2>
        {FIELDS.map((f) => (
          <FieldRow
            key={f.key}
            label={f.label}
            help={f.help}
            value={r[f.key]}
            numeric={f.numeric}
            editable={isMine}
            onSave={(v) => dispatch({ type: 'updateRecord', id: rec.id, fields: { [f.key]: v } })}
          />
        ))}
        {<ConditionRows key={rec.condition + rec.conditionNote} view={view} editable={isMine} />}
      </section>

      <SpotifyPlayer release={r} />

      <ValueCard view={view} />

      <section className="card">
        <h2>Övrigt</h2>
        {!story ? (
          <button type="button" className="btn btn-dark wide" onClick={() => setStory(true)}>
            Skivans historia
          </button>
        ) : (
          <div className="story">
            <CloseButton onClick={() => setStory(false)} />
            <p>{r.history || 'Ingen historia hämtad ännu. Hämtas på begäran när internetkällorna kopplas in.'}</p>
            <CloseButton onClick={() => setStory(false)} />
          </div>
        )}
        {isMine && (
          <>
            <button type="button" className="btn btn-dark wide" onClick={() => setPhotos(!photos)}>
              {photos ? 'Dölj fotostegen' : 'Visa fotostegen'}
            </button>
            {photos && <p className="muted">Inga foton sparade för den här skivan.</p>}
            <button type="button" className="btn btn-green wide" onClick={() => push({ kind: 'edit', recordId: rec.id })}>
              Ändra uppgifter
            </button>
            <button type="button" className="btn btn-dark wide" disabled>
              Fota på nytt
            </button>
            <button type="button" className="btn btn-danger-ghost wide" onClick={() => setConfirmDel(true)}>
              Ta bort skiva
            </button>
          </>
        )}
      </section>

      {confirmDel && (
        <Confirm
          text={`Ta bort ${r.artist} – ${r.title} från ${rec.status === 'owned' ? 'samlingen' : 'önskelistan'}?`}
          yes="Ta bort"
          onNo={() => setConfirmDel(false)}
          onYes={() => {
            setConfirmDel(false);
            dispatch({ type: 'deleteRecord', id: rec.id });
            popWhile((v) => (v.kind === 'record' || v.kind === 'edit') && v.recordId === rec.id);
          }}
        />
      )}
    </div>
  );
}

export function EditRecord({ recordId }: { recordId: string }) {
  const { data, me, dispatch } = useStore();
  const { pop } = useStack();
  const view = visibleRecords(data, me.id, me.id).find((v) => v.record.id === recordId);
  const [vals, setVals] = useState<Record<EditableField, string>>(() =>
    Object.fromEntries(FIELDS.map((f) => [f.key, view?.release[f.key] == null ? '' : String(view.release[f.key])])) as Record<EditableField, string>,
  );
  const [cond, setCond] = useState<Condition>(view?.record.condition ?? 'inte_bedomt');
  const [note, setNote] = useState(view?.record.conditionNote ?? '');
  if (!view) return null;

  const save = () => {
    const fields = Object.fromEntries(
      FIELDS.map((f) => {
        const t = vals[f.key].trim();
        return [f.key, t === '' ? null : f.numeric ? Number(t) || null : t];
      }),
    );
    dispatch({ type: 'updateRecord', id: recordId, fields, condition: cond, conditionNote: note.trim() });
    pop();
  };

  return (
    <div className="page detail">
      <div className="detail-top">
        <h1 className="edit-title">Ändra uppgifter</h1>
        <CloseButton onClick={pop} />
      </div>
      <form
        className="card edit-form"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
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
        <label className="erow">
          <span className="flabel">Kommentar om skicket</span>
          <input value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <div className="row-btns end">
          <button type="button" className="btn btn-green btn-close" onClick={pop}>
            ✕ Stäng
          </button>
          <button type="submit" className="btn btn-green">
            Spara ändringar
          </button>
        </div>
      </form>
    </div>
  );
}

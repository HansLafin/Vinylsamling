'use client';
import { useState } from 'react';
import { uid, useStore } from '@/lib/store';
import { CONDITION_LABEL, CONDITION_ORDER, formatDate, formatSek, friendsWith, profileById, visibleRecords } from '@/lib/selectors';
import { matchReleases, pressingLabel } from '@/lib/match';
import type { Condition, EditableField, RecordView } from '@/lib/types';
import { Avatar, CloseButton, Confirm, Cover, Info } from './ui';
import { useStack } from './stack';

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
  const isMine = rec.ownerId === me.id;
  // Vännens skiva läses alltid genom samma regler som databasen ska ha.
  const view = visibleRecords(data, me.id, rec.ownerId).find((v) => v.record.id === recordId);
  if (!view) {
    return (
      <div className="page">
        <div className="detail-top"><CloseButton onClick={pop} /></div>
        <p className="empty">Skivan är inte längre synlig.</p>
      </div>
    );
  }
  const owner = profileById(data, rec.ownerId)!;
  const r = view.release;
  const atFriends = isMine ? friendsWith(data, me.id, view) : [];
  const myCopy = !isMine ? visibleRecords(data, me.id, me.id).find((v) => matchReleases(v.release, r)) : undefined;
  const iHaveIt = myCopy && myCopy.record.status === 'owned';
  const alreadyWanted = !isMine && visibleRecords(data, me.id, me.id, 'wanted').some((v) => v.record.releaseId === rec.releaseId);
  const spotifyUrl = `https://open.spotify.com/search/${encodeURIComponent(`${r.artist} ${r.title}`)}`;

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
          {!isMine && (
            <p className="owner">
              <Avatar profile={owner} size={20} /> {owner.name}s skiva
            </p>
          )}
          {isMine && rec.status === 'wanted' && <p className="pill">Önskelista</p>}
          {isMine && rec.hiddenFromFriends && <p className="pill dim">Dold för vänner</p>}
        </div>
      </header>

      {!isMine && (
        <div className="row-btns">
          {myCopy ? (
            <button type="button" className="btn btn-green" onClick={() => push({ kind: 'record', recordId: myCopy.record.id })}>
              {iHaveIt ? 'Öppna min skiva' : 'Öppna i min önskelista'}
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-green"
              disabled={alreadyWanted || added}
              onClick={() => {
                dispatch({ type: 'addWantedFrom', id: uid(), releaseId: rec.releaseId });
                setAdded(true);
              }}
            >
              {added || alreadyWanted ? 'Finns i din önskelista' : 'Lägg till i min önskelista'}
            </button>
          )}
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
        {(isMine || owner.privacy.shareCondition) && <ConditionRows key={rec.condition + rec.conditionNote} view={view} editable={isMine} />}
        {myCopy && !isMine && (() => {
          const lvl = matchReleases(myCopy.release, r);
          return (
            <div className="frow">
              <span className="flabel">Jämfört med din</span>
              <span className="fval">
                <span className={'tag ' + (lvl === 'same_pressing' ? 'tag-same' : 'tag-other')}>{lvl === 'same_pressing' ? 'Samma pressning' : 'Annan pressning'}</span>
                {lvl !== 'same_pressing' && (
                  <span className="diff">
                    {me.name}: {pressingLabel(myCopy.release)} · {owner.name}: {pressingLabel(r)}
                  </span>
                )}
              </span>
            </div>
          );
        })()}
      </section>

      {atFriends.length > 0 && (
        <section className="card">
          <h2>Hos vänner</h2>
          {atFriends.map((m) => {
            const p = profileById(data, m.view.record.ownerId)!;
            return (
              <button key={m.view.record.id} type="button" className="friend-hit press" onClick={() => push({ kind: 'record', recordId: m.view.record.id })}>
                <Avatar profile={p} size={28} />
                <span>{p.name}</span>
                <span className={'tag ' + (m.level === 'same_pressing' ? 'tag-same' : 'tag-other')}>{m.level === 'same_pressing' ? 'Samma pressning' : 'Annan pressning'}</span>
                {m.level !== 'same_pressing' && <span className="diff">{pressingLabel(m.view.release)}</span>}
              </button>
            );
          })}
        </section>
      )}

      <section className="card">
        <h2>Lyssna på Spotify</h2>
        <div className="row-btns">
          <button type="button" className="btn btn-green" disabled>
            ▶ Spela i Spotify
          </button>
          <a className="btn btn-green" href={spotifyUrl} target="_blank" rel="noreferrer">
            Öppna i Spotify
          </a>
          <Info text="Spelaren i appen, med snurrande skiva och nål, byggs i steg 5. Öppna i Spotify söker redan nu på artist och titel." />
        </div>
      </section>

      {(isMine || owner.privacy.shareValues) && (
        <section className="card">
          <h2>Värde &amp; pris</h2>
          {view.valuation ? (
            <>
              <div className="frow">
                <span className="flabel">
                  Medianpris över tid <Info text={`${view.valuation.basis} Period: ${view.valuation.period}.`} />
                </span>
                <span className="fval strong">
                  {formatSek(view.valuation.valueSek)}
                  {view.valuation.preliminary && <span className="pill">Preliminärt</span>}
                </span>
              </div>
              <div className="frow sub">
                <span className="flabel">Period</span>
                <span className="fval">{view.valuation.period}</span>
              </div>
              <div className="frow">
                <span className="flabel">
                  Prishistorik{' '}
                  <Info
                    text={
                      view.history.length
                        ? `Historiken täcker ${formatDate(view.history[0].date)} till ${formatDate(view.history[view.history.length - 1].date)}. Ett helt år bakåt går oftast inte att få fram, eftersom Discogs inte ger datum och få sålda priser finns. Historiken byggs på framåt vid varje uppdatering.`
                        : 'Ingen historik ännu. Den byggs på framåt vid varje värdeuppdatering. Ett år bakåt går oftast inte att få fram.'
                    }
                  />
                </span>
                <span className="fval">{view.history.length ? '' : 'Saknas'}</span>
              </div>
              {view.history.length > 0 && (
                <ul className="history">
                  {view.history.map((p) => (
                    <li key={p.date}>
                      <span>{formatDate(p.date)}</span>
                      <span>{formatSek(p.valueSek)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <div className="frow">
              <span className="flabel">Medianpris över tid</span>
              <span className="fval missing">Saknas</span>
            </div>
          )}
        </section>
      )}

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
  const [hidden, setHidden] = useState(view?.record.hiddenFromFriends ?? false);
  if (!view) return null;

  const save = () => {
    const fields = Object.fromEntries(
      FIELDS.map((f) => {
        const t = vals[f.key].trim();
        return [f.key, t === '' ? null : f.numeric ? Number(t) || null : t];
      }),
    );
    dispatch({ type: 'updateRecord', id: recordId, fields, condition: cond, conditionNote: note.trim(), hiddenFromFriends: hidden });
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
        <div className="erow">
          <span className="flabel">
            Dölj för vänner <Info text="Skivan syns då inte på din sida för vänner, och inte i deras jämförelser." />
          </span>
          <button type="button" className={'toggle' + (hidden ? ' on' : '')} role="switch" aria-checked={hidden} onClick={() => setHidden(!hidden)}>
            {hidden ? 'Dold' : 'Synlig'}
          </button>
        </div>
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

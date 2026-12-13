'use client';
import { refreshCover, useAlbumInfo } from '@/lib/albumInfo';
import { useEffect, useState } from 'react';
import { uid, useStore } from '@/lib/store';
import { CONDITION_LABEL, CONDITION_ORDER, formatDate, formatSek, friendsWith, profileById, visibleRecords } from '@/lib/selectors';
import { matchReleases, pressingLabel } from '@/lib/match';
import type { Condition, EditableField, RecordView, Release } from '@/lib/types';
import { Avatar, CloseButton, Confirm, Cover, Info } from './ui';
import { useStack } from './stack';
import { SpotifyPlayer } from './SpotifyPlayer';
import { ValueCard } from './ValueCard';

// Bara det som behövs för att hitta rätt utgåva och värdera den (plus skicket nedan).
export const FIELDS: { key: EditableField; label: string; help: string; numeric?: boolean }[] = [
  { key: 'artist', label: 'Artist', help: 'Artisten eller gruppen. Grunden för att hitta rätt skiva.' },
  { key: 'title', label: 'Albumtitel', help: 'Albumets titel. Grunden för att hitta rätt skiva.' },
  { key: 'catalogNo', label: 'Katalognummer', help: 'Står oftast på omslagets rygg, baksidan och skivans mittetikett, till exempel SHVL 804 eller PCS 7067. Skiljer olika länders och årtals utgåvor åt.' },
  { key: 'matrixA', label: 'Matrisnummer sida A', help: 'Runout: tecken och siffror som är inristade eller stämplade i den blanka ytan mellan sista spåret och mittetiketten. Avslöjar om det är en förstautgåva eller en senare återpressning.' },
  { key: 'matrixB', label: 'Matrisnummer sida B', help: 'Samma sak på sida B.' },
  { key: 'label', label: 'Skivbolag', help: 'Står på etiketten och baksidan av omslaget, till exempel Parlophone, CBS, EMI eller Sonet.' },
  { key: 'country', label: 'Utgivningsland', help: 'Står på etiketten och baksidan, till exempel "Made in Sweden" eller "Printed in UK". "Made in EEC" betyder Europa.' },
  { key: 'year', label: 'Utgivningsår', help: 'Året för just den här utgåvan, inte albumets första utgåva. Gör sökningen snabbare.', numeric: true },
  { key: 'barcode', label: 'Streckkod', help: 'EAN-koden på baksidan, när den finns. Gör sökningen snabbare. Äldre skivor saknar ofta streckkod.' },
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
      {!open && (view.record.conditionNote || editable) && (
        <div className="frow sub">
          <span className="flabel">Anteckning</span>
          {editable ? (
            <button type="button" className={'fval editable note' + (view.record.conditionNote ? '' : ' missing')} onClick={() => setOpen(true)}>
              {view.record.conditionNote || '✎ Skriv en anteckning'}
            </button>
          ) : (
            <span className="fval note">{view.record.conditionNote}</span>
          )}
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
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Egen anteckning, t.ex. lite knaster på sida A" aria-label="Anteckning om skicket" />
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

export function RecordDetail({ recordId, play = false }: { recordId: string; play?: boolean }) {
  const { data, me, dispatch } = useStore();
  const { push, pop, popWhile } = useStack();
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
        <Sleeve release={r} />
        <div>
          <h1>{r.title}</h1>
          <p className="artist">{r.artist}</p>
          {isMine && rec.status === 'wanted' && <p className="pill">Önskelista</p>}
        </div>
      </header>

      {isMine && <FetchCover key={r.artist + '|' + r.title} recordId={rec.id} artist={r.artist} title={r.title} cover={r.coverUrl ?? null} />}

      {rec.status === 'wanted' && (
        <div className="row-btns">
          <button type="button" className="btn btn-green" onClick={() => dispatch({ type: 'moveRecord', id: rec.id, status: 'owned' })}>
            Jag har köpt den
          </button>
        </div>
      )}

      <section className="card">
        <h2>
          Om skivan <Info text="De här uppgifterna och skicket räcker för att hitta exakt rätt utgåva och värdera den." />
        </h2>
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

      <SpotifyPlayer release={r} autoOpen={play} />

      <ValueCard view={view} />

      <section className="card">
        <h2>Övrigt</h2>
        {isMine && (
          <>
            <button type="button" className="btn btn-green wide" onClick={() => push({ kind: 'edit', recordId: rec.id })}>
              Ändra uppgifter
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
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Egen anteckning, t.ex. lite knaster på sida A" />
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

function FetchCover({ recordId, artist, title, cover }: { recordId: string; artist: string; title: string; cover: string | null }) {
  const { dispatch } = useStore();
  const own = !cover || cover.startsWith('data:');
  const [state, setState] = useState<'idle' | 'busy' | 'none' | 'same' | 'ok'>('idle');
  const auto = useAlbumInfo(artist, title, { coverUrl: own ? null : cover });
  // Ett eget foto byts automatiskt mot det riktiga omslaget när det hittas.
  useEffect(() => {
    if (own && auto.coverUrl) dispatch({ type: 'setCover', id: recordId, coverUrl: auto.coverUrl });
  }, [own, auto.coverUrl, recordId, dispatch]);
  const searching = own && !auto.done;
  return (
    <div className="fetch-cover">
      <button
        type="button"
        className="btn btn-green btn-sm"
        disabled={state === 'busy' || searching}
        onClick={async () => {
          setState('busy');
          const url = await refreshCover(artist, title).catch(() => null);
          if (!url) return setState('none');
          if (url === cover) return setState('same');
          dispatch({ type: 'setCover', id: recordId, coverUrl: url });
          setState('ok');
        }}
      >
        {state === 'busy' || searching ? 'Letar efter omslaget …' : 'Hämta omslag'}
      </button>
      {state === 'none' && <p className="muted small">Hittade inget omslag för {artist} – {title}. Kolla att artist och album är rätt stavade under Om skivan.</p>}
      {state === 'same' && <p className="muted small">Det här är det omslag som finns att hämta.</p>}
      {state === 'ok' && <p className="muted small ok-text">✓ Omslaget är hämtat.</p>}
      {state === 'idle' && own && auto.done && !auto.coverUrl && <p className="muted small">Hittade inget omslag. {cover ? 'Ditt eget foto visas.' : ''}</p>}
    </div>
  );
}

/** Färg från omslaget (snitt av pixlarna). Går det inte (t.ex. bilden får inte läsas) används en färg från namnet. */
function useCoverTint(url: string | null, seed: string): string {
  const fallback = (() => {
    let h = 0;
    for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return `hsl(${h % 360} 45% 35%)`;
  })();
  const [tint, setTint] = useState<string | null>(null);
  useEffect(() => {
    setTint(null);
    if (!url) return;
    let alive = true;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = c.height = 8;
        const g = c.getContext('2d', { willReadFrequently: true });
        if (!g) return;
        g.drawImage(img, 0, 0, 8, 8);
        const d = g.getImageData(0, 0, 8, 8).data;
        let r = 0, gr = 0, b = 0;
        for (let i = 0; i < d.length; i += 4) {
          r += d[i];
          gr += d[i + 1];
          b += d[i + 2];
        }
        const n = d.length / 4;
        if (alive) setTint(`rgb(${Math.round(r / n)} ${Math.round(gr / n)} ${Math.round(b / n)})`);
      } catch {}
    };
    img.src = url;
    return () => {
      alive = false;
    };
  }, [url]);
  return tint ?? fallback;
}

/** Omslaget med skivan bakom. Skivan glider ut och snurrar när den spelar, och sidan tonas i omslagets färg. */
function Sleeve({ release }: { release: Release }) {
  const found = useAlbumInfo(release.artist, release.title, { coverUrl: release.coverUrl?.startsWith('data:') ? null : release.coverUrl });
  const url = found.coverUrl || release.coverUrl || null;
  const tint = useCoverTint(url, release.artist + release.title);
  const [spinning, setSpinning] = useState(false);
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ id: string; playing: boolean }>).detail;
      if (d?.id === release.id) setSpinning(d.playing);
    };
    window.addEventListener('mvw-playing', on);
    return () => window.removeEventListener('mvw-playing', on);
  }, [release.id]);
  return (
    <>
      <div className="detail-tint" style={{ ['--tint' as string]: tint }} aria-hidden />
      <div className={'sleeve' + (spinning ? ' spinning' : '')}>
        <span className="sleeve-disc" aria-hidden />
        <Cover release={release} />
      </div>
    </>
  );
}

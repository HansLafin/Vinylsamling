'use client';
import { useMemo, useState } from 'react';
import { uid, useStore } from '@/lib/store';
import { visibleRecords } from '@/lib/selectors';
import { markDuplicates, parseImport, type ImportRow } from '@/lib/importer';
import { CloseButton, Info } from './ui';
import { useStack } from './stack';
import { useAppUi } from './appui';

const SKIP_TEXT: Record<NonNullable<ImportRow['skip']>, string> = {
  duplicate: 'Finns redan',
  duplicate_in_file: 'Dubblett i filen',
  missing_artist_title: 'Saknar artist eller titel',
};

/** Importera skivor från den gamla appen: fil eller inklistrad text, förhandsgranskning först. */
export function ImportPanel() {
  const { data, me, dispatch } = useStore();
  const { pop, popWhile } = useStack();
  const { setTab } = useAppUi();
  const [text, setText] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [rows, setRows] = useState<ImportRow[] | null>(null);
  const [done, setDone] = useState<number | null>(null);
  const mine = useMemo(() => visibleRecords(data, me.id, me.id), [data, me.id]);

  const read = (t: string) => {
    setErr(null);
    setDone(null);
    try {
      const parsed = parseImport(t);
      if (!parsed.length) {
        setErr('Hittade inga skivor. Kontrollera att första raden har rubriker som Artist och Titel.');
        setRows(null);
        return;
      }
      setRows(markDuplicates(parsed, mine));
    } catch {
      setErr('Kunde inte läsa texten. Den behöver vara CSV (från Excel/Numbers) eller JSON.');
      setRows(null);
    }
  };

  const ok = rows?.filter((r) => !r.skip) ?? [];
  const skipped = rows?.filter((r) => r.skip) ?? [];

  return (
    <div className="page">
      <div className="detail-top">
        <h1 className="edit-title">Importera skivor</h1>
        <CloseButton onClick={pop} />
      </div>

      {done !== null ? (
        <section className="card">
          <h2>{done} skivor importerade</h2>
          <button
            type="button"
            className="btn btn-green wide"
            onClick={() => {
              popWhile(() => true);
              setTab('samlingen');
            }}
          >
            Visa samlingen
          </button>
        </section>
      ) : (
        <>
          <section className="card">
            <h2>
              Välj fil eller klistra in{' '}
              <Info text="Fungerar med en export från den gamla appen, Discogs eller ett kalkylark sparat som CSV. Rubriker som Artist, Titel, Katalognummer, Matrisnummer, Skivbolag, Utgivningsland, Utgivningsår, Streckkod, Skick och Status (Äger/Önskelista) känns igen. Inget sparas förrän du trycker Importera." />
            </h2>
            <label className="btn btn-dark wide file-btn">
              Välj fil
              <input
                type="file"
                accept=".csv,.json,.txt,text/csv,application/json,text/plain"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const t = await f.text();
                  setText(t);
                  read(t);
                  e.target.value = '';
                }}
              />
            </label>
            <textarea className="paste" rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder="Artist;Titel;Katalognummer;…" aria-label="Klistra in" />
            <button type="button" className="btn btn-green wide" disabled={!text.trim()} onClick={() => read(text)}>
              Läs in
            </button>
            {err && <p className="status-box">{err}</p>}
          </section>

          {rows && (
            <section className="card">
              <h2>
                {ok.length} nya{skipped.length ? `, ${skipped.length} hoppas över` : ''}
              </h2>
              <ul className="import-list">
                {rows.map((r, i) => (
                  <li key={i} className={r.skip ? 'skip' : ''}>
                    <span>
                      <b>{r.release.artist || 'Saknas'}</b> – {r.release.title || 'Saknas'}
                      <small>{[r.release.country, r.release.year, r.release.catalogNo].filter(Boolean).join(' · ')}</small>
                    </span>
                    <span className="pill dim">{r.skip ? SKIP_TEXT[r.skip] : r.status === 'owned' ? 'Äger' : 'Önskelista'}</span>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="btn btn-green wide"
                disabled={!ok.length}
                onClick={() => {
                  dispatch({ type: 'importMany', rows: ok.map((r) => ({ id: uid(), release: r.release, status: r.status, condition: r.condition, conditionNote: r.conditionNote })) });
                  setDone(ok.length);
                  setRows(null);
                  setText('');
                }}
              >
                Importera {ok.length} skivor
              </button>
            </section>
          )}
        </>
      )}
    </div>
  );
}

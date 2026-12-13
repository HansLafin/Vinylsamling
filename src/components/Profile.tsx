'use client';
import { useRef, useState } from 'react';
import { PREVIEW, useStore } from '@/lib/store';
import { visibleRecords } from '@/lib/selectors';
import { backupText, deliverFile, readBackup, toCsv } from '@/lib/backup';
import type { AppData } from '@/lib/types';
import { Avatar, CloseButton, Confirm, Info } from './ui';
import { useStack } from './stack';

export function MyProfile() {
  const { data, me, dispatch } = useStore();
  const { pop, push } = useStack();
  const owned = visibleRecords(data, me.id, me.id, 'owned');
  const [confirm, setConfirm] = useState<{ text: string; yes: string; run: () => void } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const settings = data.settings ?? {};
  const last = settings.lastBackupAt ? new Date(settings.lastBackupAt) : null;
  const day = new Date().toISOString().slice(0, 10);

  const saveBackup = async () => {
    setMsg(null);
    const r = await deliverFile(`myvinylworld-sakerhetskopia-${day}.json`, 'application/json', backupText(data));
    if (r !== 'cancelled') {
      dispatch({ type: 'updateSettings', patch: { lastBackupAt: new Date().toISOString() } });
      setMsg('Säkerhetskopian är klar. Spara den i Filer eller iCloud Drive.');
    }
  };

  const exportCsv = async () => {
    const rows = visibleRecords(data, me.id, me.id).map((v) => ({
      lista: v.record.status === 'owned' ? 'Äger' : 'Önskelista',
      artist: v.release.artist,
      titel: v.release.title,
      år: v.release.year ?? '',
      land: v.release.country ?? '',
      skivbolag: v.release.label ?? '',
      katalognummer: v.release.catalogNo ?? '',
      streckkod: v.release.barcode ?? '',
      matris_a: v.release.matrixA ?? '',
      matris_b: v.release.matrixB ?? '',
      skick: v.record.condition,
      anteckning: v.record.conditionNote,
      värde_sek: v.valuation?.valueSek ?? '',
    }));
    await deliverFile(`myvinylworld-skivor-${day}.csv`, 'text/csv', toCsv(rows));
  };

  const onRestore = async (f: File | undefined) => {
    if (!f) return;
    setMsg(null);
    const d: AppData | null = readBackup(await f.text());
    if (!d) return setMsg('Filen är inte en säkerhetskopia från MyVinylWorld. Vill du lägga till skivor från en lista, använd Importera skivor.');
    setConfirm({
      text: `Ersätta samlingen i telefonen med säkerhetskopian (${d.records.length} skivor)? Det som finns i telefonen nu försvinner.`,
      yes: 'Ersätt',
      run: () => {
        dispatch({ type: 'restore', data: d });
        setMsg('Samlingen är återställd.');
      },
    });
  };

  return (
    <div className="page">
      <div className="detail-top">
        <h1 className="edit-title">Min profil</h1>
        <CloseButton onClick={pop} />
      </div>
      <section className="card">
        <div className="prof-head">
          <Avatar profile={me} size={64} ring />
          <div className="grow">
            <label className="erow">
              <span className="flabel">Namn</span>
              <input value={me.name} placeholder="Ditt namn" onChange={(e) => dispatch({ type: 'updateProfile', patch: { name: e.target.value } })} />
            </label>
          </div>
        </div>
        <label className="erow">
          <span className="flabel">
            Hemort <Info text="Kartan i Butiker startar här." />
          </span>
          <input value={me.hometown} placeholder="T.ex. Jönköping" onChange={(e) => dispatch({ type: 'updateProfile', patch: { hometown: e.target.value } })} />
        </label>
        <label className="erow">
          <span className="flabel">Favoritskiva</span>
          <select value={me.favoriteRecordId ?? ''} onChange={(e) => dispatch({ type: 'updateProfile', patch: { favoriteRecordId: e.target.value || null } })}>
            <option value="">Ingen</option>
            {owned.map((v) => (
              <option key={v.record.id} value={v.record.id}>
                {v.release.artist} – {v.release.title}
              </option>
            ))}
          </select>
        </label>
      </section>

      <button type="button" className="btn btn-green wide" onClick={() => push({ kind: 'import' })}>
        Importera skivor
      </button>

      <section className="card">
        <h2>
          Säkerhetskopia <Info text="Samlingen finns bara i den här telefonen. Spara en säkerhetskopia ibland, till exempel i iCloud Drive, så kan du läsa in den på en ny telefon." />
        </h2>
        <p className={last ? 'muted small' : 'status-box'}>
          {last ? `Senaste säkerhetskopia: ${last.toLocaleDateString('sv-SE')}` : 'Du har inte gjort någon säkerhetskopia än.'}
        </p>
        <button type="button" className="btn btn-green wide" onClick={saveBackup}>
          Spara säkerhetskopia
        </button>
        <div className="row-btns">
          <button type="button" className="btn btn-dark" onClick={() => fileRef.current?.click()}>
            Återställ från fil
          </button>
          <button type="button" className="btn btn-dark" onClick={exportCsv}>
            Exportera lista (CSV)
          </button>
        </div>
        <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => { onRestore(e.target.files?.[0]); e.target.value = ''; }} />
        {msg && <p className="status-box">{msg}</p>}
      </section>

      <section className="card">
        <h2>
          Priser från Discogs <Info text="Frivilligt. Med en egen gratis nyckel från Discogs kan appen hämta aktuella priser till dina skivor. Nyckeln sparas bara i den här telefonen." />
        </h2>
        <label className="erow">
          <span className="flabel">Discogs-nyckel (Personal access token)</span>
          <input
            type="password"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            placeholder="Klistra in nyckeln här"
            value={settings.discogsToken ?? ''}
            onChange={(e) => dispatch({ type: 'updateSettings', patch: { discogsToken: e.target.value.trim() || undefined } })}
          />
        </label>
        <p className="muted small">
          {settings.discogsToken ? 'Nyckeln är sparad.' : 'Skaffa den på discogs.com → Settings → Developers → Generate new token.'}
        </p>
      </section>

      <section className="card">
        <h2>{PREVIEW ? 'Förhandsvisning' : 'Börja om'}</h2>
        <button
          type="button"
          className="btn btn-danger-ghost wide"
          onClick={() =>
            setConfirm({
              text: PREVIEW ? 'Återställ all testdata?' : 'Radera hela samlingen i den här telefonen? Det går inte att ångra om du inte har en säkerhetskopia.',
              yes: PREVIEW ? 'Återställ' : 'Radera allt',
              run: () => dispatch({ type: 'reset' }),
            })
          }
        >
          {PREVIEW ? 'Återställ testdata' : 'Radera allt i telefonen'}
        </button>
      </section>
      <p className="muted small version">Version {process.env.NEXT_PUBLIC_VERSION}</p>

      {confirm && (
        <Confirm
          text={confirm.text}
          yes={confirm.yes}
          onYes={() => {
            confirm.run();
            setConfirm(null);
          }}
          onNo={() => setConfirm(null)}
        />
      )}
    </div>
  );
}

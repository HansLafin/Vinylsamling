'use client';
import { useRef, useState } from 'react';
import { PREVIEW, useStore } from '@/lib/store';
import { visibleRecords } from '@/lib/selectors';
import { backupText, deliverFile, readBackup, toCsv } from '@/lib/backup';
import { checkToken } from '@/lib/discogs';
import type { AppData } from '@/lib/types';
import { Avatar, CloseButton, Confirm, Info } from './ui';
import { useStack } from './stack';
import { CloudCard } from './CloudBackup';
import { ThemeCard } from './ThemeCard';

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

  const [tokenMsg, setTokenMsg] = useState<string | null>(null);
  const testToken = async () => {
    if (!settings.discogsToken) return;
    setTokenMsg('Kontrollerar …');
    try {
      const name = await checkToken((u, i) => fetch(u, i), settings.discogsToken);
      setTokenMsg(`Nyckeln fungerar. Du är inloggad på Discogs som ${name}.`);
    } catch (e) {
      setTokenMsg((e as Error).message || 'Kunde inte nå Discogs just nu.');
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

  // Profilbild: välj eller ta en bild, beskärs till en kvadrat och sparas liten i telefonen.
  const photoRef = useRef<HTMLInputElement>(null);
  const onAvatar = async (f: File | undefined) => {
    if (!f) return;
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
      c.width = c.height = 240;
      c.getContext('2d')!.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, 240, 240);
      dispatch({ type: 'updateProfile', patch: { photo: c.toDataURL('image/jpeg', 0.8) } });
    } catch {
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  return (
    <div className="page">
      <div className="detail-top">
        <h1 className="edit-title">Min profil</h1>
        <CloseButton onClick={pop} />
      </div>
      <section className="card">
        <div className="prof-head">
          <div className="avatar-edit">
            <button type="button" className="avatar-btn" onClick={() => photoRef.current?.click()} aria-label="Byt profilbild">
              <Avatar profile={me} size={72} ring />
              <span className="avatar-cam" aria-hidden>
                📷
              </span>
            </button>
            <input ref={photoRef} type="file" accept="image/*" hidden onChange={(e) => { onAvatar(e.target.files?.[0]); e.target.value = ''; }} />
            {me.photo && (
              <button type="button" className="textlink" onClick={() => dispatch({ type: 'updateProfile', patch: { photo: null } })}>
                Ta bort bild
              </button>
            )}
          </div>
          <div className="grow">
            <label className="erow">
              <span className="flabel">Namn</span>
              <input value={me.name} placeholder="Ditt namn" onChange={(e) => dispatch({ type: 'updateProfile', patch: { name: e.target.value } })} />
            </label>
          </div>
        </div>
        <label className="erow">
          <span className="flabel">
            Hemort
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

      <ThemeCard />

      <button type="button" className="btn btn-green wide" onClick={() => push({ kind: 'import' })}>
        Importera skivor
      </button>

      <CloudCard />

      <section className="card">
        <h2>
          Säkerhetskopia som fil <Info text="Ett extra sätt att spara samlingen: en fil som du sparar i Filer eller iCloud Drive och kan läsa in på en ny telefon." />
        </h2>
        <p className="muted small">
          {last ? `Senaste fil: ${last.toLocaleDateString('sv-SE')}` : 'Du har inte sparat någon fil än.'}
        </p>
        <button type="button" className="btn btn-green wide" onClick={saveBackup}>
          Spara som fil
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
        <p className="muted small">{settings.discogsToken ? 'Nyckeln är sparad i telefonen.' : 'Ingen nyckel ännu. Se stegen nedan.'}</p>
        {settings.discogsToken && (
          <button type="button" className="btn btn-dark btn-sm" disabled={tokenMsg === 'Kontrollerar …'} onClick={testToken}>
            Testa nyckeln
          </button>
        )}
        {tokenMsg && <p className="status-box">{tokenMsg}</p>}
        <details className="howto" open={!settings.discogsToken}>
          <summary>Så skaffar du en gratis Discogs-nyckel</summary>
          <ol>
            <li>
              Öppna <a href="https://www.discogs.com/users/create" target="_blank" rel="noreferrer">discogs.com</a> i Safari och skapa ett gratis konto med din e-post och ett lösenord. Har du redan ett konto, logga bara in.
            </li>
            <li>Discogs skickar ett mejl. Öppna det och tryck på länken för att bekräfta kontot.</li>
            <li>
              Öppna <a href="https://www.discogs.com/settings/developers" target="_blank" rel="noreferrer">Discogs inställningar för utvecklare</a>. Logga in om Discogs ber om det. (Du hittar samma sida via din profilbild, Settings och sedan Developers.)
            </li>
            <li>Tryck på knappen <b>Generate new token</b>.</li>
            <li>En lång rad med bokstäver och siffror visas. Det är din nyckel. Markera hela raden och välj <b>Kopiera</b>.</li>
            <li>Gå tillbaka till MyVinylWorld, hit till Min profil, håll fingret i fältet Discogs-nyckel ovan och välj <b>Klistra in</b>.</li>
            <li>Tryck på <b>Testa nyckeln</b>. Står det att den fungerar är du klar.</li>
            <li>Öppna en skiva, scrolla till Värde och tryck <b>Hämta pris från Discogs</b>. Välj den utgåva som stämmer med din skiva.</li>
          </ol>
          <p className="muted small">
            Nyckeln är gratis och personlig, så dela den inte med någon. Den sparas bara i den här telefonen. Den följer med om du sparar säkerhetskopian som fil, men aldrig i den automatiska säkerhetskopian. Vill du stänga av den trycker du <b>Revoke</b> på samma Discogs-sida.
          </p>
        </details>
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

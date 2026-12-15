'use client';
import { useEffect, useRef, useState } from 'react';
import { PREVIEW, useStore } from '@/lib/store';
import { acceptInvite, autoBackup, CloudError, createInvite, fetchBackup, inviteSlotsLeft, inviteText, loadSession, mergeRestored, requestReset, signIn, signOut, uploadBackup, type CloudSession } from '@/lib/cloud';
import { Confirm, Info } from './ui';

function useSession(): CloudSession | null {
  const [s, setS] = useState<CloudSession | null>(null);
  useEffect(() => {
    const read = () => setS(loadSession());
    read();
    window.addEventListener('mvw-cloud', read);
    window.addEventListener('storage', read);
    return () => {
      window.removeEventListener('mvw-cloud', read);
      window.removeEventListener('storage', read);
    };
  }, []);
  return s;
}

const when = (iso: string) =>
  new Date(iso).toLocaleString('sv-SE', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Automatisk säkerhetskopia en gång per dygn, när appen öppnas eller kommer tillbaka. */
export function useCloudAuto() {
  const { data } = useStore();
  const ref = useRef(data);
  ref.current = data;
  useEffect(() => {
    if (PREVIEW) return;
    let busy = false;
    const run = async () => {
      if (busy || document.visibilityState !== 'visible' || !loadSession()) return;
      busy = true;
      try {
        await autoBackup(ref.current);
      } catch {
        // Försöker igen om en timme, eller nästa gång appen öppnas efter det.
      } finally {
        busy = false;
      }
    };
    const t = setTimeout(run, 3000);
    document.addEventListener('visibilitychange', run);
    return () => {
      clearTimeout(t);
      document.removeEventListener('visibilitychange', run);
    };
  }, []);
}

export function CloudCard() {
  const { data, dispatch } = useStore();
  const s = useSession();
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ text: string; yes: string; run: () => void } | null>(null);
  const [mode, setMode] = useState<'login' | 'create'>('login');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [pw2, setPw2] = useState('');

  const err = (e: unknown) => setMsg(e instanceof CloudError ? e.message : 'Något gick fel. Försök igen.');

  const login = async () => {
    if (busy) return;
    setMsg(null);
    if (!email.trim() || !pw) return setMsg('Skriv din e-post och ditt lösenord.');
    setBusy('login');
    try {
      await signIn(email, pw);
      setPw('');
      await afterLogin();
    } catch (e) {
      err(e);
    } finally {
      setBusy(null);
    }
  };

  const create = async () => {
    if (busy) return;
    setMsg(null);
    if (code.trim().length < 16) return setMsg('Skriv vänkoden du fick, hela koden.');
    if (!name.trim()) return setMsg('Skriv ditt namn.');
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setMsg('Skriv din e-post.');
    if (pw.length < 8) return setMsg('Välj ett lösenord med minst 8 tecken.');
    if (pw !== pw2) return setMsg('Lösenorden är inte likadana. Skriv samma i båda rutorna.');
    setBusy('create');
    try {
      await acceptInvite(code, name, email, pw);
      setPw('');
      setPw2('');
      setCode('');
      setMode('login');
      await afterLogin('Kontot är skapat. ');
    } catch (e) {
      err(e);
    } finally {
      setBusy(null);
    }
  };

  const afterLogin = async (pre = '') => {
    {
      const cloud = await fetchBackup();
      if (!cloud) {
        if (data.records.length) {
          await uploadBackup(data);
          setMsg(pre + 'Du är inloggad. Den första säkerhetskopian är gjord.');
        } else setMsg(pre + 'Du är inloggad. Säkerhetskopian görs när du har lagt in skivor.');
      } else if (cloud.records > data.records.length) {
        setMsg(pre + `Du är inloggad. Det finns en säkerhetskopia från ${when(cloud.updatedAt)} med ${cloud.records} skivor. Tryck Återställ från säkerhetskopian om du vill ha tillbaka den.`);
      } else {
        await uploadBackup(data);
        setMsg(pre + 'Du är inloggad. Säkerhetskopian är gjord.');
      }
    }
  };

  const forgot = async () => {
    if (busy) return;
    setMsg(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setMsg('Skriv din e-post i rutan ovan först. Tryck sedan Glömt lösenordet? igen.');
    setBusy('reset');
    try {
      await requestReset(email);
      setMsg(`Ett mejl är på väg till ${email.trim()}. Öppna det och tryck på länken. Då öppnas appen och du väljer ett nytt lösenord. Syns inget mejl inom några minuter, titta i skräpposten.`);
    } catch (e) {
      err(e);
    } finally {
      setBusy(null);
    }
  };

  const backupNow = async () => {
    if (busy) return;
    setMsg(null);
    if (!data.records.length) return setMsg('Det finns inga skivor att säkerhetskopiera.');
    setBusy('backup');
    try {
      await uploadBackup(data);
      setMsg('Säkerhetskopian är gjord.');
    } catch (e) {
      err(e);
    } finally {
      setBusy(null);
    }
  };

  const restore = async () => {
    if (busy) return;
    setMsg(null);
    setBusy('restore');
    try {
      const cloud = await fetchBackup();
      if (!cloud) return setMsg('Det finns ingen säkerhetskopia än.');
      setConfirm({
        text: `Ersätta samlingen i telefonen med säkerhetskopian från ${when(cloud.updatedAt)} (${cloud.records} skivor)? Det som finns i telefonen nu försvinner.`,
        yes: 'Ersätt',
        run: () => {
          dispatch({ type: 'restore', data: mergeRestored(cloud.data, data) });
          setMsg(`Samlingen är återställd, ${cloud.records} skivor.`);
        },
      });
    } catch (e) {
      err(e);
    } finally {
      setBusy(null);
    }
  };

  if (PREVIEW) return null;

  return (
    <section className="card">
      <h2>
        Automatisk säkerhetskopia{' '}
        <Info text="När du är inloggad sparas en kopia av samlingen automatiskt en gång per dygn, när du öppnar appen. Den nya kopian ersätter den förra. Discogs-nyckeln sparas aldrig i kopian." />
      </h2>
      {!s && mode === 'create' ? (
        <>
          <p className="muted small">Har du fått en vänkod? Skriv in den här och välj ett lösenord. Inget mejl behövs.</p>
          <label className="erow">
            <span className="flabel">Vänkod</span>
            <input autoCapitalize="off" autoCorrect="off" spellCheck={false} value={code} onChange={(e) => setCode(e.target.value.replace(/\s+/g, ''))} />
          </label>
          <label className="erow">
            <span className="flabel">Ditt namn</span>
            <input autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="erow">
            <span className="flabel">E-post</span>
            <input type="email" autoComplete="username" autoCapitalize="off" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="erow">
            <span className="flabel">Välj lösenord</span>
            <input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
          </label>
          <label className="erow">
            <span className="flabel">Samma lösenord igen</span>
            <input type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && create()} />
          </label>
          <button type="button" className="btn btn-green wide" onClick={create}>
            {busy === 'create' ? 'Skapar konto …' : 'Skapa konto'}
          </button>
          <button type="button" className="textlink forgot" onClick={() => { setMode('login'); setMsg(null); }}>
            Har du redan ett konto? Logga in
          </button>
        </>
      ) : !s ? (
        <>
          <p className="muted small">Logga in en gång med din e-post och ditt lösenord. Sedan sker kopian av sig själv.</p>
          <label className="erow">
            <span className="flabel">E-post</span>
            <input type="email" autoComplete="username" autoCapitalize="off" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="erow">
            <span className="flabel">Lösenord</span>
            <input type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && login()} />
          </label>
          <button type="button" className="btn btn-green wide" onClick={login}>
            {busy === 'login' ? 'Loggar in …' : 'Logga in'}
          </button>
          <button type="button" className="textlink forgot" onClick={forgot}>
            {busy === 'reset' ? 'Skickar mejl …' : 'Glömt lösenordet?'}
          </button>
          <button type="button" className="textlink forgot" onClick={() => { setMode('create'); setMsg(null); }}>
            Fått en vänkod? Skapa konto med vänkod
          </button>
        </>
      ) : (
        <>
          <p className={s.lastAt ? 'muted small' : 'status-box'}>
            {s.lastAt ? `Senaste säkerhetskopia: ${when(s.lastAt)}, ${s.lastRecords ?? 0} skivor.` : 'Ingen säkerhetskopia gjord än.'}
          </p>
          {s.held && (
            <p className="status-box">
              Säkerhetskopian har {s.held.cloud} skivor men telefonen bara {s.held.local}. Den skrivs därför inte över automatiskt. Vill du ha tillbaka skivorna, tryck Återställ. Är det rätt att skivorna är borta, tryck Säkerhetskopiera nu.
            </p>
          )}
          <button type="button" className="btn btn-green wide" onClick={backupNow}>
            {busy === 'backup' ? 'Sparar …' : 'Säkerhetskopiera nu'}
          </button>
          <button type="button" className="btn btn-dark wide" onClick={restore}>
            {busy === 'restore' ? 'Hämtar …' : 'Återställ från säkerhetskopian'}
          </button>
          <p className="muted small cloud-who">
            Inloggad som {s.email}.{' '}
            <button
              type="button"
              className="textlink inline"
              onClick={() =>
                setConfirm({
                  text: 'Logga ut från säkerhetskopian? Då görs ingen automatisk kopia förrän du loggar in igen. Kopian som redan är sparad finns kvar.',
                  yes: 'Logga ut',
                  run: () => {
                    signOut();
                    setMsg(null);
                  },
                })
              }
            >
              Logga ut
            </button>
          </p>
          <InviteBox />
        </>
      )}
      {msg && <p className="status-box">{msg}</p>}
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
    </section>
  );
}

/** Bara för den som äger appen: skapa en vänkod och skicka den till en vän. */
function InviteBox() {
  const s = useSession();
  const [left, setLeft] = useState<number | null>(null);
  const [inv, setInv] = useState<{ code: string; validUntil: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (!s) return;
    inviteSlotsLeft().then(setLeft, () => setLeft(null));
  }, [s?.userId]);
  if (left === null && !inv) return null;
  const make = async () => {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await createInvite();
      setInv(r);
      setLeft((l) => (l === null ? l : Math.max(0, l - 1)));
    } catch (e) {
      setMsg(e instanceof CloudError ? e.message : 'Något gick fel. Försök igen.');
    } finally {
      setBusy(false);
    }
  };
  const share = async () => {
    if (!inv) return;
    const text = inviteText(inv.code);
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        setMsg('Texten med koden är kopierad. Klistra in den i ett sms eller mejl.');
      }
    } catch {
      // Stängde delningsmenyn, inget att göra.
    }
  };
  return (
    <div className="invite-box">
      <h3>Bjud in en vän</h3>
      {inv ? (
        <>
          <p className="muted small">Skicka koden till din vän. Den gäller i 7 dagar och kan bara användas en gång.</p>
          <p className="invite-code">{inv.code}</p>
          <button type="button" className="btn btn-green wide" onClick={share}>
            Dela koden
          </button>
        </>
      ) : (
        <>
          <p className="muted small">
            En vän kan få en egen säkerhetskopia. Skapa en vänkod och skicka den. Vännen skriver koden i appen under Skapa konto med vänkod. {left !== null && `Du kan bjuda in ${left} till.`}
          </p>
          <button type="button" className="btn btn-dark wide" onClick={make} disabled={busy || left === 0}>
            {busy ? 'Skapar …' : 'Skapa vänkod'}
          </button>
        </>
      )}
      {msg && <p className="status-box">{msg}</p>}
    </div>
  );
}

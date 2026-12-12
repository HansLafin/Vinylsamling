'use client';
import { useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { loadAll, sb, friendlyError } from '@/lib/db';
import { acceptInvite, sendLoginLink, signOut, isStandalone, copyLoginForHomeScreen, pasteLoginFromClipboard, loginFromTransferText } from '@/lib/auth';
import { DbStoreProvider } from '@/lib/store';
import type { AppData } from '@/lib/types';
import { TurntableBg } from './Turntable';
import { Icon, Info } from './ui';

function inviteCodeFromUrl(): string | null {
  try {
    return new URLSearchParams(location.search).get('inbjudan');
  } catch {
    return null;
  }
}

function clearInviteFromUrl() {
  const u = new URL(location.href);
  if (u.searchParams.has('inbjudan')) {
    u.searchParams.delete('inbjudan');
    history.replaceState(null, '', u.pathname + u.search + u.hash);
  }
}

function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="app auth">
      <TurntableBg />
      <main className="auth-main">
        <h1 className="auth-logo">
          <span className="logo" aria-hidden>{Icon.records}</span> Vinylsamling
        </h1>
        {children}
      </main>
    </div>
  );
}

function LinkSent({ email, onBack }: { email: string; onBack: () => void }) {
  return (
    <div className="card auth-card">
      <h2>Kolla din e-post</h2>
      <p>
        Vi har skickat en inloggningslänk till <b>{email}</b>. Öppna mejlet på den här telefonen och tryck på länken.
      </p>
      <button type="button" className="btn btn-dark wide" onClick={onBack}>
        Fel adress? Börja om
      </button>
    </div>
  );
}

/** I Safari: kopiera inloggningen så att hemskärmsappen kan använda den. Visas inte i hemskärmsappen. */
export function CopyLoginButton() {
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => setShow(!isStandalone()), []);
  if (!show) return null;
  return (
    <div className="erow">
      <button
        type="button"
        className="btn btn-green wide"
        onClick={async () => {
          const error = await copyLoginForHomeScreen();
          setMsg(error ?? 'Kopierat! Öppna appen från hemskärmen och tryck på Klistra in inloggning.');
        }}
      >
        Flytta inloggning till hemskärmsappen
      </button>
      <Info text="Appen på hemskärmen delar inte inloggning med Safari. Tryck här, öppna sedan appen från hemskärmen och tryck Klistra in inloggning." />
      {msg && <p className="status-box">{msg}</p>}
    </div>
  );
}

function PasteLogin() {
  const [pasted, setPasted] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => setShow(isStandalone()), []);
  if (!show) return null;
  return (
    <div className="card auth-card">
      <h2>Redan inloggad i Safari?</h2>
      <p className="muted">Öppna appen i Safari, tryck på din bild (Jag) högst upp, scrolla ner och tryck Flytta inloggning till hemskärmsappen. Kom sedan tillbaka hit.</p>
      <label className="erow">
        <span className="flabel">Håll fingret här och välj Klistra in</span>
        <textarea
          rows={2}
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          value={pasted}
          disabled={busy}
          onChange={async (e) => {
            const v = e.target.value;
            setPasted(v);
            if (v.trim().length > 20) {
              setBusy(true);
              setErr(null);
              const error = await loginFromTransferText(v);
              setBusy(false);
              if (error) {
                setErr(error);
                setPasted('');
              }
            }
          }}
        />
      </label>
      {err && <p className="status-box">{err}</p>}
      <button
        type="button"
        className="btn btn-dark wide"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setErr(null);
          const error = await pasteLoginFromClipboard();
          setBusy(false);
          if (error) setErr(error);
        }}
      >
        Klistra in inloggning
      </button>
    </div>
  );
}

function Login() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (sent) return <LinkSent email={email} onBack={() => setSent(false)} />;
  return (
    <form
      className="card auth-card"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr(null);
        const error = await sendLoginLink(email);
        setBusy(false);
        if (error) setErr(error);
        else setSent(true);
      }}
    >
      <h2>
        Logga in <Info text="Inga lösenord. Du får en länk till din e-post som loggar in dig. Du förblir inloggad på telefonen." />
      </h2>
      <label className="erow">
        <span className="flabel">E-post</span>
        <input type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      {err && <p className="status-box">{err}</p>}
      <button type="submit" className="btn btn-green wide" disabled={busy || !email}>
        Skicka inloggningslänk
      </button>
    </form>
  );
}

function AcceptInvite({ code }: { code: string }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (sent) return <LinkSent email={email} onBack={() => setSent(false)} />;
  return (
    <form
      className="card auth-card"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr(null);
        const error = await acceptInvite(code, name, email);
        setBusy(false);
        if (error) setErr(error);
        else setSent(true);
      }}
    >
      <h2>Välkommen!</h2>
      <p className="muted">Du har fått en inbjudan till Vinylsamling. Välj ditt namn och skriv din e-post.</p>
      <label className="erow">
        <span className="flabel">Ditt namn</span>
        <input autoComplete="given-name" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="erow">
        <span className="flabel">
          E-post <Info text="Du loggar in med en länk som skickas hit. Inga lösenord." />
        </span>
        <input type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      {err && <p className="status-box">{err}</p>}
      <button type="submit" className="btn btn-green wide" disabled={busy || !name.trim() || !email}>
        Skapa mitt konto
      </button>
    </form>
  );
}

/** Visar inloggning, eller appen när man är inloggad. Ingen ser någon samling utloggad. */
export function AuthGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [data, setData] = useState<AppData | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [invite] = useState(inviteCodeFromUrl);

  useEffect(() => {
    const auth = sb().auth;
    auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id;
  useEffect(() => {
    if (!userId) return;
    clearInviteFromUrl();
    setErr(null);
    loadAll(userId)
      .then((d) => {
        if (!d.profiles.some((p) => p.id === userId)) setErr('Ditt konto är inte aktivt i appen längre.');
        else setData(d);
      })
      .catch((e) => setErr(friendlyError(e)));
  }, [userId]);

  if (session === undefined) return <Frame><p className="muted center">Laddar …</p></Frame>;
  if (!session) return <Frame>{invite ? <AcceptInvite code={invite} /> : <><PasteLogin /><Login /></>}</Frame>;
  if (err)
    return (
      <Frame>
        <div className="card auth-card">
          <p>{err}</p>
          <button type="button" className="btn btn-dark wide" onClick={() => signOut()}>
            Logga ut
          </button>
        </div>
      </Frame>
    );
  if (!data || !userId) return <Frame><p className="muted center">Hämtar din samling …</p></Frame>;
  return (
    <DbStoreProvider userId={userId} initial={data}>
      {children}
    </DbStoreProvider>
  );
}

'use client';
import { useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { loadAll, sb, friendlyError } from '@/lib/db';
import { acceptInvite, sendLoginLink, signInWithPassword, signOut } from '@/lib/auth';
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
          <span className="logo" aria-hidden>{Icon.records}</span> MyVinylWorld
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

function PasswordLogin({ onUseLink }: { onUseLink: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <form
      className="card auth-card"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr(null);
        const error = await signInWithPassword(email, password);
        setBusy(false);
        if (error) setErr(error);
      }}
    >
      <h2>Logga in</h2>
      <label className="erow">
        <span className="flabel">E-post</span>
        <input type="email" autoComplete="email" inputMode="email" autoCapitalize="off" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="erow">
        <span className="flabel">Lösenord</span>
        <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      {err && <p className="status-box">{err}</p>}
      <button type="submit" className="btn btn-green wide" disabled={busy || !email || !password}>
        {busy ? 'Loggar in …' : 'Logga in'}
      </button>
      <p className="center">
        <button type="button" className="textlink" onClick={onUseLink}>
          Logga in med e-postlänk i stället
        </button>
      </p>
    </form>
  );
}

function LinkLogin({ onBack }: { onBack: () => void }) {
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
        Logga in med e-postlänk <Info text="Du får en länk till din e-post som loggar in dig." />
      </h2>
      <label className="erow">
        <span className="flabel">E-post</span>
        <input type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      {err && <p className="status-box">{err}</p>}
      <button type="submit" className="btn btn-green wide" disabled={busy || !email}>
        Skicka inloggningslänk
      </button>
      <p className="center">
        <button type="button" className="textlink" onClick={onBack}>
          Tillbaka till lösenord
        </button>
      </p>
    </form>
  );
}

function Login() {
  const [useLink, setUseLink] = useState(false);
  return useLink ? <LinkLogin onBack={() => setUseLink(false)} /> : <PasswordLogin onUseLink={() => setUseLink(true)} />;
}

function AcceptInvite({ code }: { code: string }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <form
      className="card auth-card"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr(null);
        const error = await acceptInvite(code, name, email, password);
        setBusy(false);
        if (error) setErr(error);
      }}
    >
      <h2>Välkommen!</h2>
      <p className="muted">Du har fått en inbjudan till MyVinylWorld. Välj ditt namn, din e-post och ett lösenord.</p>
      <label className="erow">
        <span className="flabel">Ditt namn</span>
        <input autoComplete="given-name" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="erow">
        <span className="flabel">E-post</span>
        <input type="email" autoComplete="email" inputMode="email" autoCapitalize="off" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="erow">
        <span className="flabel">
          Lösenord <Info text="Minst 8 tecken. iPhone kan föreslå och spara ett starkt lösenord åt dig." />
        </span>
        <input type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      {err && <p className="status-box">{err}</p>}
      <button type="submit" className="btn btn-green wide" disabled={busy || !name.trim() || !email || password.length < 8}>
        {busy ? 'Skapar konto …' : 'Skapa mitt konto'}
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
  if (!session) return <Frame>{invite ? <AcceptInvite code={invite} /> : <Login />}</Frame>;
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

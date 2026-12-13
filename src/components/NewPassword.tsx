'use client';
import { useEffect, useState } from 'react';
import { CloudError, readRecoveryHash, setNewPassword, type RecoveryLink } from '@/lib/cloud';

/** Öppnas när du trycker på länken i mejlet Glömt lösenordet. */
export function NewPassword() {
  const [link, setLink] = useState<RecoveryLink | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const read = () => {
      const r = readRecoveryHash(location.hash);
      if (!r) return;
      // Ta bort nyckeln ur adressen direkt, så att den inte sparas eller delas.
      history.replaceState(null, '', location.pathname + location.search);
      setDone(false);
      if ('error' in r) {
        setLink(null);
        setError(r.error);
      } else {
        setError(null);
        setLink(r);
      }
    };
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);

  if (!link && !error) return null;
  const close = () => {
    setLink(null);
    setError(null);
  };

  const save = async () => {
    if (busy || !link) return;
    setError(null);
    if (pw.length < 8) return setError('Välj ett lösenord med minst 8 tecken.');
    if (pw !== pw2) return setError('Lösenorden är inte likadana. Skriv samma i båda rutorna.');
    setBusy(true);
    try {
      await setNewPassword(link, pw);
      setDone(true);
    } catch (e) {
      setError(e instanceof CloudError ? e.message : 'Något gick fel. Försök igen.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="newpw-back" role="dialog" aria-modal="true" aria-label="Nytt lösenord">
      <section className="card newpw">
        <h2>Nytt lösenord</h2>
        {done ? (
          <>
            <p className="ok-text">Klart! Ditt nya lösenord är sparat.</p>
            <p className="muted small">
              Öppna MyVinylWorld från hemskärmen, gå till Min profil och logga in under Automatisk säkerhetskopia med din e-post och det nya lösenordet.
            </p>
            <button type="button" className="btn btn-green wide" onClick={close}>
              Klar
            </button>
          </>
        ) : link ? (
          <>
            <p className="muted small">Välj ett nytt lösenord, minst 8 tecken. Skriv samma i båda rutorna. Spara det gärna i telefonen när den frågar.</p>
            <label className="erow">
              <span className="flabel">Nytt lösenord</span>
              <input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
            </label>
            <label className="erow">
              <span className="flabel">Samma lösenord igen</span>
              <input type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
            </label>
            {error && <p className="status-box">{error}</p>}
            <button type="button" className="btn btn-green wide" onClick={save}>
              {busy ? 'Sparar …' : 'Spara nytt lösenord'}
            </button>
          </>
        ) : (
          <>
            <p className="status-box">{error}</p>
            <button type="button" className="btn btn-green wide" onClick={close}>
              Stäng
            </button>
          </>
        )}
      </section>
    </div>
  );
}

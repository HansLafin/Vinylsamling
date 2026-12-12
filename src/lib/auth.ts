'use client';
import { sb } from './db';

const redirect = () => `${location.origin}${location.pathname}`;

function friendly(message: string): string {
  if (/Database error saving new user|inbjudan|invite/i.test(message)) return 'Inbjudan är ogiltig, redan använd eller har gått ut. Be om en ny länk.';
  if (/Signups not allowed|not found|Otp/i.test(message)) return 'Den här e-postadressen har inget konto. Du behöver en inbjudningslänk.';
  if (/rate limit|too many/i.test(message)) return 'För många försök just nu. Vänta en stund och försök igen.';
  if (/invalid.*email|email.*invalid/i.test(message)) return 'E-postadressen ser inte rätt ut.';
  return message;
}

/** Inloggning för den som redan har konto: e-postlänk, inget lösenord. */
export async function sendLoginLink(email: string): Promise<string | null> {
  const { error } = await sb().auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: false, emailRedirectTo: redirect() } });
  return error ? friendly(error.message) : null;
}

/** Ny användare via inbjudan. Databasen kontrollerar koden och skapar profilen. */
export async function acceptInvite(code: string, name: string, email: string): Promise<string | null> {
  const { error } = await sb().auth.signInWithOtp({
    email: email.trim(),
    options: { shouldCreateUser: true, emailRedirectTo: redirect(), data: { invite_code: code, name: name.trim() } },
  });
  return error ? friendly(error.message) : null;
}

export async function signOut() {
  await sb().auth.signOut();
  location.reload();
}

/** Körs appen som hemskärmsapp (iPhone) och inte i Safari? */
export function isStandalone(): boolean {
  try {
    return window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  } catch {
    return false;
  }
}

const TRANSFER_PREFIX = 'vinylsamling-inloggning:';

/**
 * Hemskärmsappen på iPhone delar inte inloggning med Safari, men de delar urklipp.
 * I Safari: kopiera inloggningen. Måste anropas direkt i ett knapptryck.
 */
export async function copyLoginForHomeScreen(): Promise<string | null> {
  const { data } = await sb().auth.getSession();
  const token = data.session?.refresh_token;
  if (!token) return 'Du är inte inloggad här.';
  try {
    await navigator.clipboard.writeText(TRANSFER_PREFIX + token);
    return null;
  } catch {
    return 'Kunde inte kopiera. Försök igen.';
  }
}

/** Logga in med texten som kopierades i Safari. */
export async function loginFromTransferText(raw: string): Promise<string | null> {
  const text = raw.trim();
  if (!text.startsWith(TRANSFER_PREFIX)) return 'Hittade ingen inloggning i texten. Kopiera den först i Safari.';
  const { error } = await sb().auth.refreshSession({ refresh_token: text.slice(TRANSFER_PREFIX.length) });
  try {
    await navigator.clipboard.writeText('');
  } catch {
    /* urklipp kunde inte tömmas, inte kritiskt */
  }
  return error ? 'Inloggningen gick inte att använda. Kopiera en ny i Safari och försök igen.' : null;
}

/** I hemskärmsappen: läs inloggningen från urklipp och logga in. Måste anropas direkt i ett knapptryck. */
export async function pasteLoginFromClipboard(): Promise<string | null> {
  let text = '';
  try {
    text = await navigator.clipboard.readText();
  } catch {
    return 'Kunde inte läsa urklipp. Håll fingret i rutan ovanför och välj Klistra in.';
  }
  return loginFromTransferText(text);
}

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


/** Inloggning med e-post och lösenord. */
export async function signInWithPassword(email: string, password: string): Promise<string | null> {
  const { error } = await sb().auth.signInWithPassword({ email: email.trim(), password });
  if (!error) return null;
  if (/invalid login|invalid credentials|invalid grant/i.test(error.message)) return 'Fel e-post eller lösenord.';
  if (/not confirmed/i.test(error.message)) return 'Kontot är inte bekräftat än.';
  return friendly(error.message);
}

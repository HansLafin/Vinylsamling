'use client';
import { sb } from './db';

// Exportera min data och radera mitt konto (bygg-prompt avsnitt 8).

/** CSV med semikolon (öppnas rätt i svenska Excel och Numbers), BOM för å, ä, ö. */
export function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return '﻿';
  const cols = Array.from(rows.reduce((s, r) => { Object.keys(r).forEach((k) => s.add(k)); return s; }, new Set<string>()));
  const cell = (v: unknown) => {
    const t = v === null || v === undefined ? '' : String(v);
    return /[;"\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  return '﻿' + [cols.join(';'), ...rows.map((r) => cols.map((c) => cell(r[c])).join(';'))].join('\r\n');
}

async function deliver(name: string, type: string, text: string) {
  const file = new File([text], name, { type });
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  // På iPhone öppnar delningsarket, där man kan spara i Filer eller skicka filen.
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: name });
      return;
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export async function exportMyData(kind: 'json' | 'csv'): Promise<string | null> {
  const { data, error } = await sb().rpc('export_my_data');
  if (error || !data) return 'Exporten fungerade inte just nu. Försök igen senare.';
  const day = new Date().toISOString().slice(0, 10);
  if (kind === 'json') await deliver(`myvinylworld-${day}.json`, 'application/json', JSON.stringify(data, null, 2));
  else await deliver(`myvinylworld-skivor-${day}.csv`, 'text/csv', toCsv((data as { skivor?: Record<string, unknown>[] }).skivor ?? []));
  return null;
}

export async function deleteMyAccount(): Promise<string | null> {
  const { error } = await sb().functions.invoke('delete-account', { body: { confirm: 'RADERA' } });
  if (error) {
    try {
      const d = await (error as { context?: Response }).context?.json();
      if (d?.error) return String(d.error);
    } catch {}
    return 'Kontot kunde inte raderas just nu. Försök igen senare.';
  }
  await sb().auth.signOut();
  location.replace(location.pathname);
  return null;
}

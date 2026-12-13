'use client';
import type { AppData } from './types';
import { parseData } from './store';

// Säkerhetskopia: hela samlingen som en fil. Sparas i Filer på iPhone (eller iCloud
// Drive), och kan läsas in igen på en ny telefon.

export function backupText(data: AppData): string {
  return JSON.stringify({ app: 'MyVinylWorld', format: 2, exported: new Date().toISOString(), data }, null, 1);
}

/** Läser en säkerhetskopia. Ger null om filen inte är en säkerhetskopia från appen. */
export function readBackup(text: string): AppData | null {
  try {
    const j = JSON.parse(text);
    if (j && j.app === 'MyVinylWorld' && j.data) return parseData(j.data);
    return null;
  } catch {
    return null;
  }
}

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

export async function deliverFile(name: string, type: string, text: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([text], name, { type });
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  // På iPhone öppnas delningsarket: välj "Spara i Filer".
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: name });
      return 'shared';
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return 'cancelled';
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
  return 'downloaded';
}

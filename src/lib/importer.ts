import type { Condition, Release, RecordView } from './types';
import { matchReleases, normalize } from './match';

// Import från den gamla appen (eller Discogs-export, Excel som CSV …).
// Tål svenska och engelska kolumnnamn. Antar ingenting: okända kolumner ignoreras.

export interface ImportRow {
  release: Omit<Release, 'id'>;
  status: 'owned' | 'wanted';
  condition: Condition;
  conditionNote: string;
  /** Varför raden inte importeras, om den inte gör det. */
  skip?: 'duplicate' | 'duplicate_in_file' | 'missing_artist_title';
}

const KEYS: Record<string, keyof Omit<Release, 'id'> | 'status' | 'condition' | 'conditionNote'> = {
  artist: 'artist', artister: 'artist', band: 'artist',
  titel: 'title', title: 'title', album: 'title', albumtitel: 'title',
  katalognummer: 'catalogNo', katalognr: 'catalogNo', katalog: 'catalogNo', catalog: 'catalogNo', catalogno: 'catalogNo', catalognumber: 'catalogNo', catno: 'catalogNo',
  matrisa: 'matrixA', matrisnummersidaa: 'matrixA', matrisnummera: 'matrixA', matrixa: 'matrixA', runouta: 'matrixA',
  matrisb: 'matrixB', matrisnummersidab: 'matrixB', matrisnummerb: 'matrixB', matrixb: 'matrixB', runoutb: 'matrixB',
  pressningsland: 'country', utgivningsland: 'country', land: 'country', country: 'country',
  pressningsar: 'year', ar: 'year', year: 'year', released: 'year', utgivningsar: 'year',
  skivbolag: 'label', bolag: 'label', label: 'label',
  etikettdesign: 'labelDesign', etikett: 'labelDesign', labeldesign: 'labelDesign',
  streckkod: 'barcode', barcode: 'barcode', ean: 'barcode', upc: 'barcode',
  omslag: 'coverUrl', cover: 'coverUrl', coverurl: 'coverUrl', omslagsbild: 'coverUrl',
  status: 'status', lista: 'status', typ: 'status',
  skick: 'condition', condition: 'condition', mediacondition: 'condition', grade: 'condition',
  skickkommentar: 'conditionNote', kommentar: 'conditionNote', conditionnote: 'conditionNote', anteckning: 'conditionNote', notes: 'conditionNote',
};

const keyOf = (k: string) => KEYS[k.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '')];

function toStatus(v: unknown): 'owned' | 'wanted' {
  const t = String(v ?? '').toLowerCase();
  return /onsk|önsk|want|wish/.test(t) ? 'wanted' : 'owned';
}

export function toCondition(v: unknown): Condition {
  const t = String(v ?? '').toLowerCase().trim();
  if (!t) return 'inte_bedomt';
  if (/mycket|nm|near mint|^m$|mint|vg\+|ex/.test(t)) return 'mycket_bra';
  if (/dålig|dalig|poor|^p$|^f$|fair|^g$|good\b(?!\+)/.test(t)) return 'daligt';
  if (/bra|vg|good\+|g\+/.test(t)) return 'bra';
  if (/inte|ej|ok[aä]nd|unknown/.test(t)) return 'inte_bedomt';
  return 'inte_bedomt';
}

/** Enkel CSV-läsare: komma, semikolon eller tabb; citattecken stöds. */
export function parseCsv(text: string): Record<string, string>[] {
  const first = text.split(/\r?\n/, 1)[0] ?? '';
  const sep = [';', '\t', ','].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows.filter((r) => r.some((x) => x.trim()));
  if (!head) return [];
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
}

function parseJson(text: string): Record<string, unknown>[] {
  const d = JSON.parse(text);
  if (Array.isArray(d)) return d;
  // Ett objekt med en eller flera listor, t.ex. { samling: [...], onskelista: [...] }.
  const out: Record<string, unknown>[] = [];
  for (const [k, v] of Object.entries(d ?? {})) {
    if (Array.isArray(v)) out.push(...v.map((x) => (/onsk|önsk|want|wish/i.test(k) ? { status: 'wanted', ...(x as object) } : (x as Record<string, unknown>))));
  }
  return out;
}

function rowToImport(o: Record<string, unknown>): ImportRow {
  const r: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) {
    const key = keyOf(k);
    if (key && v !== '' && v != null && r[key] === undefined) r[key] = v;
  }
  const s = (k: string) => (r[k] == null ? null : String(r[k]).trim() || null);
  const year = s('year') ? Number(String(r.year).match(/\d{4}/)?.[0]) || null : null;
  let country = s('country');
  if (country && /^(eec|eu|europe)$/i.test(country)) country = 'Europa';
  const release: Omit<Release, 'id'> = {
    artist: s('artist') ?? '',
    title: s('title') ?? '',
    catalogNo: s('catalogNo'),
    matrixA: s('matrixA'),
    matrixB: s('matrixB'),
    country,
    year,
    label: s('label'),
    labelDesign: s('labelDesign'),
    barcode: s('barcode'),
    coverUrl: s('coverUrl'),
  };
  return {
    release,
    status: toStatus(r.status),
    condition: toCondition(r.condition),
    conditionNote: s('conditionNote') ?? '',
    skip: release.artist && release.title ? undefined : 'missing_artist_title',
  };
}

export function parseImport(text: string): ImportRow[] {
  const t = text.trim();
  if (!t) return [];
  const objs = t.startsWith('[') || t.startsWith('{') ? parseJson(t) : parseCsv(t);
  return objs.map((o) => rowToImport(o as Record<string, unknown>));
}

const asRelease = (r: Omit<Release, 'id'>): Release => ({ id: '', ...r });

/** Markera dubbletter mot det man redan har och inom filen. Gissar aldrig: bara samma pressning räknas som dubblett. */
export function markDuplicates(rows: ImportRow[], mine: RecordView[]): ImportRow[] {
  const seen: Release[] = [];
  return rows.map((row) => {
    if (row.skip) return row;
    const rel = asRelease(row.release);
    const sameKey = (a: Release, b: Release) =>
      matchReleases(a, b) === 'same_pressing' ||
      // Utan pressningsuppgifter alls: samma artist + titel räknas som samma skiva.
      (!a.catalogNo && !a.country && !a.year && !b.catalogNo && !b.country && !b.year &&
        normalize(a.artist) === normalize(b.artist) && normalize(a.title) === normalize(b.title));
    if (mine.some((m) => sameKey(rel, m.release))) return { ...row, skip: 'duplicate' };
    if (seen.some((s) => sameKey(rel, s))) return { ...row, skip: 'duplicate_in_file' };
    seen.push(rel);
    return row;
  });
}

// Vilken utgåva är det? Jämför text från etiketten och matrisnumret med utgåvornas uppgifter.
import type { BarcodeHit } from './mbBarcode';

/** "825 776-1" och "825776 1" blir "8257761". O läses ofta som 0. */
export const code = (s: string) => s.toUpperCase().replace(/O/g, '0').replace(/[^A-Z0-9]/g, '');

const COUNTRY_WORDS: [RegExp, string[]][] = [
  [/germany|deutschland|west germany/i, ['tyskland', 'germany']],
  [/sweden|sverige/i, ['sverige', 'sweden']],
  [/holland|netherlands/i, ['nederländerna', 'holland', 'netherlands']],
  [/\buk\b|england|united kingdom|great britain/i, ['storbritannien', 'uk']],
  [/\busa\b|u\.s\.a|united states/i, ['usa', 'us']],
  [/\beec\b|europe/i, ['europa', 'europe']],
  [/france/i, ['frankrike', 'france']],
  [/spain|españa/i, ['spanien', 'spain']],
  [/italy|italia/i, ['italien', 'italy']],
  [/canada/i, ['kanada', 'canada']],
  [/japan/i, ['japan']],
  [/greece/i, ['greece', 'grekland']],
];

/** Som code(), men I och L läses också som 1 (vanligt fel i inristad text). */
const loose = (s: string) => code(s).replace(/[IL]/g, '1');

/** Längsta gemensamma sammanhängande bit. */
export function commonRun(a: string, b: string): number {
  let best = 0;
  for (let i = 0; i < a.length; i++)
    for (let j = 0; j < b.length; j++) {
      let k = 0;
      while (i + k < a.length && j + k < b.length && a[i + k] === b[j + k]) k++;
      if (k > best) best = k;
    }
  return best;
}

export interface Candidate extends BarcodeHit {
  matrix?: string[]; // från Discogs utgåvesida, när den hämtats
}

/** Poäng för hur väl texten stämmer med en utgåva, och varför. */
export function scoreCandidate(c: Candidate, lines: string[]): { score: number; why: string[] } {
  const text = lines.join(' ');
  const flat = code(text);
  const why: string[] = [];
  let score = 0;
  const cat = c.catalogNo ? code(c.catalogNo) : '';
  if (cat.length >= 4 && flat.includes(cat)) {
    score += 5;
    why.push(`katalognummer ${c.catalogNo}`);
  }
  if (c.label && c.label.length >= 3 && text.toLowerCase().includes(c.label.toLowerCase())) {
    score += 1;
    why.push(c.label);
  }
  const country = (c.country ?? '').toLowerCase();
  for (const [re, names] of COUNTRY_WORDS)
    if (re.test(text) && names.some((n) => country.includes(n))) {
      score += 3;
      why.push(`land ${c.country}`);
      break;
    }
  // Matrisnummer läses sällan perfekt. Längsta gemensamma bit räknas, så att den utgåva
  // vars hela matrisnummer stämmer vinner över dem där bara början stämmer.
  const flat1 = loose(text);
  let bestM = 0;
  let bestV = '';
  for (const m of c.matrix ?? []) {
    const n = commonRun(loose(m), flat1);
    if (n > bestM) {
      bestM = n;
      bestV = m;
    }
  }
  if (bestM >= 5) {
    score += bestM;
    why.push(`matris ${bestV}`);
  }
  return { score, why };
}

/** Kandidater som ser ut som katalognummer i texten (minst en siffra, 4–16 tecken). */
export function catnoGuesses(lines: string[]): string[] {
  const out: string[] = [];
  for (const l of lines) {
    for (const m of l.matchAll(/[A-Z]{0,5}[ -]?\d[\d -]{1,12}\d(?:[ -]?[A-Z0-9]{1,2})?/gi)) {
      const t = m[0].trim();
      const digits = t.replace(/\D/g, '').length;
      if (digits >= 3 && t.length >= 4 && t.length <= 16 && !/^(19|20)\d\d$/.test(t) && !out.includes(t)) out.push(t);
    }
  }
  return out.slice(0, 4);
}

/** Ta bort dubbletter: samma land, bolag, katalognummer och år räknas som en. */
export function dedupe<T extends BarcodeHit>(list: T[]): T[] {
  const seen = new Set<string>();
  return list.filter((h) => {
    const k = [h.country, h.label, h.catalogNo && code(h.catalogNo), h.year, h.format].join('|').toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

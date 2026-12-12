import { normalize } from './match';

// Stavfelstolerant matchning: acdc = ac/dc, kizzworld hittar KISSWORLD,
// beatels hittar Beatles, "abey road" hittar Abbey Road, ordningen spelar ingen roll.

/** Förenkla ljud som ofta stavas olika. */
export function simplify(s: string): string {
  return s.replace(/ck/g, 'k').replace(/ph/g, 'f').replace(/z/g, 's').replace(/w/g, 'v').replace(/(.)\1+/g, '$1');
}

/** Damerau-Levenshtein (med byte av två intilliggande bokstäver). */
export function distance(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  return d[a.length][b.length];
}

const allowed = (n: number) => (n >= 8 ? 2 : n >= 4 ? 1 : 0);

function words(text: string): string[] {
  const parts = text.split(/[\s:–—\-,.!?()[\]]+/).map(normalize).filter(Boolean);
  const out = new Set(parts);
  for (let i = 0; i < parts.length - 1; i++) out.add(parts[i] + parts[i + 1]);
  out.add(normalize(text));
  return [...out];
}

function tokenMatches(token: string, ws: string[]): boolean {
  const st = simplify(token);
  return ws.some((w) => {
    if (w.startsWith(token) || (token.length >= 4 && w.includes(token))) return true;
    const sw = simplify(w);
    if (sw.startsWith(st) && st.length >= 3) return true;
    if (distance(st, sw) <= allowed(st.length)) return true;
    // Påbörjat ord: jämför med början av ordet.
    return st.length >= 4 && sw.length > st.length && distance(st, sw.slice(0, st.length)) <= allowed(st.length);
  });
}

export function fuzzyMatch(query: string, ...fields: string[]): boolean {
  const q = normalize(query);
  if (!q) return true;
  const text = fields.join(' ');
  if (normalize(text).includes(q)) return true;
  const tokens = query.split(/\s+/).map(normalize).filter(Boolean);
  if (!tokens.length) return true;
  const ws = words(text);
  return tokens.every((t) => tokenMatches(t, ws));
}

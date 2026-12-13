// Delningslänk utan server: listan (artist, titel, år) packas ihop i länkens #-del.
// Den som öppnar länken ser listan med omslag, som slås upp i den telefonen.
export interface SharedItem {
  a: string; // artist
  t: string; // titel
  y?: number | null;
}
export interface SharedList {
  who: string; // "Hans vinylsamling"
  kind: 'owned' | 'wanted';
  /** Hur listan är sorterad, till exempel "Sorterad efter mitt betyg, bäst först". */
  order?: string;
  items: SharedItem[];
}

const b64url = (bytes: Uint8Array) => {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64url = (s: string) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  // En trasig länk kan få vissa webbläsare att aldrig bli klara. Ge upp efter 4 sekunder.
  const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 4000));
  return new Uint8Array(await Promise.race([new Response(out).arrayBuffer(), timeout]));
}

/** "z" + komprimerat om telefonen kan, annars "j" + vanlig text. */
export async function encodeList(list: SharedList): Promise<string> {
  const raw = new TextEncoder().encode(JSON.stringify(list));
  if (typeof CompressionStream !== 'undefined') {
    try {
      return 'z' + b64url(await pipe(raw, new CompressionStream('deflate-raw')));
    } catch {}
  }
  return 'j' + b64url(raw);
}

export async function decodeList(code: string): Promise<SharedList | null> {
  try {
    const body = fromB64url(code.slice(1));
    const bytes = code[0] === 'z' ? await pipe(body, new DecompressionStream('deflate-raw')) : body;
    const d = JSON.parse(new TextDecoder().decode(bytes)) as SharedList;
    if (!d || !Array.isArray(d.items)) return null;
    return {
      who: String(d.who ?? '').slice(0, 80),
      kind: d.kind === 'wanted' ? 'wanted' : 'owned',
      order: typeof d.order === 'string' ? d.order.slice(0, 80) : undefined,
      items: d.items.slice(0, 20000).map((x) => ({ a: String(x.a ?? '').slice(0, 200), t: String(x.t ?? '').slice(0, 200), y: typeof x.y === 'number' ? x.y : null })),
    };
  } catch {
    return null;
  }
}

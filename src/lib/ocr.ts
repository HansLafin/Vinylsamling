'use client';
// Läser text i ett foto direkt i telefonen med Tesseract.js (öppen källkod, gratis).
// Inget skickas till någon tjänst. Filerna ligger på appens egen adress under /ocr.
import type { Worker } from 'tesseract.js';

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
let workerP: Promise<Worker> | null = null;

function worker(): Promise<Worker> {
  if (!workerP) {
    workerP = import('tesseract.js').then(({ createWorker }) =>
      createWorker('eng', 1, {
        workerPath: `${base}/ocr/worker.min.js`,
        corePath: `${base}/ocr/`,
        langPath: `${base}/ocr`,
        gzip: true,
        workerBlobURL: false,
      }),
    );
    workerP.catch(() => (workerP = null));
  }
  return workerP;
}

/** Förbered bilden: lagom stor, gråskala och mer kontrast. */
async function prepare(file: File, invert = false): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = bad;
      i.src = url;
    });
    const scale = Math.min(1, 1800 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * scale);
    c.height = Math.round(img.naturalHeight * scale);
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, c.width, c.height);
    // Vanligt läge: bilden som den är (Tesseract klarar färger bäst själv).
    if (!invert) return c;
    // Inverterat läge: gråskala, mer kontrast och vänt, för ljus text på mörk botten.
    const d = g.getImageData(0, 0, c.width, c.height);
    const px = d.data;
    let min = 255, max = 0;
    for (let i = 0; i < px.length; i += 4) {
      const y = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      px[i] = y;
      if (y < min) min = y;
      if (y > max) max = y;
    }
    const span = Math.max(1, max - min);
    for (let i = 0; i < px.length; i += 4) {
      let y = ((px[i] - min) / span) * 255;
      if (invert) y = 255 - y;
      px[i] = px[i + 1] = px[i + 2] = y;
    }
    g.putImageData(d, 0, 0);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Textrader i bilden. Mörk text på ljus botten och tvärtom (inristat matrisnummer). */
export async function readText(file: File, opts: { bothWays?: boolean } = {}): Promise<string[]> {
  const w = await worker();
  const lines: string[] = [];
  for (const invert of opts.bothWays ? [false, true] : [false]) {
    const { data } = await w.recognize(await prepare(file, invert));
    for (const l of data.text.split('\n')) {
      const t = l.replace(/[^\p{L}\p{N} .\-/:'&()]/gu, ' ').replace(/\s+/g, ' ').trim();
      if (t.length >= 3 && /[\p{L}\p{N}]{2}/u.test(t) && !lines.includes(t)) lines.push(t);
    }
  }
  return lines.slice(0, 40);
}

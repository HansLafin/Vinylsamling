'use client';
// Läser en streckkod ur ett foto, direkt i telefonen (ingen tjänst, ingen nyckel).
// iPhone-Safari saknar BarcodeDetector. Först ZBar (WebAssembly, klarar vanliga mobilfoton bra),
// sedan ZXing med flera storlekar, utsnitt och vridningar.

async function loadImage(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

const digits = (t: string) => t.replace(/\D/g, '');

function draw(img: HTMLImageElement, max: number, rot: 0 | 90, crop?: [number, number, number, number]): HTMLCanvasElement {
  const [sx, sy, sw, sh] = crop ?? [0, 0, img.naturalWidth, img.naturalHeight];
  const scale = Math.min(1, max / Math.max(sw, sh));
  const w = Math.round(sw * scale);
  const h = Math.round(sh * scale);
  const c = document.createElement('canvas');
  c.width = rot ? h : w;
  c.height = rot ? w : h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  if (rot) {
    ctx.translate(h, 0);
    ctx.rotate(Math.PI / 2);
  }
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
  return c;
}

async function withZbar(img: HTMLImageElement): Promise<string | null> {
  try {
    const { scanImageData } = await import('@undecaf/zbar-wasm');
    for (const max of [1800, 1200, 2600]) {
      const c = draw(img, max, 0);
      const syms = await scanImageData(c.getContext('2d')!.getImageData(0, 0, c.width, c.height));
      for (const s of syms) {
        const t = digits(s.decode());
        if (t.length >= 8 && /EAN|UPC|I25/.test(s.typeName)) return t;
      }
    }
  } catch {
    // ZBar kunde inte laddas; ZXing tar över
  }
  return null;
}

export async function readBarcode(file: File): Promise<string | null> {
  const img = await loadImage(file);
  const z = await withZbar(img);
  if (z) return z;
  const Z = await import('@zxing/library');
  const hints = new Map();
  hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.UPC_A, Z.BarcodeFormat.EAN_8, Z.BarcodeFormat.UPC_E, Z.BarcodeFormat.ITF]);
  hints.set(Z.DecodeHintType.TRY_HARDER, true);
  const reader = new Z.MultiFormatReader();
  reader.setHints(hints);
  // Hela bilden i några storlekar och båda ledderna, sedan utsnitt (koden är ofta liten i fotot).
  const W = img.naturalWidth;
  const H = img.naturalHeight;
  const crops: ([number, number, number, number] | undefined)[] = [undefined, [W * 0.2, H * 0.2, W * 0.6, H * 0.6]];
  for (const fy of [0, 0.25, 0.5]) for (const fx of [0, 0.25, 0.5]) crops.push([W * fx, H * fy, W * 0.5, H * 0.5]);
  for (const crop of crops) {
    for (const max of crop ? [1600] : [1600, 1000, 2400]) {
      for (const rot of [0, 90] as const) {
        const c = draw(img, max, rot, crop);
        for (const Bin of [Z.HybridBinarizer, Z.GlobalHistogramBinarizer]) {
          try {
            const res = reader.decode(new Z.BinaryBitmap(new Bin(new Z.HTMLCanvasElementLuminanceSource(c))));
            const text = digits(res.getText());
            if (text.length >= 8) return text;
          } catch {
            // ingen kod i den här varianten
          }
        }
      }
    }
  }
  return null;
}

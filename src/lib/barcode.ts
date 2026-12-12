'use client';
// Läser en streckkod ur ett foto, direkt i telefonen (ingen tjänst, ingen nyckel).
// iPhone-Safari saknar BarcodeDetector, därför ZXing.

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

export async function readBarcode(file: File): Promise<string | null> {
  const Z = await import('@zxing/library');
  const img = await loadImage(file);
  const hints = new Map();
  hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.UPC_A, Z.BarcodeFormat.EAN_8, Z.BarcodeFormat.UPC_E, Z.BarcodeFormat.ITF]);
  hints.set(Z.DecodeHintType.TRY_HARDER, true);
  const reader = new Z.MultiFormatReader();
  reader.setHints(hints);
  // Prova några storlekar och båda ledderna; streckkoder fotas ofta snett eller nära.
  for (const max of [1600, 1000, 2400]) {
    for (const rot of [0, 90]) {
      const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.round(img.naturalWidth * scale);
      const h = Math.round(img.naturalHeight * scale);
      const c = document.createElement('canvas');
      c.width = rot ? h : w;
      c.height = rot ? w : h;
      const ctx = c.getContext('2d', { willReadFrequently: true })!;
      if (rot) {
        ctx.translate(h, 0);
        ctx.rotate(Math.PI / 2);
      }
      ctx.drawImage(img, 0, 0, w, h);
      try {
        const bmp = new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(c)));
        const res = reader.decode(bmp);
        const text = res.getText().replace(/\D/g, '');
        if (text.length >= 8) return text;
      } catch {
        // ingen kod i den här varianten
      }
    }
  }
  return null;
}

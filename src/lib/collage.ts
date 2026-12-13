'use client';
// En snygg bild av listan (omslag i rutnät, rubrik), som skickas med i SMS:et.
import { getAlbumInfo } from './albumInfo';
import type { SharedList } from './shareList';

const W = 1080;
const H = 1350;

function loadImg(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const t = setTimeout(() => resolve(null), 6000);
    img.onload = () => {
      clearTimeout(t);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(t);
      resolve(null);
    };
    img.src = url;
  });
}

function hue(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h) % 360;
}

function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lineH: number, maxLines: number) {
  const words = text.split(' ');
  let line = '';
  let n = 0;
  for (let i = 0; i < words.length; i++) {
    const test = line ? line + ' ' + words[i] : words[i];
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(n === maxLines - 1 ? line + ' …' : line, x, y + n * lineH);
      if (++n >= maxLines) return;
      line = words[i];
    } else line = test;
  }
  if (line) ctx.fillText(line, x, y + n * lineH);
}

export async function makeCollage(list: SharedList): Promise<Blob | null> {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#0d1a12');
  bg.addColorStop(1, '#070807');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = '#1db954';
  ctx.font = '700 64px -apple-system, "Helvetica Neue", Arial, sans-serif';
  ctx.fillText(list.who, 60, 120);
  ctx.fillStyle = '#98a29b';
  ctx.font = '500 34px -apple-system, "Helvetica Neue", Arial, sans-serif';
  ctx.fillText(`${list.items.length} ${list.items.length === 1 ? 'skiva' : 'skivor'} · MyVinylWorld`, 60, 175);

  const cols = 3;
  const gap = 24;
  const size = (W - 120 - gap * (cols - 1)) / cols; // ca 304
  const rows = 3;
  const shown = list.items.slice(0, cols * rows);
  const extra = list.items.length - shown.length;
  const top = 230;
  const covers = await Promise.all(
    shown.map(async (it) => {
      try {
        const info = await Promise.race([getAlbumInfo(it.a, it.t), new Promise<null>((r) => setTimeout(() => r(null), 8000))]);
        return info?.coverUrl ? loadImg(info.coverUrl) : null;
      } catch {
        return null;
      }
    }),
  );
  shown.forEach((it, i) => {
    const x = 60 + (i % cols) * (size + gap);
    const y = top + Math.floor(i / cols) * (size + gap + 34);
    const img = covers[i];
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, size, size, 18);
    ctx.clip();
    if (img) ctx.drawImage(img, x, y, size, size);
    else {
      const h = hue(it.a + it.t);
      const g = ctx.createLinearGradient(x, y, x + size, y + size);
      g.addColorStop(0, `hsl(${h} 55% 38%)`);
      g.addColorStop(1, `hsl(${(h + 60) % 360} 60% 18%)`);
      ctx.fillStyle = g;
      ctx.fillRect(x, y, size, size);
      ctx.fillStyle = '#ffffffdd';
      ctx.font = '700 30px -apple-system, "Helvetica Neue", Arial, sans-serif';
      wrap(ctx, it.t, x + 18, y + 50, size - 36, 36, 4);
    }
    ctx.restore();
    ctx.fillStyle = '#f3f5f3';
    ctx.font = '600 24px -apple-system, "Helvetica Neue", Arial, sans-serif';
    const label = `${it.a} – ${it.t}`;
    let s = label;
    while (ctx.measureText(s).width > size && s.length > 4) s = s.slice(0, -2);
    ctx.fillText(s === label ? s : s + '…', x, y + size + 28);
  });
  if (extra > 0) {
    ctx.fillStyle = '#1db954';
    ctx.font = '700 40px -apple-system, "Helvetica Neue", Arial, sans-serif';
    ctx.fillText(`+ ${extra} till – tryck på länken`, 60, H - 60);
  }
  try {
    return await new Promise<Blob | null>((r) => c.toBlob((b) => r(b), 'image/jpeg', 0.88));
  } catch {
    return null; // en omslagsbild utan tillåtelse gör att bilden inte kan sparas
  }
}

'use client';
import { createContext, useContext, useEffect, useId, useState, type ReactNode } from 'react';
import type { Profile, Release } from '@/lib/types';
import { useAlbumInfo } from '@/lib/albumInfo';

/* ---------- i-ikoner: bara en öppen åt gången i hela appen ---------- */
const InfoCtx = createContext<{ open: string | null; setOpen: (id: string | null) => void }>({ open: null, setOpen: () => {} });

export function InfoProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<string | null>(null);
  return <InfoCtx.Provider value={{ open, setOpen }}>{children}</InfoCtx.Provider>;
}

/** Liten grön rund i-ikon. Texten visas under raden den sitter på. */
export function Info({ text, label = 'Mer information' }: { text: ReactNode; label?: string }) {
  const id = useId();
  const { open, setOpen } = useContext(InfoCtx);
  const isOpen = open === id;
  return (
    <>
      <button type="button" className="info" aria-label={label} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : id)}>
        i
      </button>
      {isOpen && (
        <span className="info-pop" role="note">
          <span>{text}</span>
          <button type="button" className="info-x" aria-label="Stäng" onClick={() => setOpen(null)}>
            ✕
          </button>
        </span>
      )}
    </>
  );
}

export function useCloseInfo() {
  const { setOpen } = useContext(InfoCtx);
  return () => setOpen(null);
}

/* ---------- Grön X Stäng ---------- */
export function CloseButton({ onClick, label = 'Stäng' }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" className="btn btn-green btn-close" onClick={onClick}>
      <span aria-hidden>✕</span> {label}
    </button>
  );
}

/* ---------- Omslag (platshållare tills riktiga omslag hämtas i steg 2) ---------- */
function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function Cover({ release, size }: { release: Pick<Release, 'artist' | 'title' | 'coverUrl'>; size?: number }) {
  // Ett eget foto (sparat i telefonen) är bara en reserv: finns det riktiga omslaget visas det i stället.
  const ownPhoto = release.coverUrl?.startsWith('data:') ? release.coverUrl : null;
  const found = useAlbumInfo(release.artist, release.title, { coverUrl: ownPhoto ? null : release.coverUrl });
  const coverUrl = ownPhoto ? found.coverUrl || ownPhoto : found.coverUrl;
  const [broken, setBroken] = useState(false);
  if (coverUrl && !broken) return <FadeImg key={coverUrl} src={coverUrl} alt={`${release.artist} – ${release.title}`} onError={() => setBroken(true)} size={size} />;
  return <GeneratedCover release={release} size={size} />;
}

/** Omslaget tonar in mjukt när bilden har laddats. Redan sparade bilder visas direkt. */
function FadeImg({ src, alt, onError, size }: { src: string; alt: string; onError: () => void; size?: number }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <img
      ref={(el) => {
        if (el && !loaded && el.complete && el.naturalWidth > 0) setLoaded(true);
      }}
      className={'cover fade' + (loaded ? ' loaded' : '')}
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      onLoad={() => setLoaded(true)}
      onError={onError}
      style={size ? { width: size } : undefined}
    />
  );
}

function GeneratedCover({ release, size }: { release: Pick<Release, 'artist' | 'title'>; size?: number }) {
  const h = hash(release.artist + release.title);
  const hue = h % 360;
  const hue2 = (hue + 40 + (h % 80)) % 360;
  const style = (h >> 3) % 3;
  return (
    <svg className="cover" viewBox="0 0 100 100" role="img" aria-label={`${release.artist} – ${release.title}`} style={size ? { width: size } : undefined}>
      <defs>
        <linearGradient id={`g${h}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={`hsl(${hue} 55% 38%)`} />
          <stop offset="1" stopColor={`hsl(${hue2} 60% 18%)`} />
        </linearGradient>
      </defs>
      <rect width="100" height="100" fill={`url(#g${h})`} />
      {style === 0 && <circle cx="70" cy="34" r="22" fill={`hsl(${hue2} 70% 60% / .35)`} />}
      {style === 1 && <rect x="12" y="12" width="76" height="40" fill={`hsl(${hue} 70% 70% / .18)`} />}
      {style === 2 && <path d="M0 70 L50 30 L100 70 L100 100 L0 100Z" fill={`hsl(${hue2} 70% 65% / .22)`} />}
    </svg>
  );
}

/* ---------- Profilbild ---------- */
export function Avatar({ profile, size = 44, ring = false, dot = false }: { profile: Profile; size?: number; ring?: boolean; dot?: boolean }) {
  return (
    <span className={'avatar' + (ring ? ' ring' : '')} style={{ width: size, height: size, background: profile.color?.toLowerCase() === '#1db954' ? 'var(--green)' : profile.color, fontSize: size * 0.42 }}>
      {profile.photo ? <img className="avatar-img" src={profile.photo} alt="" /> : profile.name.slice(0, 1).toUpperCase()}
      {dot && <span className="dot" aria-label="Nya skivor" />}
    </span>
  );
}

/* ---------- Ikoner för flikarna (gröna) ---------- */
export const Icon = {
  records: (
    <svg viewBox="0 0 24 24" aria-hidden><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="12" cy="12" r="2.5" fill="currentColor" /><path d="M12 5.5a6.5 6.5 0 0 1 6.5 6.5" fill="none" stroke="currentColor" strokeWidth="1.4" opacity=".6" /></svg>
  ),
  camera: (
    <svg viewBox="0 0 24 24" aria-hidden><path d="M4 8h3l1.6-2.4h6.8L17 8h3v11H4z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /><circle cx="12" cy="13.2" r="3.4" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
  ),
  search: (
    <svg viewBox="0 0 24 24" aria-hidden><circle cx="10.5" cy="10.5" r="6" fill="none" stroke="currentColor" strokeWidth="2" /><path d="m15 15 5 5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
  ),
  store: (
    <svg viewBox="0 0 24 24" aria-hidden><path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="12" cy="10" r="2.4" fill="currentColor" /></svg>
  ),
  guide: (
    <svg viewBox="0 0 24 24" aria-hidden><path d="M5 4h9a5 5 0 0 1 5 5v11H10a5 5 0 0 1-5-5z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /><path d="M9 9h6M9 13h6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
  ),
};

/* ---------- Bekräftelsedialog (inbyggd, ingen confirm()) ---------- */
export function Confirm({ text, yes, onYes, onNo }: { text: string; yes: string; onYes: () => void; onNo: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onNo();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onNo]);
  return (
    <div className="dialog-bg" role="dialog" aria-modal="true">
      <div className="dialog">
        <p>{text}</p>
        <div className="row-btns">
          <button type="button" className="btn btn-dark" onClick={onNo}>
            Avbryt
          </button>
          <button type="button" className="btn btn-danger" onClick={onYes}>
            {yes}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Segmenterat val: valt = grönt med vit text. */
export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg has-ind" role="tablist" aria-label={label}>
      {options.some((o) => o.value === value) && <span className="seg-ind" aria-hidden style={{ ['--i' as string]: options.findIndex((o) => o.value === value), ['--n' as string]: options.length }} />}
      {options.map((o) => (
        <button key={o.value} type="button" role="tab" aria-selected={value === o.value} className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Scrolla bara inom vyn (.layer). scrollIntoView skulle också flytta appens yttre ramar,
 *  så att menyn högst upp försvann ur bild på iPhone. */
export function scrollInView(el: Element | null | undefined, block: 'start' | 'center' = 'start') {
  if (!el) return;
  const layer = el.closest('.layer') as HTMLElement | null;
  if (!layer) return;
  const r = el.getBoundingClientRect();
  const lr = layer.getBoundingClientRect();
  const off = r.top - lr.top + layer.scrollTop - (block === 'center' ? (lr.height - r.height) / 2 : 8);
  const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  layer.scrollTo({ top: Math.max(0, off), behavior: smooth ? 'smooth' : 'auto' });
}

/** Se till att ett textfält syns ovanför tangentbordet. Scrollar bara de rutor och vyer som
 *  fältet ligger i (inte hela sidan, så menyn stannar kvar). Tar med en liten knapp under fältet
 *  (t.ex. "Spara anteckningen") om den får plats. */
export function revealField(el: HTMLElement, kbTop = Infinity) {
  const vv = window.visualViewport;
  const visTop = vv ? vv.offsetTop : 0;
  const visBottom = Math.min(vv ? vv.offsetTop + vv.height : window.innerHeight, kbTop);
  const margin = 12;
  const r = el.getBoundingClientRect();
  let top = r.top;
  let bottom = r.bottom;
  const parent = el.parentElement;
  if (parent) {
    const pr = parent.getBoundingClientRect();
    if (pr.height < 220 && pr.height > r.height) {
      top = Math.min(top, pr.top);
      bottom = Math.max(bottom, pr.bottom);
    }
  }
  for (let box = el.parentElement; box && box !== document.body; box = box.parentElement) {
    const cs = getComputedStyle(box);
    if (!/(auto|scroll)/.test(cs.overflowY) || box.scrollHeight <= box.clientHeight + 1) continue;
    const br = box.getBoundingClientRect();
    const viewTop = Math.max(br.top, visTop) + margin;
    const viewBottom = Math.min(br.bottom, visBottom) - margin;
    let dy = 0;
    if (bottom > viewBottom) dy = bottom - viewBottom;
    // Fältets överkant ska aldrig hamna ovanför det synliga, även om fältet är högt.
    if (top - dy < viewTop) dy = top - viewTop;
    if (Math.abs(dy) < 2) continue;
    const before = box.scrollTop;
    box.scrollTop = before + dy;
    const moved = box.scrollTop - before;
    top -= moved;
    bottom -= moved;
  }
}

/** Ett kort som är hopfällt från början. Tryck på rubriken för att fälla ut det. */
export function Fold({ title, info, children, className = '' }: { title: ReactNode; info?: ReactNode; children: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <section className={'card fold ' + className + (open ? ' open' : '')}>
      <div className="fold-head">
        <button type="button" className="fold-btn" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <span className="fold-title">{title}</span>
        </button>
        {info}
        <button type="button" className="fold-toggle" aria-label={open ? 'Fäll ihop' : 'Fäll ut'} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <span className="fold-chev" aria-hidden>
            {open ? '−' : '+'}
          </span>
        </button>
      </div>
      {open && <div className="fold-body">{children}</div>}
    </section>
  );
}

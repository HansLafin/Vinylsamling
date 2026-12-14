'use client';
import { useEffect, useRef, useState, type RefObject } from 'react';

/**
 * Bokstavslist längs högerkanten. Tryck eller dra med fingret för att hoppa till en bokstav.
 * Sitter under de fasta menyerna överst och följer med när du scrollar.
 */
export function AzIndex({ letters, headRef }: { letters: string[]; headRef: RefObject<HTMLDivElement | null> }) {
  const navRef = useRef<HTMLElement>(null);
  const [h, setH] = useState(0);
  // Listen visas först när menyerna sitter fast överst, så att den aldrig flyttar sig under fingret.
  const [show, setShow] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const last = useRef<string | null>(null);
  const drag = useRef(false);

  // Höjd: så mycket som får plats mellan menyerna och skärmens nederkant, högst 20 px per bokstav.
  useEffect(() => {
    const head = headRef.current;
    const layer = head?.closest<HTMLElement>('.layer');
    if (!head || !layer) return;
    let raf = 0;
    const calc = () => {
      raf = 0;
      const lr = layer.getBoundingClientRect();
      const cs = getComputedStyle(layer);
      const pad = parseFloat(cs.paddingTop) || 0;
      const bottomGap = Math.max(16, (parseFloat(cs.paddingBottom) || 0) - 24);
      const stuckBottom = lr.top + pad - 5 + head.offsetHeight;
      const avail = lr.bottom - bottomGap - (stuckBottom + 6);
      const next = Math.max(0, Math.floor(Math.min(letters.length * 20, avail)));
      setH((cur) => (cur === next ? cur : next));
      const stuck = head.getBoundingClientRect().top - lr.top <= pad - 5 + 1.5;
      if (!drag.current) setShow(stuck);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(calc);
    };
    calc();
    layer.addEventListener('scroll', onScroll, { passive: true });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onScroll) : null;
    ro?.observe(head);
    ro?.observe(layer);
    return () => {
      cancelAnimationFrame(raf);
      layer.removeEventListener('scroll', onScroll);
      ro?.disconnect();
    };
  }, [headRef, letters.length]);

  const fromY = (clientY: number) => {
    const nav = navRef.current;
    if (!nav) return;
    const r = nav.getBoundingClientRect();
    const idx = Math.min(letters.length - 1, Math.max(0, Math.floor(((clientY - r.top) / r.height) * letters.length)));
    jump(letters[idx]);
  };

  const jump = (l: string) => {
    const head = headRef.current;
    const layer = head?.closest<HTMLElement>('.layer');
    if (!head || !layer) return;
    setActive(l);
    if (l === last.current) return;
    last.current = l;
    const sec = layer.querySelector<HTMLElement>(`section[data-l="${CSS.escape(l)}"]`);
    if (!sec) return;
    const lr = layer.getBoundingClientRect();
    // Gruppens rubrik hamnar precis under de fasta menyerna.
    const target = layer.scrollTop + sec.getBoundingClientRect().top - lr.top - (head.offsetHeight - 5);
    layer.scrollTo({ top: Math.max(0, target), behavior: 'instant' as ScrollBehavior });
  };

  const end = () => {
    drag.current = false;
    const head = headRef.current;
    const layer = head?.closest<HTMLElement>('.layer');
    if (head && layer) {
      const lr = layer.getBoundingClientRect();
      setShow(head.getBoundingClientRect().top - lr.top <= (parseFloat(getComputedStyle(layer).paddingTop) || 0) - 5 + 1.5);
    }
    last.current = null;
    setActive(null);
  };

  if (h < letters.length * 9) return null; // för lite plats: hellre ingen list än en som inte går att träffa
  const visible = show || !!active;
  return (
    <nav
      ref={navRef}
      className={'az' + (active ? ' on' : '') + (visible ? '' : ' hidden')}
      aria-hidden={visible ? undefined : true}
      aria-label="Hoppa till bokstav"
      style={{ height: h }}
      onPointerDown={(e) => {
        e.preventDefault();
        try {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        } catch {}
        last.current = null;
        drag.current = true;
        fromY(e.clientY);
      }}
      onPointerMove={(e) => {
        if (drag.current) fromY(e.clientY);
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
    >
      {letters.map((l) => (
        <button
          key={l}
          type="button"
          tabIndex={-1}
          className={l === active ? 'cur' : undefined}
          aria-label={l === '#' ? 'Siffror och tecken' : `Bokstaven ${l}`}
          onClick={() => {
            if (drag.current) return;
            last.current = null;
            jump(l);
            setActive(null);
          }}
        >
          {l}
        </button>
      ))}
      {active && (
        <span className="az-bubble" aria-hidden style={{ top: `${((letters.indexOf(active) + 0.5) / letters.length) * 100}%` }}>
          {active}
        </span>
      )}
    </nav>
  );
}

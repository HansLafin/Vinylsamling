'use client';
import { useEffect, useRef } from 'react';
import type { Profile, RecordView } from '@/lib/types';
import type { GroupOf } from '@/lib/filters';
import { Avatar, Cover, scrollInView } from './ui';

export interface GalleryItem {
  view: RecordView;
  tag?: 'same' | 'other';
  friends?: Profile[];
  isNew?: boolean;
}

/** Omslagsgalleri: 4 per rad på telefon, fler på bred skärm. */
export function Gallery({ items, onOpen, onPlay, scrollToId, empty, badge, groupOf, stickTop = 0 }: { items: GalleryItem[]; onOpen: (v: RecordView) => void; onPlay?: (v: RecordView) => void; scrollToId?: string | null; empty?: string; badge?: (v: RecordView) => string | null; groupOf?: GroupOf; stickTop?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!scrollToId) return;
    const el = ref.current?.querySelector(`[data-id="${CSS.escape(scrollToId)}"]`);
    scrollInView(el, 'center');
  }, [scrollToId]);

  // Grupprubriken stannar överst medan du scrollar genom gruppen. Bara den rubrik som sitter fast
  // får mörk botten, så att det gröna skenet syns bakom rubrikerna annars.
  const groupSig = groupOf ? items.map((it) => groupOf.key(it.view)).join('|') : '';
  useEffect(() => {
    const wrap = ref.current;
    if (!groupOf || !wrap) return;
    const layer = wrap.closest<HTMLElement>('.layer');
    if (!layer) return;
    let raf = 0;
    let cur: HTMLElement | null = null;
    const check = () => {
      raf = 0;
      const pad = parseFloat(getComputedStyle(layer).paddingTop) || 0;
      const line = layer.getBoundingClientRect().top + pad + stickTop;
      let next: HTMLElement | null = null;
      for (const sec of wrap.children) {
        const r = sec.getBoundingClientRect();
        if (r.top >= line - 0.5) break;
        if (r.bottom > line) {
          next = sec.querySelector<HTMLElement>('.grp-h');
          break;
        }
      }
      if (next !== cur) {
        cur?.classList.remove('stuck');
        next?.classList.add('stuck');
        cur = next;
      }
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(check);
    };
    check();
    layer.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      layer.removeEventListener('scroll', onScroll);
      cur?.classList.remove('stuck');
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupSig, stickTop, !!groupOf]);

  if (!items.length) return <p className="empty">{empty ?? 'Inga skivor här ännu.'}</p>;
  const cell = ({ view, tag, friends, isNew }: GalleryItem, i: number) => (
        <li key={view.record.id} data-id={view.record.id} className={isNew ? 'is-new' : ''} style={{ ['--i' as string]: i }}>
          <button type="button" className="cell press" onClick={() => onOpen(view)}>
            <span className="cover-wrap">
              <span className="vinyl-peek" aria-hidden />
              <Cover release={view.release} />
              {isNew && <span className="new-badge">Ny!</span>}
              {badge?.(view) && <span className="rate-badge">{badge(view)}</span>}
              {!!friends?.length && (
                <span className="cell-friends">
                  {friends.slice(0, 3).map((p) => (
                    <Avatar key={p.id} profile={p} size={18} />
                  ))}
                </span>
              )}
            </span>
            <span className="cell-artist">{view.release.artist}</span>
            <span className="cell-title">{view.release.title}</span>
            {tag && <span className={'tag ' + (tag === 'same' ? 'tag-same' : 'tag-other')}>{tag === 'same' ? 'Samma pressning' : 'Annan pressning'}</span>}
          </button>
          {onPlay && (
            <button type="button" className="play-round mini" aria-label={`Lyssna på ${view.release.title}`} onClick={() => onPlay(view)}>
              ▶
            </button>
          )}
        </li>
  );
  // Grupper i följd: en rubrik med grön text och en linje, sedan gruppens omslag.
  const groups: { key: string; label: string; letter?: string; items: { it: GalleryItem; i: number }[] }[] = [];
  const seen = new Set<string>();
  items.forEach((it, i) => {
    const k = groupOf ? groupOf.key(it.view) : '';
    const last = groups[groups.length - 1];
    if (last && last.key === k) last.items.push({ it, i });
    else {
      // Första gruppen för varje bokstav får en markering som bokstavslisten hoppar till.
      const l = groupOf?.letter?.(it.view);
      groups.push({ key: k, label: groupOf ? groupOf.label(it.view) : '', letter: l && !seen.has(l) ? l : undefined, items: [{ it, i }] });
      if (l) seen.add(l);
    }
  });
  return (
    <div className="gallery-wrap" ref={ref}>
      {groups.map((g) => (
        <section key={g.key || 'alla'} className={groupOf ? 'grp' : undefined} data-l={g.letter}>
          {groupOf && (
            <h3 className="grp-h">
              <span>{g.label}</span>
              <span className="grp-n">{g.items.length}</span>
            </h3>
          )}
          <ul className="gallery">{g.items.map(({ it, i }) => cell(it, i))}</ul>
        </section>
      ))}
    </div>
  );
}

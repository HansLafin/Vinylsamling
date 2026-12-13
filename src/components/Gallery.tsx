'use client';
import { useEffect, useRef } from 'react';
import type { Profile, RecordView } from '@/lib/types';
import { Avatar, Cover, scrollInView } from './ui';

export interface GalleryItem {
  view: RecordView;
  tag?: 'same' | 'other';
  friends?: Profile[];
  isNew?: boolean;
}

/** Omslagsgalleri: 4 per rad på telefon, fler på bred skärm. */
export function Gallery({ items, onOpen, onPlay, scrollToId, empty, badge }: { items: GalleryItem[]; onOpen: (v: RecordView) => void; onPlay?: (v: RecordView) => void; scrollToId?: string | null; empty?: string; badge?: (v: RecordView) => string | null }) {
  const ref = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (!scrollToId) return;
    const el = ref.current?.querySelector(`[data-id="${CSS.escape(scrollToId)}"]`);
    scrollInView(el, 'center');
  }, [scrollToId]);


  if (!items.length) return <p className="empty">{empty ?? 'Inga skivor här ännu.'}</p>;
  return (
    <ul className="gallery" ref={ref}>
      {items.map(({ view, tag, friends, isNew }, i) => (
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
      ))}
    </ul>
  );
}

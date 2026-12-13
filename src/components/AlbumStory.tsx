'use client';
// Om albumet: hopfällt kort med text från Wikipedia. Texten hämtas först när du fäller ut kortet.
import { useEffect, useState } from 'react';
import { albumStory, type AlbumStory } from '@/lib/albumStory';
import { PREVIEW } from '@/lib/store';
import { Fold, Info } from './ui';

function StoryBody({ artist, title }: { artist: string; title: string }) {
  const [story, setStory] = useState<AlbumStory | null | 'loading' | 'error'>('loading');
  const [n, setN] = useState(0);
  useEffect(() => {
    if (PREVIEW) return setStory(null);
    let live = true;
    setStory('loading');
    albumStory(artist, title).then(
      (s) => live && setStory(s),
      () => live && setStory('error'),
    );
    return () => {
      live = false;
    };
  }, [artist, title, n]);
  if (story === 'loading') return <p className="status-box">Hämtar text om albumet …</p>;
  if (story === 'error')
    return (
      <div className="story">
        <p className="status-box">Texten kunde inte hämtas just nu. Kontrollera internet och försök igen.</p>
        <button type="button" className="btn btn-green btn-sm" onClick={() => setN((x) => x + 1)}>
          Försök igen
        </button>
      </div>
    );
  if (!story) return <p className="muted small">Det finns ingen text om albumet på Wikipedia.</p>;
  return (
    <div className="story">
      {story.parts.map((p, i) => (
        <div key={i}>
          {p.heading && <h3>{p.heading}</h3>}
          {p.text.split(/\n+/).map((t, j) => (
            <p key={j}>{t}</p>
          ))}
        </div>
      ))}
      <p className="muted small">
        Källa:{' '}
        <a href={story.url} target="_blank" rel="noreferrer">
          {story.lang === 'sv' ? 'svenska' : 'engelska'} Wikipedia ↗
        </a>
        {story.lang === 'en' ? '. Det finns ingen längre text på svenska.' : ''}
      </p>
    </div>
  );
}

export function AlbumStoryCard({ artist, title }: { artist: string; title: string }) {
  return (
    <Fold title="Om albumet" info={<Info text="Text om albumet från Wikipedia: inledningen och, när de finns, avsnitten om inspelningen och hur albumet togs emot. Svensk text när den finns." />}>
      <StoryBody artist={artist} title={title} />
    </Fold>
  );
}

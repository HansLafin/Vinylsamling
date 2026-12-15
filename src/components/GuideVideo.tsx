'use client';

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

/** Instruktionsfilm som spelas direkt i appen. Startar först när du trycker på den. */
export function GuideVideo({ name, caption }: { name: string; caption?: string }) {
  return (
    <span className="guide-video">
      {caption && <span className="guide-video-cap">{caption}</span>}
      <video src={`${base}/film/${name}.mp4`} poster={`${base}/film/${name}.jpg`} controls playsInline preload="metadata" />
    </span>
  );
}

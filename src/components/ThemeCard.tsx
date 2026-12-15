'use client';
import { useState } from 'react';
import { readGlass, readTheme, saveGlass, saveTheme, THEMES, type GlassId, type ThemeId } from '@/lib/theme';
import { Segmented } from './ui';

/** Val av färgtema i Min profil. Ändrar hela appen direkt. */
export function ThemeCard() {
  const [cur, setCur] = useState<ThemeId>(() => readTheme());
  const [glass, setGlass] = useState<GlassId>(() => readGlass());
  return (
    <section className="card">
      <h2>Färgtema</h2>
      <p className="muted small">Ändrar knappar, sken, skivan som snurrar och bakgrunden i hela appen. Grön med Glaseffekt Av ser ut precis som appen gjorde innan glaset kom. Klassisk grön är den allra första versionen, med helt släta knappar.</p>
      <div className="themes" role="radiogroup" aria-label="Färgtema">
        {THEMES.map((t) => (
          <button
            key={t.id}
            type="button"
            role="radio"
            aria-checked={cur === t.id}
            className={'theme-btn press' + (cur === t.id ? ' on' : '')}
            onClick={() => {
              setCur(t.id);
              saveTheme(t.id);
            }}
          >
            <span className="theme-dot" data-theme-preview={t.id} style={{ color: t.id === 'guld' ? '#1a1405' : t.id === 'is' ? '#04182a' : '#fff' }} aria-hidden>
              {cur === t.id ? '✓' : ''}
            </span>
            {t.name}
          </button>
        ))}
      </div>
      <h2 className="glass-pick">Glaseffekt</h2>
      <p className="muted small">Menyerna överst blir halvgenomskinliga, så att omslagen syns suddigt bakom dem när du scrollar.</p>
      <Segmented
        label="Glaseffekt"
        value={glass}
        onChange={(g) => {
          setGlass(g);
          saveGlass(g);
        }}
        options={[
          { value: 'av', label: 'Av' },
          { value: 'mild', label: 'Mild' },
          { value: 'stark', label: 'Stark' },
        ]}
      />
    </section>
  );
}

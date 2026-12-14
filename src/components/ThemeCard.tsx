'use client';
import { useState } from 'react';
import { readTheme, saveTheme, THEMES, type ThemeId } from '@/lib/theme';

/** Val av färgtema i Min profil. Ändrar hela appen direkt. */
export function ThemeCard() {
  const [cur, setCur] = useState<ThemeId>(() => readTheme());
  return (
    <section className="card">
      <h2>Färgtema</h2>
      <p className="muted small">Ändrar knappar, sken, skivan som snurrar och bakgrunden i hela appen. Klassisk grön ser ut precis som appen gjorde förut, med helt släta knappar.</p>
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
            <span className="theme-dot" data-theme-preview={t.id} style={{ color: t.id === 'guld' ? '#1a1405' : '#fff' }} aria-hidden>
              {cur === t.id ? '✓' : ''}
            </span>
            {t.name}
          </button>
        ))}
      </div>
    </section>
  );
}

/** Färgteman. Grön med mjukt tonade knappar är standard. Klassisk grön ser ut exakt som appen gjorde innan teman fanns. Valet sparas i telefonen. */
export type ThemeId = 'gron' | 'klassisk' | 'bla' | 'lila' | 'rosa' | 'orange' | 'guld' | 'aurora' | 'solnedgang' | 'synthwave' | 'is';

export interface Theme {
  id: ThemeId;
  name: string;
  /** Huvudfärgen, visas i valet */
  color: string;
  /** Bakgrundens färg (för telefonens statusrad) */
  bg: string;
}

export const THEMES: Theme[] = [
  { id: 'gron', name: 'Grön', color: '#1db954', bg: '#070807' },
  { id: 'klassisk', name: 'Klassisk grön', color: '#1db954', bg: '#070807' },
  { id: 'bla', name: 'Blå', color: '#3b8cff', bg: '#06080c' },
  { id: 'lila', name: 'Lila', color: '#a463f7', bg: '#08070c' },
  { id: 'rosa', name: 'Rosa', color: '#f0508f', bg: '#0c0709' },
  { id: 'orange', name: 'Orange', color: '#ff7a1a', bg: '#0c0806' },
  { id: 'guld', name: 'Guld', color: '#e6b422', bg: '#0b0a06' },
  { id: 'aurora', name: 'Norrsken', color: '#19d3b4', bg: '#05080b' },
  { id: 'solnedgang', name: 'Solnedgång', color: '#ff6a3d', bg: '#0c0707' },
  { id: 'synthwave', name: 'Neon', color: '#ff3fd2', bg: '#09060f' },
  { id: 'is', name: 'Is', color: '#4fd8ff', bg: '#05080c' },
];

/** Glaseffekt på menyerna överst. Mild är förval. */
export type GlassId = 'av' | 'mild' | 'stark';
export const GLASS_KEY = 'myvinylworld.glass.v1';

export function readGlass(): GlassId {
  try {
    const v = localStorage.getItem(GLASS_KEY);
    if (v === 'av' || v === 'stark') return v;
  } catch {}
  return 'mild';
}

export function saveGlass(id: GlassId) {
  try {
    if (id === 'mild') localStorage.removeItem(GLASS_KEY);
    else localStorage.setItem(GLASS_KEY, id);
  } catch {}
  if (id === 'mild') document.documentElement.removeAttribute('data-glass');
  else document.documentElement.setAttribute('data-glass', id);
}

export const THEME_KEY = 'myvinylworld.theme.v1';

export function readTheme(): ThemeId {
  try {
    const v = localStorage.getItem(THEME_KEY);
    if (v && THEMES.some((t) => t.id === v)) return v as ThemeId;
  } catch {}
  return 'gron';
}

export function applyTheme(id: ThemeId) {
  const t = THEMES.find((x) => x.id === id) ?? THEMES[0];
  const root = document.documentElement;
  if (t.id === 'gron') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', t.id);
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', t.bg));
}

export function saveTheme(id: ThemeId) {
  try {
    if (id === 'gron') localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, id);
  } catch {}
  applyTheme(id);
}

/** Körs före första bilden, så att appen inte blinkar grön när ett annat tema är valt. */
export const THEME_BOOT = `try{var t=localStorage.getItem('${THEME_KEY}');var ok=${JSON.stringify(['klassisk', 'bla', 'lila', 'rosa', 'orange', 'guld', 'aurora', 'solnedgang', 'synthwave', 'is'])};if(t&&ok.indexOf(t)>=0)document.documentElement.setAttribute('data-theme',t);var g=localStorage.getItem('${GLASS_KEY}');if(g==='av'||g==='stark')document.documentElement.setAttribute('data-glass',g)}catch(e){}`;

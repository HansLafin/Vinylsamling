// Bygger en fristående förhandsvisning (en HTML-fil) av samma komponenter
// som Next.js-appen använder. Används för att visa appen som privat artefakt.
import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const out = 'preview-dist';
mkdirSync(out, { recursive: true });
const res = await build({
  stdin: {
    contents: `import { createRoot } from 'react-dom/client'; import App from '@/components/App'; createRoot(document.getElementById('root')).render(<App />);`,
    loader: 'tsx',
    resolveDir: process.cwd(),
  },
  bundle: true,
  minify: true,
  write: false,
  format: 'iife',
  jsx: 'automatic',
  target: ['safari15'],
  alias: { '@': './src' },
  // Förhandsvisningen kör alltid med testdata, utan databas.
  define: {
    'process.env.NODE_ENV': '"production"',
    'process.env.NEXT_PUBLIC_SUPABASE_URL': '""',
    'process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY': '""',
  },
  logLevel: 'warning',
});
const js = res.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = readFileSync('app/globals.css', 'utf8');
const html = `<!DOCTYPE html>
<html lang="sv"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#070807">
<title>Vinylsamling</title>
<meta name="claude:search" content="Förhandsvisning av en mobilapp för vinylsamlare, i svart och grönt med en skivspelare i bakgrunden. Man bläddrar bland omslag i sin samling och önskelista, öppnar skivor med pressningsdetaljer och jämför samlingar med vänner. Påminner om en skivhylla i telefonen.">
<style>${css}</style></head>
<body><div id="root"><p style="padding:80px 20px;color:#98a29b">Laddar Vinylsamling …</p></div>
<script>${js}</script></body></html>`;
writeFileSync(`${out}/index.html`, html);
console.log('preview-dist/index.html', (html.length / 1024).toFixed(0), 'KB');

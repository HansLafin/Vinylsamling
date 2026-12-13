'use client';
// Om albumet: text från Wikipedia om albumet, till exempel inspelningen och hur det togs emot.
// Wikidata säger vilken Wikipedia-artikel som hör till albumet (rätt artist), sedan hämtas texten.
// Svenska Wikipedia först, annars engelska. Sparas i telefonen i 30 dagar.
import { normalize } from './match';
import { cleanTitle } from './albumLookup';

export interface StoryPart {
  heading: string | null;
  text: string;
}
export interface AlbumStory {
  lang: 'sv' | 'en';
  title: string;
  url: string;
  parts: StoryPart[];
}

const CACHE = 'myvinylworld.story.v1';
const DAY = 864e5;
const key = (a: string, t: string) => normalize(a) + '|' + normalize(cleanTitle(t));

type Cache = Record<string, { at: number; story: AlbumStory | null }>;
const readCache = (): Cache => {
  try {
    return JSON.parse(localStorage.getItem(CACHE) ?? '{}') as Cache;
  } catch {
    return {};
  }
};
const writeCache = (c: Cache) => {
  try {
    localStorage.setItem(CACHE, JSON.stringify(c));
  } catch {}
};

/** Wikipedia-artiklarnas titlar (sv och en) för albumet av just den artisten. */
async function articleTitles(artist: string, title: string): Promise<{ sv: string | null; en: string | null } | null> {
  const t = cleanTitle(title).replace(/["\\]/g, ' ');
  const na = normalize(artist);
  let answered = false;
  for (const lang of ['en', 'sv']) {
    const q = `SELECT ?l ?sv ?en WHERE { SERVICE wikibase:mwapi { bd:serviceParam wikibase:endpoint "www.wikidata.org"; wikibase:api "EntitySearch"; mwapi:search "${t}"; mwapi:language "${lang}"; mwapi:limit "20". ?album wikibase:apiOutputItem mwapi:item. } ?album wdt:P175 ?a . ?a rdfs:label ?l . FILTER(LANG(?l) = "en" || LANG(?l) = "sv") OPTIONAL { ?svl schema:about ?album; schema:isPartOf <https://sv.wikipedia.org/>; schema:name ?sv } OPTIONAL { ?enl schema:about ?album; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?en } } LIMIT 60`;
    const r = await fetch('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(q), { headers: { Accept: 'application/sparql-results+json' } });
    if (!r.ok) continue;
    answered = true;
    const rows = ((await r.json()) as { results: { bindings: { l: { value: string }; sv?: { value: string }; en?: { value: string } }[] } }).results.bindings;
    const hit = rows.find((b) => {
      const a = normalize(b.l.value);
      return (a === na || a.includes(na) || na.includes(a)) && (b.sv || b.en);
    });
    if (hit) return { sv: hit.sv?.value ?? null, en: hit.en?.value ?? null };
  }
  if (!answered) throw new Error('wikidata svarade inte');
  return null;
}

// Avsnitt som handlar om tillkomst och mottagande.
const WANTED = /inspelning|bakgrund|tillkomst|produktion|mottagande|kritik|recording|background|production|reception|critical/i;
const MAX_PART = 1400;

/** Kortar till hela meningar. */
function trim(s: string, max: number): string {
  const t = s.replace(/\n{2,}/g, '\n\n').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('.\n'));
  return (end > max * 0.5 ? cut.slice(0, end + 1) : cut) + ' …';
}

/** Delar upp Wikipedias text (avsnitt som "== Rubrik ==") och tar inledningen plus de intressanta avsnitten. */
export function pickParts(extract: string): StoryPart[] {
  const chunks = extract.split(/\n(?===[^=])/);
  const parts: StoryPart[] = [];
  const intro = chunks[0]?.trim();
  if (intro) parts.push({ heading: null, text: trim(intro, MAX_PART) });
  for (const c of chunks.slice(1)) {
    const m = c.match(/^==\s*([^=]+?)\s*==\s*\n([\s\S]*)$/);
    if (!m) continue;
    const heading = m[1].trim();
    // Underrubriker (=== … ===) tas bort men texten under dem behålls.
    const body = m[2].replace(/^={3,}\s*[^=]+?\s*={3,}\s*$/gm, '').trim();
    if (WANTED.test(heading) && body.length > 40) parts.push({ heading, text: trim(body, MAX_PART) });
    if (parts.length >= 4) break;
  }
  return parts;
}

async function wikiText(lang: 'sv' | 'en', title: string): Promise<AlbumStory | null> {
  const u = `https://${lang}.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&exsectionformat=wiki&redirects=1&format=json&formatversion=2&origin=*&titles=${encodeURIComponent(title)}`;
  const r = await fetch(u);
  if (!r.ok) throw new Error('wikipedia ' + r.status);
  const page = ((await r.json()) as { query?: { pages?: { title: string; extract?: string; missing?: boolean }[] } }).query?.pages?.[0];
  if (!page?.extract || page.missing) return null;
  const parts = pickParts(page.extract);
  if (!parts.length) return null;
  return { lang, title: page.title, url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`, parts };
}

/** Texten om albumet, eller null om ingen artikel finns. Kastar fel om ingen tjänst svarade. */
export async function albumStory(artist: string, title: string): Promise<AlbumStory | null> {
  const k = key(artist, title);
  const c = readCache();
  const hit = c[k];
  if (hit && Date.now() - hit.at < 30 * DAY) return hit.story;
  const titles = await articleTitles(artist, title);
  let story: AlbumStory | null = null;
  if (titles?.sv) story = await wikiText('sv', titles.sv);
  // Svenska artiklar är ofta korta. Är den svenska bara en rad och det finns en engelsk, används den engelska.
  if (titles?.en && (!story || (story.parts.length === 1 && story.parts[0].text.length < 300))) story = (await wikiText('en', titles.en)) ?? story;
  const next = readCache();
  next[k] = { at: Date.now(), story };
  writeCache(next);
  return story;
}

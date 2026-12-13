// En gemensam kö för alla anrop till MusicBrainz från telefonen: högst ett i sekunden,
// som MusicBrainz begär. Tidigare hade sökningen, streckkoden och omslagen egna köer,
// så att telefonen ibland frågade för ofta och fick "upptaget" (503).
// Det du själv söker på går före uppslag som sker i bakgrunden (omslag, Spotify).
// Svarar de ändå 503 väntar vi 3 sekunder och frågar en enda gång till, långsammare.

const GAP = 1100;
type Job = () => void;
const now: Job[] = [];
const later: Job[] = [];
let busy = false;
let last = 0;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function pump() {
  if (busy) return;
  busy = true;
  while (now.length || later.length) {
    const wait = last + GAP - Date.now();
    if (wait > 0) await sleep(wait);
    last = Date.now();
    (now.shift() ?? later.shift())!();
  }
  busy = false;
}

function queued(url: string, init: RequestInit | undefined, background: boolean): Promise<Response> {
  return new Promise((resolve, reject) => {
    (background ? later : now).push(() => fetch(url, init).then(resolve, reject));
    void pump();
  });
}

async function get(url: string, init: RequestInit | undefined, background: boolean): Promise<Response> {
  const r = await queued(url, init, background);
  if (r.status !== 503) return r;
  await sleep(3000);
  return queued(url, init, background);
}

/** För sökningar som du själv gör. */
export const mbFetch = (url: string, init?: RequestInit) => get(url, init, false);
/** För uppslag i bakgrunden. */
export const mbFetchBackground = (url: string, init?: RequestInit) => get(url, init, true);

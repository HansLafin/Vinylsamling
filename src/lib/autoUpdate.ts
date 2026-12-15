// Hemskärmsappen laddar inte om sig själv när en ny version läggs ut. Den här koden kollar
// när appen öppnas eller kommer tillbaka om det finns en nyare version, och laddar då om.
const BUILD = process.env.NEXT_PUBLIC_BUILD_ID ?? '';
const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const KEY = 'myvinylworld.reloadedFor';

export async function checkForUpdate(f: typeof fetch = fetch): Promise<boolean> {
  if (!BUILD) return false;
  try {
    const r = await f(`${base}/version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return false;
    const j = (await r.json()) as { build?: string };
    if (!j.build || j.build === BUILD) return false;
    // Ladda bara om en gång per ny version, så att det aldrig kan bli en evig loop.
    if (sessionStorage.getItem(KEY) === j.build) return false;
    sessionStorage.setItem(KEY, j.build);
    location.reload();
    return true;
  } catch {
    return false;
  }
}

export function startAutoUpdate(): () => void {
  const onVis = () => {
    if (document.visibilityState === 'visible') checkForUpdate();
  };
  checkForUpdate();
  document.addEventListener('visibilitychange', onVis);
  return () => document.removeEventListener('visibilitychange', onVis);
}

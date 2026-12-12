/** Svensk genitiv: Kalles, Hans, ABBAs. */
export function genitive(name: string): string {
  const n = name.trim();
  return /[sxz]$/i.test(n) ? n : n + 's';
}

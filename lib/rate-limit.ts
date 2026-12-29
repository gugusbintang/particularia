const WINDOW_MS = 60_000;
const MAX_REQUESTS = 10;

let currentWindow = 0;
const counts = new Map<string, number>();

/** Penghitung per menit di memori; seluruh isinya dibuang saat menit berganti. */
export function isRateLimited(client: string, now = Date.now()): boolean {
  const window = Math.floor(now / WINDOW_MS);
  if (window !== currentWindow) {
    currentWindow = window;
    counts.clear();
  }
  const count = (counts.get(client) ?? 0) + 1;
  counts.set(client, count);
  return count > MAX_REQUESTS;
}

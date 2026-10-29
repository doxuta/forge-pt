import { cachedMe } from "./auth.ts";

// The last good answer of a Hôm nay request, kept per user so the screen still shows something
// with the Mac asleep or the gym signal gone. One entry per name: a new answer replaces the old,
// so storage never grows. Storage can throw (private mode, quota): a lost copy only means
// waiting for the network.

const keyOf = (name: string): string | null => {
  const id = cachedMe()?.id;
  return id ? `forge.saved.${id}.${name}` : null;
};

export function saveCopy(name: string, value: unknown): void {
  const key = keyOf(name);
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

export function readCopy<T>(name: string): T | null {
  const key = keyOf(name);
  if (!key) return null;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

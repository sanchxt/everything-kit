import { useSyncExternalStore } from 'react';

const listeners = new Set<() => void>();
const cache = new Map<string, string[]>();

function read(key: string): string[] {
  if (!cache.has(key)) {
    try {
      const v = JSON.parse(localStorage.getItem(key) ?? '[]');
      cache.set(key, Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
    } catch {
      cache.set(key, []);
    }
  }
  return cache.get(key)!;
}

function write(key: string, list: string[]) {
  cache.set(key, list);
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {}
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

const RECENT = 'ek:recent';
const PINNED = 'ek:pinned';

export const useRecent = () => useSyncExternalStore(subscribe, () => read(RECENT));
export const usePinned = () => useSyncExternalStore(subscribe, () => read(PINNED));

export function pushRecent(slug: string) {
  write(RECENT, [slug, ...read(RECENT).filter((s) => s !== slug)].slice(0, 12));
}

export function clearRecent() {
  write(RECENT, []);
}

export function togglePinned(slug: string) {
  const list = read(PINNED);
  write(PINNED, list.includes(slug) ? list.filter((s) => s !== slug) : [slug, ...list]);
}

let handoff: File[] | null = null;

export function setHandoff(files: File[]) {
  handoff = files;
}

export function takeHandoff() {
  const f = handoff;
  handoff = null;
  return f;
}

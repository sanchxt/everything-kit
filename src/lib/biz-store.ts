import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

const PREFIX = 'ek:biz:';
const listeners = new Set<() => void>();
let epoch = 0;

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

function read<T>(name: string, init: T): T {
  try {
    const raw = localStorage.getItem(PREFIX + name);
    if (raw == null) return init;
    const v = JSON.parse(raw);
    if (init && typeof init === 'object' && !Array.isArray(init)) return { ...init, ...v };
    return v as T;
  } catch {
    return init;
  }
}

function write(name: string, value: unknown) {
  try {
    localStorage.setItem(PREFIX + name, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function useStored<T>(name: string, init: T) {
  const gen = useSyncExternalStore(subscribe, () => epoch);
  const first = useRef(init).current;
  const [value, setValue] = useState<T>(() => read(name, first));
  const [failed, setFailed] = useState(false);
  const [seen, setSeen] = useState(gen);
  if (seen !== gen) {
    setSeen(gen);
    setValue(first);
  }
  useEffect(() => {
    if (gen !== epoch || value === first) return;
    setFailed(!write(name, value));
  }, [name, value, gen]);
  const set = useCallback((v: T | ((p: T) => T)) => setValue(v), []);
  return [value, set, failed] as const;
}

export function clearSaved() {
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k?.startsWith(PREFIX)) keys.push(k);
  }
  keys.forEach((k) => localStorage.removeItem(k));
  epoch++;
  listeners.forEach((l) => l());
}

export function increment(id: string) {
  const m = /(\d+)(\D*)$/.exec(id);
  if (!m) return id ? `${id}-2` : '';
  const n = String(BigInt(m[1]) + 1n).padStart(m[1].length, '0');
  return id.slice(0, m.index) + n + m[2];
}

export function nextNumber(kind: string, fallback: string) {
  return read<string>(`next:${kind}`, fallback) || fallback;
}

export function markUsed(kind: string, used: string) {
  if (used.trim()) write(`next:${kind}`, increment(used.trim()));
}

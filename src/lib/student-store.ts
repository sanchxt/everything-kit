import { useEffect, useState } from 'react';

export function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw == null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

export function useStored<T>(key: string, fallback: T, check: (v: unknown) => T = (v) => v as T) {
  const [value, setValue] = useState<T>(() => {
    const raw = readJson<unknown>(key, undefined);
    return raw === undefined ? fallback : check(raw);
  });
  useEffect(() => writeJson(key, value), [key, value]);
  return [value, setValue] as const;
}

export async function copyRich(htmlText: string, text: string) {
  try {
    if (typeof ClipboardItem === 'undefined') throw new Error('no rich clipboard');
    await navigator.clipboard.write([
      new ClipboardItem({
        'text/html': new Blob([htmlText], { type: 'text/html' }),
        'text/plain': new Blob([text], { type: 'text/plain' }),
      }),
    ]);
  } catch {
    await navigator.clipboard.writeText(text);
  }
}

export const pad2 = (n: number) => String(n).padStart(2, '0');

export const localIsoDate = (d = new Date()) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

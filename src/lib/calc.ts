const formats = new Map<string, Intl.NumberFormat>();

function nf(min: number, max: number) {
  const key = `${min}:${max}`;
  let f = formats.get(key);
  if (!f) {
    f = new Intl.NumberFormat(undefined, { minimumFractionDigits: min, maximumFractionDigits: max });
    formats.set(key, f);
  }
  return f;
}

const clean = (x: number) => (Object.is(x, -0) ? 0 : x);

export const fmt = (x: number, max = 2) => nf(0, max).format(clean(x));

export const fixed = (x: number, digits = 2) => nf(digits, digits).format(clean(x));

export const money = (x: number) => nf(2, 2).format(clean(Math.round(x * 100) / 100));

export const pct = (x: number, max = 2) => `${fmt(x, max)}%`;

export function num(v: string | undefined) {
  if (v == null) return NaN;
  const s = v.trim();
  return s === '' ? NaN : Number(s);
}

export const ok = (...xs: number[]) => xs.every(Number.isFinite);

export const plural = (k: number, word: string, many = `${word}s`) => `${fmt(k, 2)} ${k === 1 ? word : many}`;

export function gcd(a: number, b: number): number {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

export function parseRows(v: string | undefined): string[][] {
  try {
    const x = JSON.parse(v ?? '[]');
    return Array.isArray(x) ? x.map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? '')) : [])) : [];
  } catch {
    return [];
  }
}

export const DAY = 86400000;

export function parseDate(s: string | undefined) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s ?? '');
  if (!m) return null;
  const d = new Date(0);
  d.setUTCFullYear(+m[1], +m[2] - 1, +m[3]);
  return Number.isNaN(d.getTime()) || d.getUTCDate() !== +m[3] ? null : d;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function isoDate(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function resolveDefault(v: string | undefined) {
  if (!v) return '';
  const m = /^today([+-]\d+)?$/.exec(v);
  return m ? isoDate(m[1] ? +m[1] : 0) : v;
}

export const daysBetween = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / DAY);

export const daysInMonth = (y: number, m0: number) => [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m0];

export const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

export function utc(y: number, m0: number, d: number) {
  const x = new Date(0);
  x.setUTCFullYear(y, m0, d);
  return x;
}

export function addMonths(d: Date, k: number) {
  const total = d.getUTCMonth() + k;
  const y = d.getUTCFullYear() + Math.floor(total / 12);
  const m = ((total % 12) + 12) % 12;
  return utc(y, m, Math.min(d.getUTCDate(), daysInMonth(y, m)));
}

export function monthsAndDays(a: Date, b: Date) {
  let months = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
  while (months > 0 && addMonths(a, months) > b) months--;
  if (months < 0) months = 0;
  return { months, days: daysBetween(addMonths(a, months), b) };
}

export function weekdays(a: Date, b: Date, inclusive: boolean) {
  const total = daysBetween(a, b) + (inclusive ? 1 : 0);
  if (total <= 0) return 0;
  const full = Math.floor(total / 7);
  let count = full * 5;
  const start = a.getUTCDay();
  for (let i = 0; i < total % 7; i++) {
    const dow = (start + i) % 7;
    if (dow !== 0 && dow !== 6) count++;
  }
  return count;
}

export const weekdayName = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'long', timeZone: 'UTC' });

export const longDate = (d: Date) =>
  d.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });

import { randomInt } from './files';

const TWO32 = 0x100000000;
const TWO53 = 2 ** 53;

export function randomBelow(span: number): number {
  if (span <= 1) return 0;
  if (span <= TWO32) return randomInt(span);
  if (span > TWO53) throw new Error('Range is too large.');
  const limit = Math.floor(TWO53 / span) * span;
  const buf = new Uint32Array(2);
  let v: number;
  do {
    crypto.getRandomValues(buf);
    v = (buf[0] & 0x1fffff) * TWO32 + buf[1];
  } while (v >= limit);
  return v % span;
}

export function shuffle<T>(list: T[]): T[] {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function pickDistinct<T>(list: T[], n: number): T[] {
  const a = list.slice();
  const k = Math.min(n, a.length);
  for (let i = 0; i < k; i++) {
    const j = i + randomInt(a.length - i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, k);
}

export function distinctOffsets(span: number, count: number): number[] {
  if (count > span) throw new Error('Not enough values.');
  if (span <= 1_000_000 && count > span / 4) {
    return pickDistinct(Array.from({ length: span }, (_, i) => i), count);
  }
  const seen = new Set<number>();
  const out: number[] = [];
  while (out.length < count) {
    const v = randomBelow(span);
    if (!seen.has(v)) {
      seen.add(v);
      out.push(v);
    }
  }
  return out;
}

export function entropyBits(length: number, alphabet: number) {
  return alphabet > 1 ? length * Math.log2(alphabet) : 0;
}

export function strengthLabel(bits: number) {
  if (bits < 40) return 'Weak';
  if (bits < 60) return 'Fair';
  if (bits < 80) return 'Strong';
  return 'Very strong';
}

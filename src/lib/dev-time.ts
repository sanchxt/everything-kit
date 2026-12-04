const relUnits: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365.25 * 86400000],
  ['month', 30.44 * 86400000],
  ['day', 86400000],
  ['hour', 3600000],
  ['minute', 60000],
  ['second', 1000],
];

const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

export function relativeTime(target: number, now = Date.now()) {
  const diff = target - now;
  const abs = Math.abs(diff);
  if (abs < 1000) return 'now';
  const [unit, size] = relUnits.find(([, ms]) => abs >= ms) ?? relUnits[relUnits.length - 1];
  return rtf.format(Math.round(diff / size), unit);
}

const durUnits: [string, string, number][] = [
  ['year', 'years', 365.25 * 86400000],
  ['day', 'days', 86400000],
  ['h', 'h', 3600000],
  ['min', 'min', 60000],
  ['s', 's', 1000],
];

export function humanDuration(ms: number) {
  const abs = Math.abs(ms);
  if (abs < 1000) return 'under a second';
  const i = durUnits.findIndex(([, , size]) => abs >= size);
  const fmt = (n: number, k: number) => `${n} ${n === 1 ? durUnits[k][0] : durUnits[k][1]}`;
  const n = Math.floor(abs / durUnits[i][2]);
  let out = fmt(n, i);
  const next = durUnits[i + 1];
  if (next) {
    const m = Math.floor((abs - n * durUnits[i][2]) / next[2]);
    if (m) out += ` ${fmt(m, i + 1)}`;
  }
  return out;
}

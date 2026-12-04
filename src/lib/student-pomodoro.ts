export type Phase = 'focus' | 'short' | 'long';
export type Settings = { focus: number; short: number; long: number; every: number; auto: boolean };
export type Timer = { phase: Phase; round: number; running: boolean; endsAt: number; left: number };
export type Finish = { phase: Phase; at: number; minutes: number };

export const DEFAULTS: Settings = { focus: 25, short: 5, long: 15, every: 4, auto: false };
export const PHASE_LABEL: Record<Phase, string> = { focus: 'Focus', short: 'Short break', long: 'Long break' };

const clampMinutes = (n: unknown, fallback: number) => {
  const v = typeof n === 'number' && Number.isFinite(n) ? n : fallback;
  return Math.min(600, Math.max(0.05, v));
};

export function cleanSettings(v: unknown): Settings {
  const o = v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  return {
    focus: clampMinutes(o.focus, DEFAULTS.focus),
    short: clampMinutes(o.short, DEFAULTS.short),
    long: clampMinutes(o.long, DEFAULTS.long),
    every: Math.min(12, Math.max(1, Math.round(typeof o.every === 'number' && Number.isFinite(o.every) ? o.every : DEFAULTS.every))),
    auto: o.auto === true,
  };
}

export const lengthMs = (s: Settings, phase: Phase) => Math.max(1000, Math.round(s[phase] * 60_000));

export const initial = (s: Settings): Timer => ({ phase: 'focus', round: 1, running: false, endsAt: 0, left: lengthMs(s, 'focus') });

export function cleanTimer(v: unknown, s: Settings): Timer {
  const o = v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  const phase: Phase = o.phase === 'short' || o.phase === 'long' ? o.phase : 'focus';
  const num = (k: string, f: number) => (typeof o[k] === 'number' && Number.isFinite(o[k]) ? (o[k] as number) : f);
  const round = Math.min(s.every, Math.max(1, Math.round(num('round', 1))));
  const left = Math.min(lengthMs(s, phase), Math.max(0, num('left', lengthMs(s, phase))));
  return { phase, round, running: o.running === true && num('endsAt', 0) > 0, endsAt: num('endsAt', 0), left };
}

export const remaining = (t: Timer, now: number) => (t.running ? Math.max(0, t.endsAt - now) : t.left);

export const start = (t: Timer, now: number): Timer => (t.running ? t : { ...t, running: true, endsAt: now + (t.left > 0 ? t.left : 1000) });

export const pause = (t: Timer, now: number): Timer => (t.running ? { ...t, running: false, endsAt: 0, left: Math.max(0, t.endsAt - now) } : t);

export const reset = (t: Timer, s: Settings): Timer => ({ ...t, running: false, endsAt: 0, left: lengthMs(s, t.phase) });

export function nextPhase(t: Pick<Timer, 'phase' | 'round'>, s: Settings): { phase: Phase; round: number } {
  if (t.phase === 'focus') return { phase: t.round >= s.every ? 'long' : 'short', round: t.round };
  if (t.phase === 'short') return { phase: 'focus', round: Math.min(s.every, t.round + 1) };
  return { phase: 'focus', round: 1 };
}

export function jump(t: Timer, s: Settings, phase: Phase): Timer {
  return { ...t, phase, running: false, endsAt: 0, left: lengthMs(s, phase), round: phase === 'long' ? s.every : t.round };
}

export function skip(t: Timer, s: Settings, now: number): Timer {
  const n = nextPhase(t, s);
  const len = lengthMs(s, n.phase);
  return t.running ? { ...n, running: true, endsAt: now + len, left: len } : { ...n, running: false, endsAt: 0, left: len };
}

export function advance(t: Timer, s: Settings, now: number): { timer: Timer; finished: Finish[] } {
  let cur = t;
  const finished: Finish[] = [];
  while (cur.running && now >= cur.endsAt && finished.length < 500) {
    finished.push({ phase: cur.phase, at: cur.endsAt, minutes: s[cur.phase] });
    const n = nextPhase(cur, s);
    const len = lengthMs(s, n.phase);
    cur = s.auto ? { ...n, running: true, endsAt: cur.endsAt + len, left: len } : { ...n, running: false, endsAt: 0, left: len };
  }
  return { timer: cur, finished };
}

export function clock(ms: number) {
  const total = Math.ceil(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  return `${h ? `${h}:` : ''}${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

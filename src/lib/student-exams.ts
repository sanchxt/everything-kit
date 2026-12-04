export type Exam = { id: string; subject: string; date: string; time: string; end: string; place: string; created: number };

const DAY = 86_400_000;

function parts(date: string, time = '') {
  const d = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!d) return null;
  const t = time.match(/^(\d{2}):(\d{2})$/);
  return { y: +d[1], m: +d[2], d: +d[3], hh: t ? +t[1] : 0, mm: t ? +t[2] : 0 };
}

export function startOf(e: Pick<Exam, 'date' | 'time'>) {
  const p = parts(e.date, e.time);
  return p ? new Date(p.y, p.m - 1, p.d, p.hh, p.mm).getTime() : NaN;
}

export function endOf(e: Pick<Exam, 'date' | 'time' | 'end'>) {
  const start = startOf(e);
  if (!e.time) {
    const p = parts(e.date)!;
    return new Date(p.y, p.m - 1, p.d + 1).getTime();
  }
  if (e.end) {
    const end = startOf({ date: e.date, time: e.end });
    if (end > start) return end;
  }
  return start + 3 * 3_600_000;
}

export const isDone = (e: Exam, now: number) => (e.time ? now >= startOf(e) : now >= endOf(e));

export function split(ms: number) {
  const left = Math.max(0, ms);
  return {
    days: Math.floor(left / DAY),
    hours: Math.floor((left % DAY) / 3_600_000),
    minutes: Math.floor((left % 3_600_000) / 60_000),
    seconds: Math.floor((left % 60_000) / 1000),
  };
}

export function progress(e: Exam, now: number) {
  const start = startOf(e);
  const from = Math.min(e.created, start - 30 * DAY);
  return Math.min(1, Math.max(0, (now - from) / (start - from)));
}

export function sortExams(list: Exam[]) {
  return list.slice().sort((a, b) => startOf(a) - startOf(b) || a.subject.localeCompare(b.subject));
}

export function validExam(v: unknown): Exam | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const s = (k: string) => (typeof o[k] === 'string' ? (o[k] as string) : '');
  const e: Exam = { id: s('id') || Math.random().toString(36).slice(2), subject: s('subject'), date: s('date'), time: s('time'), end: s('end'), place: s('place'), created: typeof o.created === 'number' ? o.created : Date.now() };
  return e.subject && Number.isFinite(startOf(e)) ? e : null;
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

export function icsUtc(ms: number) {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}

const icsDate = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
};

export const icsText = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

export function fold(line: string) {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = '';
  let size = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    const limit = out.length ? 74 : 75;
    if (size + n > limit) {
      out.push(cur);
      cur = '';
      size = 0;
    }
    cur += ch;
    size += n;
  }
  out.push(cur);
  return out.join('\r\n ');
}

export function toIcs(exams: Exam[], now = Date.now()) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//everything-kit//Exam Countdown//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const e of exams) {
    const start = startOf(e);
    lines.push('BEGIN:VEVENT', `UID:${e.id}@everything-kit`, `DTSTAMP:${icsUtc(now)}`);
    if (e.time) lines.push(`DTSTART:${icsUtc(start)}`, `DTEND:${icsUtc(endOf(e))}`);
    else lines.push(`DTSTART;VALUE=DATE:${icsDate(start)}`, `DTEND;VALUE=DATE:${icsDate(endOf(e))}`);
    lines.push(`SUMMARY:${icsText(`Exam: ${e.subject}`)}`);
    if (e.place.trim()) lines.push(`LOCATION:${icsText(e.place.trim())}`);
    lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(`${e.subject} exam tomorrow`)}`, e.time ? 'TRIGGER:-P1D' : 'TRIGGER:-PT15H', 'END:VALARM', 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

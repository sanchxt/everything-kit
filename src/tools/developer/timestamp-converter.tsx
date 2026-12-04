import { useEffect, useMemo, useState } from 'react';
import { CopyButton, Field, Notice, Segmented } from '../../components/ui';
import { relativeTime } from '../../lib/dev-time';
import '../../styles/dev.css';

type Unit = 'auto' | 's' | 'ms' | 'us' | 'ns';

const fallbackZones = [
  'UTC', 'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'Europe/Madrid', 'Europe/Rome', 'Europe/Amsterdam', 'Europe/Stockholm', 'Europe/Athens', 'Europe/Istanbul', 'Europe/Moscow',
  'Africa/Cairo', 'Africa/Johannesburg', 'Africa/Lagos', 'Africa/Nairobi', 'Asia/Dubai', 'Asia/Karachi', 'Asia/Kolkata', 'Asia/Kathmandu', 'Asia/Dhaka', 'Asia/Bangkok', 'Asia/Jakarta',
  'Asia/Singapore', 'Asia/Hong_Kong', 'Asia/Shanghai', 'Asia/Taipei', 'Asia/Seoul', 'Asia/Tokyo', 'Australia/Perth', 'Australia/Adelaide', 'Australia/Sydney', 'Pacific/Auckland',
  'Pacific/Honolulu', 'America/Anchorage', 'America/Los_Angeles', 'America/Denver', 'America/Phoenix', 'America/Chicago', 'America/Mexico_City', 'America/New_York', 'America/Toronto',
  'America/Bogota', 'America/Lima', 'America/Santiago', 'America/Caracas', 'America/Halifax', 'America/Sao_Paulo', 'America/Argentina/Buenos_Aires', 'Atlantic/Reykjavik',
];

function allZones(): string[] {
  try {
    const list = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone');
    if (list?.length) return list.includes('UTC') ? list : ['UTC', ...list];
  } catch {
    return fallbackZones;
  }
  return fallbackZones;
}

const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n: number, w = 2) => String(Math.abs(n)).padStart(w, '0');

const partsCache = new Map<string, Intl.DateTimeFormat>();
function zoneParts(ms: number, tz: string) {
  let f = partsCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', weekday: 'short', era: 'short' });
    partsCache.set(tz, f);
  }
  const p: Record<string, string> = {};
  for (const x of f.formatToParts(new Date(ms))) p[x.type] = x.value;
  const year = p.era === 'BC' || p.era === 'B' ? 1 - Number(p.year) : Number(p.year);
  return { y: year, mo: Number(p.month), d: Number(p.day), h: Number(p.hour) % 24, mi: Number(p.minute), s: Number(p.second), wd: p.weekday };
}

function utcOf(y: number, mo: number, d: number, h: number, mi: number, s: number) {
  const dt = new Date(Date.UTC(2000, mo - 1, d, h, mi, s));
  dt.setUTCFullYear(y);
  return dt.getTime();
}

function offsetMinutes(ms: number, tz: string) {
  const p = zoneParts(ms, tz);
  return Math.round((utcOf(p.y, p.mo, p.d, p.h, p.mi, p.s) - Math.floor(ms / 1000) * 1000) / 60000);
}

function offsetText(min: number, colon = true) {
  const sign = min < 0 ? '-' : '+';
  return `${sign}${pad(Math.floor(Math.abs(min) / 60))}${colon ? ':' : ''}${pad(Math.abs(min) % 60)}`;
}

function zonedToUtc(y: number, mo: number, d: number, h: number, mi: number, s: number, tz: string) {
  const guess = utcOf(y, mo, d, h, mi, s);
  const o1 = offsetMinutes(guess, tz);
  let t = guess - o1 * 60000;
  const o2 = offsetMinutes(t, tz);
  if (o2 !== o1) t = guess - o2 * 60000;
  return t;
}

const yearText = (y: number) => (y < 0 ? `-${pad(-y, 6)}` : y > 9999 ? `+${pad(y, 6)}` : pad(y, 4));

function isoIn(ms: number, tz: string) {
  const p = zoneParts(ms, tz);
  const frac = ((ms % 1000) + 1000) % 1000;
  return `${yearText(p.y)}-${pad(p.mo)}-${pad(p.d)}T${pad(p.h)}:${pad(p.mi)}:${pad(p.s)}${frac ? `.${pad(frac, 3)}` : ''}${offsetText(offsetMinutes(ms, tz))}`;
}

function rfc2822(ms: number, tz: string) {
  const p = zoneParts(ms, tz);
  return `${p.wd}, ${pad(p.d)} ${months[p.mo - 1]} ${p.y} ${pad(p.h)}:${pad(p.mi)}:${pad(p.s)} ${offsetText(offsetMinutes(ms, tz), false)}`;
}

function human(ms: number, tz: string) {
  return new Intl.DateTimeFormat(undefined, { timeZone: tz, dateStyle: 'full', timeStyle: 'long' }).format(new Date(ms));
}

function detect(raw: string, unit: Unit): { ms: number; unit: Exclude<Unit, 'auto'> | 'date' } | { error: string } | null {
  const s = raw.trim().replace(/[_,\s](?=\d)/g, '');
  if (!s) return null;
  if (/^[-+]?\d+(\.\d+)?$/.test(s)) {
    const n = Number(s);
    const abs = Math.abs(n);
    const u = unit !== 'auto' ? unit : abs < 1e11 ? 's' : abs < 1e14 ? 'ms' : abs < 1e17 ? 'us' : 'ns';
    const ms = u === 's' ? n * 1000 : u === 'ms' ? n : u === 'us' ? n / 1000 : n / 1e6;
    if (!Number.isFinite(ms) || Math.abs(ms) > 8.64e15) return { error: 'This timestamp is outside the range a date can show.' };
    return { ms: Math.round(ms), unit: u };
  }
  const t = Date.parse(raw.trim());
  if (Number.isNaN(t)) return { error: 'Could not read this as a timestamp or a date. Try 1700000000 or 2024-03-15T09:30:00Z.' };
  return { ms: t, unit: 'date' };
}

const unitLabel: Record<string, string> = { s: 'seconds', ms: 'milliseconds', us: 'microseconds', ns: 'nanoseconds', date: 'a date string' };

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="dev-row">
      <span className="k">{k}</span>
      <span className="v">{v}</span>
      <CopyButton text={v} className="btn ghost sm" />
    </div>
  );
}

function localInputValue(ms: number, tz: string) {
  const p = zoneParts(ms, tz);
  return `${pad(p.y, 4)}-${pad(p.mo)}-${pad(p.d)}T${pad(p.h)}:${pad(p.mi)}:${pad(p.s)}`;
}

export default function TimestampConverter() {
  const zones = useMemo(allZones, []);
  const [now, setNow] = useState(Date.now());
  const [input, setInput] = useState(() => String(Math.floor(Date.now() / 1000)));
  const [unit, setUnit] = useState<Unit>('auto');
  const [tz, setTz] = useState(zones.includes(localZone) ? localZone : 'UTC');
  const [picked, setPicked] = useState(() => localInputValue(Date.now(), zones.includes(localZone) ? localZone : 'UTC'));

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const r = detect(input, unit);
  const ok = r && 'ms' in r ? r : null;

  const pickedMs = useMemo(() => {
    const m = /^(\d{4,6})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(picked);
    if (!m) return null;
    return zonedToUtc(+m[1], +m[2], +m[3], +m[4], +m[5], +(m[6] ?? 0), tz);
  }, [picked, tz]);

  const nowS = String(Math.floor(now / 1000));
  const nowMs = String(now);

  return (
    <div className="stack">
      <div className="dev-now">
        <div>
          <div>
            <span>Unix time now (seconds)</span>
            <b>{nowS}</b>
          </div>
          <CopyButton text={nowS} className="btn ghost sm" />
        </div>
        <div>
          <div>
            <span>Milliseconds</span>
            <b>{nowMs}</b>
          </div>
          <CopyButton text={nowMs} className="btn ghost sm" />
        </div>
      </div>

      <div className="row">
        <Field label="Timestamp or date" hint={ok ? `Read as ${unitLabel[ok.unit]}.` : 'Seconds, milliseconds, microseconds or a date like 2024-03-15 09:30.'}>
          <input className="input code" value={input} onChange={(e) => setInput(e.target.value)} spellCheck={false} autoComplete="off" />
        </Field>
        <button type="button" className="btn ghost" onClick={() => setInput(nowS)}>Now</button>
      </div>
      <div className="row">
        <Segmented label="Unit" value={unit} onChange={setUnit} options={[{ value: 'auto', label: 'Auto' }, { value: 's', label: 's' }, { value: 'ms', label: 'ms' }, { value: 'us', label: 'µs' }, { value: 'ns', label: 'ns' }]} />
        <Field label="Time zone">
          <select className="select" value={tz} onChange={(e) => setTz(e.target.value)}>
            {zones.map((z) => (
              <option key={z} value={z}>
                {z.replace(/_/g, ' ')}
                {z === localZone ? ' (yours)' : ''}
              </option>
            ))}
          </select>
        </Field>
      </div>

      {r && 'error' in r && <Notice tone="error">{r.error}</Notice>}

      {ok && (
        <div className="dev-rows">
          <Row k="Unix seconds" v={String(Math.floor(ok.ms / 1000))} />
          <Row k="Unix milliseconds" v={String(ok.ms)} />
          <Row k="ISO 8601 (UTC)" v={new Date(ok.ms).toISOString()} />
          <Row k={`ISO 8601 (${tz})`} v={isoIn(ok.ms, tz)} />
          <Row k="RFC 2822" v={rfc2822(ok.ms, tz)} />
          <Row k={tz.replace(/_/g, ' ')} v={human(ok.ms, tz)} />
          <Row k="Your local time" v={human(ok.ms, localZone)} />
          <Row k="UTC" v={new Date(ok.ms).toUTCString()} />
          <Row k="Relative" v={relativeTime(ok.ms, now)} />
        </div>
      )}

      <div className="stack tight">
        <span className="result-label">Date and time to timestamp</span>
        <div className="row">
          <Field label={`Date and time in ${tz.replace(/_/g, ' ')}`}>
            <input className="input" type="datetime-local" step={1} value={picked} onChange={(e) => setPicked(e.target.value)} />
          </Field>
          <button type="button" className="btn ghost" onClick={() => setPicked(localInputValue(Date.now(), tz))}>Now</button>
        </div>
        {pickedMs !== null && (
          <div className="dev-rows">
            <Row k="Unix seconds" v={String(Math.floor(pickedMs / 1000))} />
            <Row k="Unix milliseconds" v={String(pickedMs)} />
            <Row k="ISO 8601 (UTC)" v={new Date(pickedMs).toISOString()} />
          </div>
        )}
      </div>
    </div>
  );
}

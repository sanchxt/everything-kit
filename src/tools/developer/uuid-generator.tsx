import { useCallback, useEffect, useMemo, useState } from 'react';
import { Actions, Check, CopyButton, Field, KeyValue, Notice, Segmented, downloadBlob } from '../../components/ui';
import { bytesToHex } from '../../lib/files';
import '../../styles/dev.css';

type Version = 'v4' | 'v7';

const hyphenate = (hex: string) => `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;

function uuidV4() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  return hyphenate(bytesToHex(b));
}

let lastMs = -1;
let lastSeq = 0;

function uuidV7() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  let ms = Date.now();
  let seq: number;
  if (ms <= lastMs) {
    ms = lastMs;
    seq = lastSeq + 1;
    if (seq > 0xfff) {
      ms = lastMs + 1;
      seq = b[7] & 0x3ff;
    }
  } else seq = ((b[6] & 0x0f) << 8 | b[7]) & 0x3ff;
  lastMs = ms;
  lastSeq = seq;
  let t = ms;
  for (let i = 5; i >= 0; i--) {
    b[i] = t % 256;
    t = Math.floor(t / 256);
  }
  b[6] = 0x70 | ((seq >> 8) & 0x0f);
  b[7] = seq & 0xff;
  b[8] = (b[8] & 0x3f) | 0x80;
  return hyphenate(bytesToHex(b));
}

const GREGORIAN_OFFSET = 0x01b21dd213814000n;

function inspect(raw: string): { ok: false; error: string } | { ok: true; rows: [string, string][] } | null {
  const s = raw.trim();
  if (!s) return null;
  const hex = s.replace(/^urn:uuid:/i, '').replace(/^\{|\}$/g, '').replace(/-/g, '').toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(hex)) {
    if (/[^0-9a-f{}\-:urnid]/i.test(s)) return { ok: false, error: 'A UUID uses only the hex digits 0–9 and a–f.' };
    return { ok: false, error: `A UUID has 32 hex digits. This has ${hex.replace(/[^0-9a-f]/g, '').length}.` };
  }
  const canonical = hyphenate(hex);
  if (/^0{32}$/.test(hex)) return { ok: true, rows: [['Type', 'Nil UUID (all zeros)'], ['Canonical', canonical]] };
  if (/^f{32}$/.test(hex)) return { ok: true, rows: [['Type', 'Max UUID (all ones)'], ['Canonical', canonical]] };
  const version = parseInt(hex[12], 16);
  const vn = parseInt(hex[16], 16);
  const variant = vn < 8 ? 'NCS (reserved, old)' : vn < 12 ? 'RFC 9562 (standard)' : vn < 14 ? 'Microsoft (reserved, old)' : 'Reserved for future use';
  const names: Record<number, string> = {
    1: 'Version 1 (time and node)',
    2: 'Version 2 (DCE security)',
    3: 'Version 3 (name, MD5)',
    4: 'Version 4 (random)',
    5: 'Version 5 (name, SHA-1)',
    6: 'Version 6 (reordered time)',
    7: 'Version 7 (Unix time, sortable)',
    8: 'Version 8 (custom)',
  };
  const rows: [string, string][] = [
    ['Version', vn >= 8 && vn < 12 ? names[version] ?? `Unknown version (${version})` : `Not an RFC 9562 UUID (version digit ${version})`],
    ['Variant', variant],
    ['Canonical', canonical],
  ];
  let ms: number | null = null;
  if (vn >= 8 && vn < 12) {
    if (version === 7) ms = parseInt(hex.slice(0, 12), 16);
    if (version === 1 || version === 6) {
      const ts =
        version === 1
          ? (BigInt(`0x${hex.slice(13, 16)}`) << 48n) | (BigInt(`0x${hex.slice(8, 12)}`) << 32n) | BigInt(`0x${hex.slice(0, 8)}`)
          : (BigInt(`0x${hex.slice(0, 8)}`) << 28n) | (BigInt(`0x${hex.slice(8, 12)}`) << 12n) | BigInt(`0x${hex.slice(13, 16)}`);
      ms = Number((ts - GREGORIAN_OFFSET) / 10000n);
    }
  }
  if (ms !== null) {
    const d = new Date(ms);
    rows.push(['Created', Number.isNaN(d.getTime()) ? 'Out of range' : `${d.toISOString()} (${d.toLocaleString()})`]);
  }
  return { ok: true, rows };
}

export default function UuidGenerator() {
  const [version, setVersion] = useState<Version>('v4');
  const [count, setCount] = useState(10);
  const [upper, setUpper] = useState(false);
  const [noHyphens, setNoHyphens] = useState(false);
  const [braces, setBraces] = useState(false);
  const [ids, setIds] = useState<string[]>([]);
  const [check, setCheck] = useState('');

  const n = Math.min(1000, Math.max(1, Math.floor(count) || 1));

  const generate = useCallback(() => {
    const make = version === 'v4' ? uuidV4 : uuidV7;
    setIds(Array.from({ length: n }, make));
  }, [version, n]);

  useEffect(generate, [generate]);

  const output = useMemo(
    () =>
      ids
        .map((id) => {
          let v = noHyphens ? id.replace(/-/g, '') : id;
          if (upper) v = v.toUpperCase();
          return braces ? `{${v}}` : v;
        })
        .join('\n'),
    [ids, upper, noHyphens, braces],
  );

  const info = inspect(check);

  return (
    <div className="stack">
      <div className="row">
        <Segmented label="Version" value={version} onChange={setVersion} options={[{ value: 'v4', label: 'v4 random' }, { value: 'v7', label: 'v7 time-ordered' }]} />
        <Field label="How many (1–1000)">
          <input className="input" type="number" min={1} max={1000} value={count} onChange={(e) => setCount(+e.target.value)} />
        </Field>
      </div>
      <div className="actions">
        <Check checked={upper} onChange={setUpper}>Uppercase</Check>
        <Check checked={noHyphens} onChange={setNoHyphens}>No hyphens</Check>
        <Check checked={braces} onChange={setBraces}>Braces {'{ }'}</Check>
      </div>
      <p className="small muted">
        {version === 'v4'
          ? 'v4 is 122 random bits. Good for most uses.'
          : 'v7 starts with the creation time in milliseconds, so IDs sort by time. Good for database keys.'}
      </p>

      <Field label={`${n} UUID${n === 1 ? '' : 's'}`}>
        <textarea className="textarea code" style={{ minHeight: 240 }} value={output} readOnly spellCheck={false} />
      </Field>
      <Actions>
        <button type="button" className="btn" onClick={generate}>Generate again</button>
        <CopyButton text={output} label="Copy all" />
        <button type="button" className="btn ghost" onClick={() => downloadBlob(new Blob([`${output}\n`], { type: 'text/plain' }), `uuids-${version}.txt`)}>Download .txt</button>
      </Actions>

      <div className="stack tight">
        <span className="result-label">Check a UUID</span>
        <Field label="UUID">
          <input className="input code" value={check} onChange={(e) => setCheck(e.target.value)} spellCheck={false} autoComplete="off" placeholder="Paste a UUID to see its version" />
        </Field>
        {info && !info.ok && <Notice tone="error">Not a valid UUID. {info.error}</Notice>}
        {info?.ok && <KeyValue rows={info.rows} />}
      </div>
    </div>
  );
}

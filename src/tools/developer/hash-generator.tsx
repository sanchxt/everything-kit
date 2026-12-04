import { useEffect, useState } from 'react';
import { Busy, CopyButton, Dropzone, Field, Notice, Segmented, formatBytes } from '../../components/ui';
import { bytesToHex } from '../../lib/files';
import { hmacMd5, md5 } from '../../lib/dev-md5';
import '../../styles/dev.css';

type Mode = 'hash' | 'hmac';
type Enc = 'hex' | 'HEX' | 'base64';

const ALGOS = [
  { id: 'MD5', note: 'Not secure. Use only for checksums or old systems.' },
  { id: 'SHA-1', note: 'Weak. Avoid for new security uses.' },
  { id: 'SHA-256', note: '' },
  { id: 'SHA-384', note: '' },
  { id: 'SHA-512', note: '' },
] as const;

type AlgoId = (typeof ALGOS)[number]['id'];

function toBase64(bytes: Uint8Array) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function encode(bytes: Uint8Array, enc: Enc) {
  if (enc === 'base64') return toBase64(bytes);
  const hex = bytesToHex(bytes);
  return enc === 'HEX' ? hex.toUpperCase() : hex;
}

async function digestAll(data: Uint8Array, mode: Mode, key: Uint8Array): Promise<Record<AlgoId, Uint8Array>> {
  const out = {} as Record<AlgoId, Uint8Array>;
  out.MD5 = mode === 'hmac' ? hmacMd5(key, data) : md5(data);
  for (const id of ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'] as const) {
    if (mode === 'hmac') {
      const k = await crypto.subtle.importKey('raw', (key.length ? key : new Uint8Array(1)) as BufferSource, { name: 'HMAC', hash: id }, false, ['sign']).catch(() => null);
      out[id] = k ? new Uint8Array(await crypto.subtle.sign('HMAC', k, data as BufferSource)) : new Uint8Array();
    } else out[id] = new Uint8Array(await crypto.subtle.digest(id, data as BufferSource));
  }
  return out;
}

export default function HashGenerator() {
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<Mode>('hash');
  const [key, setKey] = useState('');
  const [enc, setEnc] = useState<Enc>('hex');
  const [compare, setCompare] = useState('');
  const [result, setResult] = useState<Record<AlgoId, Uint8Array> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let stale = false;
    setError('');
    const run = async () => {
      const data = file ? new Uint8Array(await file.arrayBuffer()) : new TextEncoder().encode(text);
      return digestAll(data, mode, new TextEncoder().encode(key));
    };
    if (file) setBusy(true);
    const t = window.setTimeout(
      () =>
        run()
          .then((r) => !stale && setResult(r))
          .catch(() => !stale && setError(file ? 'This file could not be read.' : 'Hashing is not available in this browser.'))
          .finally(() => !stale && setBusy(false)),
      file ? 0 : 60,
    );
    return () => {
      stale = true;
      window.clearTimeout(t);
    };
  }, [text, file, mode, key]);

  const target = compare.trim().replace(/\s+/g, '');
  const matches = (v: string) => !!target && (enc === 'base64' ? v === target : v.toLowerCase() === target.toLowerCase());
  const anyMatch = result && target ? ALGOS.some((a) => matches(encode(result[a.id], enc))) : false;

  return (
    <div className="stack">
      <div className="row">
        <Segmented label="Mode" value={mode} onChange={setMode} options={[{ value: 'hash', label: 'Hash' }, { value: 'hmac', label: 'HMAC' }]} />
        <Segmented label="Output" value={enc} onChange={setEnc} options={[{ value: 'hex', label: 'hex' }, { value: 'HEX', label: 'HEX' }, { value: 'base64', label: 'Base64' }]} />
      </div>

      {file ? (
        <div className="actions">
          <span className="badge">File</span>
          <span className="mono small">
            {file.name} · {formatBytes(file.size)}
          </span>
          <button type="button" className="btn ghost sm" onClick={() => setFile(null)}>Hash text instead</button>
        </div>
      ) : (
        <>
          <Field label="Text" hint="Hashed as UTF-8, exactly as typed (line breaks and spaces count).">
            <textarea className="textarea code" style={{ minHeight: 140 }} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} placeholder="Type or paste text" autoFocus />
          </Field>
          <Dropzone compact label="Or hash a file" hint="Any file. Read in your browser, never uploaded." onFiles={(f) => setFile(f[0])} />
        </>
      )}

      {mode === 'hmac' && (
        <Field label="Secret key" hint="Used as UTF-8 text.">
          <input className="input code" value={key} onChange={(e) => setKey(e.target.value)} spellCheck={false} autoComplete="off" placeholder="Enter the HMAC key" />
        </Field>
      )}

      {busy && <Busy>Hashing {file?.name}</Busy>}
      {error && <Notice tone="error">{error}</Notice>}

      {result && !busy && (
        <div className="dev-rows">
          {ALGOS.map((a) => {
            const v = encode(result[a.id], enc);
            const hit = matches(v);
            return (
              <div key={a.id} className={`dev-row${hit ? ' hit' : ''}`}>
                <span className="k">
                  {mode === 'hmac' ? `HMAC-${a.id.replace('-', '')}` : a.id}
                  {hit && <span className="badge accent">Match</span>}
                  {a.note && <small>{a.note}</small>}
                </span>
                <span className="v">{v}</span>
                <CopyButton text={v} className="btn ghost sm" />
              </div>
            );
          })}
        </div>
      )}

      <Field label="Compare with" hint="Paste an expected hash to check it against the results above.">
        <input className="input code" value={compare} onChange={(e) => setCompare(e.target.value)} spellCheck={false} autoComplete="off" placeholder="Expected hash" />
      </Field>
      {target && result && !busy && (anyMatch ? <Notice>The hash matches.</Notice> : <Notice tone="error">No result matches this hash.</Notice>)}
    </div>
  );
}

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Check, CopyButton, Field, Notice } from '../../components/ui';
import { humanDuration, relativeTime } from '../../lib/dev-time';
import '../../styles/dev.css';

const sampleToken =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkFkYSBMb3ZlbGFjZSIsImlhdCI6MTcwMDAwMDAwMCwiZXhwIjoxOTAwMDAwMDAwfQ.' +
  'smcsa87oklAYjf1FxWtmBnimgfpzZ0JQv6qjP06ju5s';

type Decoded =
  | { ok: false; error: string }
  | { ok: true; header: Record<string, unknown>; payload: unknown; parts: string[]; signature: Uint8Array };

function b64urlToBytes(s: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*={0,2}$/.test(s)) return null;
  const b64 = s.replace(/=+$/, '').replace(/-/g, '+').replace(/_/g, '/');
  if (b64.length % 4 === 1) return null;
  try {
    const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

function bytesToB64url(bytes: Uint8Array) {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeJson(part: string, label: string): { value: unknown } | { error: string } {
  const bytes = b64urlToBytes(part);
  if (!bytes) return { error: `The ${label} is not valid base64url.` };
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return { error: `The ${label} is not valid UTF-8 text.` };
  }
  try {
    return { value: JSON.parse(text) };
  } catch {
    return { error: `The ${label} decodes, but it is not JSON.` };
  }
}

function decode(raw: string): Decoded | null {
  const token = raw.trim().replace(/^Bearer\s+/i, '').replace(/\s+/g, '');
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length === 5) return { ok: false, error: 'This looks like an encrypted token (JWE, five parts). Its contents cannot be read without the key.' };
  if (parts.length !== 3) return { ok: false, error: `A JWT has three parts separated by dots. This one has ${parts.length}.` };
  const h = decodeJson(parts[0], 'header');
  if ('error' in h) return { ok: false, error: h.error };
  if (!h.value || typeof h.value !== 'object' || Array.isArray(h.value)) return { ok: false, error: 'The header must be a JSON object.' };
  const p = decodeJson(parts[1], 'payload');
  if ('error' in p) return { ok: false, error: p.error };
  const sig = b64urlToBytes(parts[2]);
  if (!sig) return { ok: false, error: 'The signature is not valid base64url.' };
  return { ok: true, header: h.value as Record<string, unknown>, payload: p.value, parts, signature: sig };
}

const claimNames: Record<string, string> = {
  iss: 'Issuer',
  sub: 'Subject',
  aud: 'Audience',
  exp: 'Expires',
  nbf: 'Not before',
  iat: 'Issued at',
  jti: 'Token ID',
};

const hashFor: Record<string, string> = { HS256: 'SHA-256', HS384: 'SHA-384', HS512: 'SHA-512' };

function fmtDate(sec: number, now: number) {
  const d = new Date(sec * 1000);
  if (Number.isNaN(d.getTime())) return String(sec);
  return `${d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'medium' })} (${relativeTime(d.getTime(), now)})`;
}

function equalBytes(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export default function JwtDecoder() {
  const [token, setToken] = useState('');
  const [secret, setSecret] = useState('');
  const [secretB64, setSecretB64] = useState(false);
  const [verify, setVerify] = useState<{ state: 'idle' | 'ok' | 'bad' | 'error'; msg?: string }>({ state: 'idle' });
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const d = useMemo(() => decode(token), [token]);
  const alg = d?.ok ? String(d.header.alg ?? '') : '';
  const hmac = hashFor[alg];

  useEffect(() => {
    if (!d?.ok || !hmac || !secret) return setVerify({ state: 'idle' });
    let stale = false;
    (async () => {
      let keyBytes: Uint8Array;
      if (secretB64) {
        const k = b64urlToBytes(secret.trim().replace(/\+/g, '-').replace(/\//g, '_'));
        if (!k) return !stale && setVerify({ state: 'error', msg: 'The secret is not valid base64.' });
        keyBytes = k;
      } else keyBytes = new TextEncoder().encode(secret);
      try {
        const key = await crypto.subtle.importKey('raw', keyBytes as BufferSource, { name: 'HMAC', hash: hmac }, false, ['sign']);
        const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${d.parts[0]}.${d.parts[1]}`)));
        if (!stale) setVerify({ state: equalBytes(mac, d.signature) ? 'ok' : 'bad', msg: bytesToB64url(mac) });
      } catch {
        if (!stale) setVerify({ state: 'error', msg: 'The signature could not be checked in this browser.' });
      }
    })();
    return () => {
      stale = true;
    };
  }, [d, hmac, secret, secretB64]);

  const payload = d?.ok && d.payload && typeof d.payload === 'object' && !Array.isArray(d.payload) ? (d.payload as Record<string, unknown>) : null;

  const status = useMemo((): { text: string; bad: boolean } | null => {
    if (!payload) return null;
    const exp = typeof payload.exp === 'number' ? payload.exp * 1000 : null;
    const nbf = typeof payload.nbf === 'number' ? payload.nbf * 1000 : null;
    if (nbf !== null && nbf > now) return { text: `Not valid yet: becomes valid in ${humanDuration(nbf - now)}`, bad: true };
    if (exp === null) return { text: 'No expiry (exp) claim: this token does not expire by itself', bad: false };
    if (exp <= now) return { text: `Expired ${humanDuration(now - exp)} ago`, bad: true };
    return { text: `Valid for ${humanDuration(exp - now)}`, bad: false };
  }, [payload, now]);

  const claimRows: [ReactNode, ReactNode][] = [];
  if (payload)
    for (const [k, v] of Object.entries(payload)) {
      if (!(k in claimNames)) continue;
      const shown = (k === 'exp' || k === 'nbf' || k === 'iat') && typeof v === 'number' ? fmtDate(v, now) : Array.isArray(v) ? v.join(', ') : typeof v === 'object' ? JSON.stringify(v) : String(v);
      claimRows.push([
        <>
          {claimNames[k]} <span className="muted mono small">{k}</span>
        </>,
        shown,
      ]);
    }

  const headerJson = d?.ok ? JSON.stringify(d.header, null, 2) : '';
  const payloadJson = d?.ok ? JSON.stringify(d.payload, null, 2) : '';

  return (
    <div className="stack">
      <Field label="Token" hint="Decoding happens in your browser. The token is not sent anywhere.">
        <textarea className="textarea code" style={{ minHeight: 120 }} value={token} onChange={(e) => setToken(e.target.value)} spellCheck={false} placeholder="eyJhbGciOi…" />
      </Field>
      {!token && (
        <p className="small muted">
          Paste a JWT above, or{' '}
          <button type="button" className="linkish" onClick={() => setToken(sampleToken)}>
            try an example
          </button>{' '}
          (its secret is <span className="mono">example-secret</span>).
        </p>
      )}

      {d && !d.ok && <Notice tone="error">{d.error}</Notice>}

      {d?.ok && (
        <>
          {status && (
            <Notice tone={status.bad ? 'error' : undefined}>
              <b>{status.text}</b>
            </Notice>
          )}
          <div className="split">
            <div className="stack tight">
              <div className="actions" style={{ justifyContent: 'space-between' }}>
                <span className="result-label">Header</span>
                <CopyButton text={headerJson} className="btn ghost sm" />
              </div>
              <pre className="code-view">{headerJson}</pre>
            </div>
            <div className="stack tight">
              <div className="actions" style={{ justifyContent: 'space-between' }}>
                <span className="result-label">Payload</span>
                <CopyButton text={payloadJson} className="btn ghost sm" />
              </div>
              <pre className="code-view">{payloadJson}</pre>
            </div>
          </div>

          {claimRows.length > 0 && (
            <div className="stack tight">
              <span className="result-label">Standard claims</span>
              <table className="table">
                <tbody>
                  {claimRows.map(([k, v], i) => (
                    <tr key={i}>
                      <td>{k}</td>
                      <td>{v}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="stack tight">
            <span className="result-label">Signature</span>
            {hmac ? (
              <>
                <div className="row">
                  <Field label={`Secret for ${alg}`}>
                    <input className="input code" type="text" value={secret} onChange={(e) => setSecret(e.target.value)} spellCheck={false} autoComplete="off" placeholder="Enter the shared secret to check the signature" />
                  </Field>
                </div>
                <Check checked={secretB64} onChange={setSecretB64}>Secret is base64 encoded</Check>
                {verify.state === 'ok' && <Notice><b>Signature verified.</b> The token was signed with this secret and has not been changed.</Notice>}
                {verify.state === 'bad' && <Notice tone="error"><b>Signature does not match.</b> Either the secret is wrong or the token was changed.</Notice>}
                {verify.state === 'error' && <Notice tone="error">{verify.msg}</Notice>}
              </>
            ) : alg.toLowerCase() === 'none' ? (
              <Notice tone="error">This token is unsigned (alg “none”). Anyone could have made or changed it.</Notice>
            ) : (
              <Notice>
                Signed with {alg || 'an unknown algorithm'}. Checking it needs the issuer’s public key; this tool checks HMAC signatures (HS256, HS384, HS512) only.
              </Notice>
            )}
          </div>
        </>
      )}
    </div>
  );
}

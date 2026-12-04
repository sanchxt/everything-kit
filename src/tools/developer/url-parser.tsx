import { useMemo, useState } from 'react';
import { Actions, CopyButton, Field, Notice, Segmented } from '../../components/ui';
import '../../styles/dev.css';

type Show = 'decoded' | 'encoded';
type Param = { key: string; value: string };

const sample = 'https://user:pass@shop.example.com:8080/products/red%20shoes?size=42&colour=dark%20red&q=caf%C3%A9#reviews';

const defaultPorts: Record<string, string> = { 'http:': '80', 'https:': '443', 'ws:': '80', 'wss:': '443', 'ftp:': '21' };

function parse(text: string): { url: URL; added: boolean } | { error: string } | null {
  const s = text.trim();
  if (!s) return null;
  const hostPort = /^[\w.-]+:\d+([/?#]|$)/.test(s);
  if (!hostPort) {
    try {
      return { url: new URL(s), added: false };
    } catch {
      if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) return { error: 'This is not a valid URL. Check for spaces or a missing domain.' };
    }
  }
  try {
    const url = new URL(`https://${s.replace(/^\/\//, '')}`);
    if (url.hostname.includes('.') || url.hostname === 'localhost' || url.hostname.startsWith('[')) return { url, added: true };
  } catch {
    return { error: 'This is not a valid URL. A URL looks like https://example.com/path?key=value.' };
  }
  return { error: 'This is not a valid URL. A URL looks like https://example.com/path?key=value.' };
}

const paramsOf = (url: URL): Param[] => [...url.searchParams].map(([key, value]) => ({ key, value }));

function safeDecode(s: string) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

const encodeQ = (s: string) => encodeURIComponent(s);
const decodeQ = (s: string) => safeDecode(s.replace(/\+/g, ' '));

function Row({ k, v, note }: { k: string; v: string; note?: string }) {
  return (
    <div className="dev-row">
      <span className="k">
        {k}
        {note && <small>{note}</small>}
      </span>
      <span className={v ? 'v' : 'v empty'}>{v || 'none'}</span>
      <CopyButton text={v} className="btn ghost sm" />
    </div>
  );
}

export default function UrlParser() {
  const [text, setText] = useState(sample);
  const [params, setParams] = useState<Param[]>(() => {
    const p = parse(sample);
    return p && 'url' in p ? paramsOf(p.url) : [];
  });
  const [show, setShow] = useState<Show>('decoded');

  const parsed = useMemo(() => parse(text), [text]);
  const url = parsed && 'url' in parsed ? parsed.url : null;

  const onText = (v: string) => {
    setText(v);
    const p = parse(v);
    if (p && 'url' in p) setParams(paramsOf(p.url));
  };

  const rebuild = (next: Param[]) => {
    setParams(next);
    if (!url) return;
    const u = new URL(url.href);
    const sp = new URLSearchParams();
    for (const p of next) if (p.key || p.value) sp.append(p.key, p.value);
    u.search = sp.toString();
    setText(u.href);
  };

  const edit = (i: number, field: keyof Param, value: string) => rebuild(params.map((p, j) => (j === i ? { ...p, [field]: value } : p)));

  const dec = (s: string) => (show === 'decoded' ? safeDecode(s) : s);
  const view = (s: string) => (show === 'encoded' ? encodeQ(s) : s);

  return (
    <div className="stack">
      <Field label="URL">
        <textarea className="textarea code" style={{ minHeight: 90 }} value={text} onChange={(e) => onText(e.target.value)} spellCheck={false} placeholder="https://example.com/path?key=value" />
      </Field>
      <Actions>
        <CopyButton text={url ? url.href : ''} label="Copy URL" />
        <button type="button" className="btn ghost sm" onClick={() => onText('')} disabled={!text}>Clear</button>
        <Segmented label="Show values" value={show} onChange={setShow} options={[{ value: 'decoded', label: 'Decoded' }, { value: 'encoded', label: 'Encoded' }]} />
      </Actions>

      {parsed && 'error' in parsed && <Notice tone="error">{parsed.error}</Notice>}
      {parsed && 'url' in parsed && parsed.added && <Notice>No protocol was given, so https:// was assumed.</Notice>}

      {url && (
        <>
          <div className="dev-rows">
            <Row k="Protocol" v={url.protocol} />
            {(url.username || url.password) && <Row k="Username" v={dec(url.username)} />}
            {(url.username || url.password) && <Row k="Password" v={dec(url.password)} />}
            <Row k="Host" v={url.host} />
            <Row k="Hostname" v={url.hostname} />
            <Row k="Port" v={url.port} note={!url.port && defaultPorts[url.protocol] ? `default ${defaultPorts[url.protocol]}` : undefined} />
            <Row k="Path" v={dec(url.pathname)} />
            <Row k="Query" v={show === 'decoded' ? decodeQ(url.search) : url.search} />
            <Row k="Hash" v={dec(url.hash)} />
            <Row k="Origin" v={url.origin === 'null' ? '' : url.origin} />
          </div>

          <div className="stack tight">
            <span className="result-label">Query parameters ({params.length})</span>
            {show === 'encoded' && params.length > 0 && <p className="small muted">Switch to Decoded to edit parameters.</p>}
            {params.length > 0 && (
              <div className="scroll-x">
                <table className="dev-table">
                  <thead>
                    <tr>
                      <th>Key</th>
                      <th>Value</th>
                      <th className="num">
                        <span className="sr">Remove</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {params.map((p, i) => (
                      <tr key={i}>
                        <td>
                          <input className="input" value={view(p.key)} onChange={(e) => edit(i, 'key', e.target.value)} readOnly={show === 'encoded'} aria-label={`Key ${i + 1}`} spellCheck={false} />
                        </td>
                        <td>
                          <input className="input" value={view(p.value)} onChange={(e) => edit(i, 'value', e.target.value)} readOnly={show === 'encoded'} aria-label={`Value ${i + 1}`} spellCheck={false} />
                        </td>
                        <td className="op">
                          <button type="button" className="btn ghost sm" onClick={() => rebuild(params.filter((_, j) => j !== i))} aria-label={`Remove ${p.key || 'parameter'}`}>
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <Actions>
              <button type="button" className="btn ghost sm" onClick={() => setParams([...params, { key: '', value: '' }])}>Add parameter</button>
            </Actions>
          </div>
        </>
      )}
    </div>
  );
}

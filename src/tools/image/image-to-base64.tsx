import { useEffect, useMemo, useState } from 'react';
import { Actions, CopyButton, Dropzone, Field, Notice, Segmented, Stat, Stats, downloadBlob, formatBytes } from '../../components/ui';
import { baseName, fileToDataUrl } from '../../lib/files';
import '../../styles/image.css';

type Mode = 'encode' | 'decode';
type Shape = 'data' | 'raw' | 'css' | 'html' | 'md';

const shapes: { value: Shape; label: string }[] = [
  { value: 'data', label: 'Data URL' },
  { value: 'raw', label: 'Base64 only' },
  { value: 'css', label: 'CSS' },
  { value: 'html', label: 'HTML' },
  { value: 'md', label: 'Markdown' },
];

const exts: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/svg+xml': 'svg',
  'image/bmp': 'bmp',
  'image/x-icon': 'ico',
  'image/vnd.microsoft.icon': 'ico',
};

function sniff(b: Uint8Array) {
  const s = String.fromCharCode(...b.subarray(0, 16));
  if (b[0] === 0x89 && s.slice(1, 4) === 'PNG') return 'image/png';
  if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg';
  if (s.startsWith('GIF8')) return 'image/gif';
  if (s.startsWith('RIFF') && s.slice(8, 12) === 'WEBP') return 'image/webp';
  if (s.slice(4, 12) === 'ftypavif' || s.slice(4, 12) === 'ftypavis') return 'image/avif';
  if (s.startsWith('BM')) return 'image/bmp';
  if (b[0] === 0 && b[1] === 0 && b[2] === 1 && b[3] === 0) return 'image/x-icon';
  const head = new TextDecoder().decode(b.subarray(0, 256)).trimStart().toLowerCase();
  if (head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg'))) return 'image/svg+xml';
  return '';
}

function decodeInput(text: string): { blob: Blob; mime: string } {
  const t = text.trim();
  if (!t) throw new Error('');
  let mime = '';
  let payload = t;
  let isBase64 = true;
  const m = t.match(/^data:([^;,]*)((?:;[^;,]*)*),([\s\S]*)$/i);
  if (m) {
    mime = m[1].toLowerCase();
    isBase64 = /;base64/i.test(m[2]);
    payload = m[3];
  } else {
    const css = t.match(/url\(\s*['"]?(data:[^'")]+)['"]?\s*\)/i) ?? t.match(/(?:src=|\]\()['"]?(data:[^'")\s>]+)/i);
    if (css) return decodeInput(css[1]);
  }
  let bytes: Uint8Array;
  if (isBase64) {
    const clean = payload.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean)) throw new Error('This is not valid Base64. Check that the whole string was pasted.');
    const padded = clean + '='.repeat((4 - (clean.length % 4)) % 4);
    let bin: string;
    try {
      bin = atob(padded);
    } catch {
      throw new Error('This is not valid Base64. Check that the whole string was pasted.');
    }
    bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  } else {
    try {
      bytes = new TextEncoder().encode(decodeURIComponent(payload));
    } catch {
      throw new Error('This data URL could not be decoded.');
    }
  }
  const found = sniff(bytes);
  if (!found && !mime.startsWith('image/')) throw new Error('The decoded data is not a recognised image.');
  const type = found || mime;
  return { blob: new Blob([bytes as BlobPart], { type }), mime: type };
}

function Encode() {
  const [file, setFile] = useState<File | null>(null);
  const [dataUrl, setDataUrl] = useState('');
  const [shape, setShape] = useState<Shape>('data');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!file) return setDataUrl('');
    let stale = false;
    setError('');
    fileToDataUrl(file)
      .then((u) => !stale && setDataUrl(u))
      .catch(() => !stale && setError('The file could not be read.'));
    return () => {
      stale = true;
    };
  }, [file]);

  const output = useMemo(() => {
    if (!dataUrl || !file) return '';
    const alt = baseName(file.name).replace(/["\]]/g, '');
    switch (shape) {
      case 'raw':
        return dataUrl.slice(dataUrl.indexOf(',') + 1);
      case 'css':
        return `background-image: url("${dataUrl}");`;
      case 'html':
        return `<img src="${dataUrl}" alt="${alt}">`;
      case 'md':
        return `![${alt}](${dataUrl})`;
      default:
        return dataUrl;
    }
  }, [dataUrl, shape, file]);

  if (!file) return <Dropzone accept="image/*" hint="PNG, JPG, GIF, WebP, SVG or ICO. Small images work best." onFiles={(f) => setFile(f[0])} />;

  const b64len = dataUrl ? dataUrl.length - dataUrl.indexOf(',') - 1 : 0;

  return (
    <div className="stack">
      <div className="split">
        <div className="preview">{dataUrl && <img src={dataUrl} alt={file.name} />}</div>
        <Stats>
          <Stat label="File size" value={formatBytes(file.size)} />
          <Stat label="Base64 length" value={b64len ? formatBytes(b64len) : '…'} />
          <Stat label="Increase" value={b64len ? `+${Math.round((b64len / file.size - 1) * 100)}%` : '…'} />
        </Stats>
      </div>
      {file.size > 100 * 1024 && <Notice>Inlining images over about 100 KB usually makes pages slower. A normal image file is better at that size.</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      <Segmented label="Output format" value={shape} onChange={setShape} options={shapes} />
      <Field label="Output">
        <textarea className="textarea code" value={output} readOnly rows={8} />
      </Field>
      <Actions>
        <CopyButton text={output} className="btn" label="Copy" />
        <button className="btn ghost" disabled={!output} onClick={() => downloadBlob(new Blob([output], { type: 'text/plain' }), `${baseName(file.name)}-base64.txt`)}>
          Download as text
        </button>
        <button className="btn ghost" onClick={() => setFile(null)}>
          Choose another file
        </button>
      </Actions>
    </div>
  );
}

function Decode() {
  const [text, setText] = useState('');
  const result = useMemo(() => {
    try {
      return { ok: decodeInput(text) };
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'This could not be decoded.' };
    }
  }, [text]);
  const ok = 'ok' in result ? result.ok : null;
  const [url, setUrl] = useState('');
  const [dims, setDims] = useState('');

  useEffect(() => {
    setDims('');
    if (!ok) return setUrl('');
    const u = URL.createObjectURL(ok.blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [ok]);

  const ext = ok ? exts[ok.mime] ?? 'img' : '';

  return (
    <div className="stack">
      <Field label="Base64 or data URL" hint="Paste a data URL, raw Base64, or a CSS or HTML snippet that contains one.">
        <textarea className="textarea code" value={text} onChange={(e) => setText(e.target.value)} rows={8} placeholder="data:image/png;base64,iVBORw0KGgo…" spellCheck={false} />
      </Field>
      {'error' in result && result.error && <Notice tone="error">{result.error}</Notice>}
      {ok && (
        <>
          <div className="preview">
            {url && (
              <img
                src={url}
                alt="Decoded"
                onLoad={(e) => setDims(`${e.currentTarget.naturalWidth} × ${e.currentTarget.naturalHeight} px`)}
                onError={() => setDims('No preview')}
              />
            )}
          </div>
          <Stats>
            <Stat label="Type" value={ext.toUpperCase()} />
            <Stat label="Size" value={formatBytes(ok.blob.size)} />
            <Stat label="Dimensions" value={dims || '…'} />
          </Stats>
          <Actions>
            <button className="btn" onClick={() => downloadBlob(ok.blob, `decoded-image.${ext}`)}>
              Download image
            </button>
            <button className="btn ghost" onClick={() => setText('')}>
              Clear
            </button>
          </Actions>
        </>
      )}
    </div>
  );
}

export default function ImageToBase64() {
  const [mode, setMode] = useState<Mode>('encode');
  return (
    <div className="stack">
      <Segmented
        label="Direction"
        value={mode}
        onChange={setMode}
        options={[
          { value: 'encode', label: 'Image to Base64' },
          { value: 'decode', label: 'Base64 to image' },
        ]}
      />
      {mode === 'encode' ? <Encode /> : <Decode />}
    </div>
  );
}

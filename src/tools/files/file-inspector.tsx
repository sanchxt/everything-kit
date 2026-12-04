import { useEffect, useState } from 'react';
import { Actions, Busy, Dropzone, KeyValue, Notice, Stat, Stats, formatBytes } from '../../components/ui';
import { extOf } from '../../lib/files';
import { HEAD_BYTES, detect, entropy, hexDump, knownBinaryExt, refineZip, type Detected } from '../../lib/magic';
import { blobReader, readZipDirectory } from '../../lib/zip';
import '../../styles/files.css';

interface Report {
  type: Detected;
  head: Uint8Array;
  entropy: number;
  sampled: boolean;
}

const aliases: Record<string, string> = {
  'image/jpg': 'image/jpeg',
  'image/pjpeg': 'image/jpeg',
  'image/x-png': 'image/png',
  'audio/x-wav': 'audio/wav',
  'audio/wave': 'audio/wav',
  'audio/mp3': 'audio/mpeg',
  'audio/x-flac': 'audio/flac',
  'application/x-zip-compressed': 'application/zip',
  'application/x-gzip': 'application/gzip',
  'application/x-rar-compressed': 'application/vnd.rar',
  'application/x-msdownload': 'application/vnd.microsoft.portable-executable',
  'text/xml': 'application/xml',
  'image/svg': 'image/svg+xml',
  'application/x-sqlite3': 'application/vnd.sqlite3',
  'font/x-woff': 'font/woff',
  'application/font-woff': 'font/woff',
  'application/x-font-ttf': 'font/ttf',
  'image/vnd.microsoft.icon': 'image/x-icon',
};
const norm = (m: string) => aliases[m.toLowerCase()] ?? m.toLowerCase();

const WHOLE = 8 * 1024 * 1024;
const CHUNKS = 64;
const CHUNK = 64 * 1024;

async function measureEntropy(file: File) {
  if (file.size <= WHOLE) return { value: entropy(new Uint8Array(await file.arrayBuffer())), sampled: false };
  const sample = new Uint8Array(CHUNKS * CHUNK);
  const step = (file.size - CHUNK) / (CHUNKS - 1);
  for (let i = 0; i < CHUNKS; i++) {
    const start = Math.floor(i * step);
    sample.set(new Uint8Array(await file.slice(start, start + CHUNK).arrayBuffer()), i * CHUNK);
  }
  return { value: entropy(sample), sampled: true };
}

async function inspect(file: File): Promise<Report> {
  const head = new Uint8Array(await file.slice(0, HEAD_BYTES).arrayBuffer());
  let type = detect(head);
  if (type.mime === 'application/zip' || type.label === 'ZIP archive') {
    const names = await readZipDirectory(blobReader(file), file.size)
      .then((entries) => entries.map((e) => e.name))
      .catch(() => null);
    type = refineZip(head, names);
  }
  const e = await measureEntropy(file);
  return { type, head, entropy: e.value, sampled: e.sampled };
}

function entropyNote(h: number, kind: Detected['kind']) {
  if (h > 7.9) return 'Very high. Typical of compressed or encrypted data.';
  if (h > 7.2) return 'High. Mostly compressed data, such as images, audio or archives.';
  if (h > 5.5) return kind === 'text' ? 'Mixed. Text with many different characters.' : 'Mixed. Typical of programs and structured binary data.';
  if (h > 3) return 'Low. Typical of text or simple data.';
  return 'Very low. Lots of repeated bytes.';
}

export default function FileInspector() {
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState('');
  const [more, setMore] = useState(false);

  useEffect(() => {
    if (!file) return;
    let stale = false;
    setReport(null);
    setError('');
    setMore(false);
    inspect(file)
      .then((r) => !stale && setReport(r))
      .catch(() => !stale && setError('This file could not be read.'));
    return () => {
      stale = true;
    };
  }, [file]);

  if (!file) return <Dropzone label="Drop any file here, or click to choose" hint="Only the bytes needed are read, on this device" onFiles={(f) => setFile(f[0])} />;

  const reset = (
    <Actions>
      <button className="btn ghost" onClick={() => setFile(null)}>
        Choose another file
      </button>
    </Actions>
  );

  if (!report)
    return (
      <div className="stack">
        {error ? <Notice tone="error">{error}</Notice> : <Busy>Reading {file.name}…</Busy>}
        {reset}
      </div>
    );

  const { type } = report;
  const ext = extOf(file.name);
  const extOk =
    type.kind === 'empty' || type.kind === 'unknown'
      ? true
      : type.kind === 'text' && !type.exts.length
        ? !knownBinaryExt(ext)
        : type.exts.includes(ext);
  const browserMime = file.type;
  const mimeOk = !browserMime || !type.mime || norm(browserMime) === norm(type.mime) || (type.kind === 'text' && browserMime.startsWith('text/'));
  const shown = report.head.subarray(0, more ? 4096 : 512);
  const expected = type.exts.filter(Boolean).map((e) => `.${e}`);

  return (
    <div className="stack">
      <div className="inspect-type">
        <span className="result-label">Real type</span>
        <span className="result">{type.label}</span>
        {type.mime && <span className="mono small muted">{type.mime}</span>}
      </div>

      {!extOk && (
        <Notice tone="error">
          The extension {ext ? <b>.{ext}</b> : '(none)'} does not match the contents.
          {expected.length ? ` Files like this usually end in ${expected.slice(0, 4).join(', ')}.` : type.kind === 'text' ? ' The contents are plain text.' : ''}
        </Notice>
      )}

      <Stats>
        <Stat label="Size" value={formatBytes(file.size)} />
        <Stat label="Entropy, bits per byte" value={report.entropy.toFixed(2)} />
        <Stat label="Extension" value={ext ? `.${ext}` : 'none'} />
      </Stats>

      <KeyValue
        rows={[
          ['File name', file.name],
          ['Size in bytes', file.size.toLocaleString()],
          ['Last modified', file.lastModified ? new Date(file.lastModified).toLocaleString() : 'Unknown'],
          ['Detected type', type.label],
          ['Detected MIME', type.mime || '—'],
          ['Browser MIME', browserMime ? `${browserMime}${mimeOk ? '' : ' (differs, guessed from the extension)'}` : 'none (unknown extension)'],
          ['Extension check', extOk ? 'Matches' : 'Mismatch'],
          ...type.details.map((d, i): [string, string] => [i === 0 ? 'Details' : '', d]),
          ['Entropy', `${report.entropy.toFixed(3)} · ${entropyNote(report.entropy, type.kind)}${report.sampled ? ' Estimated from samples across the file.' : ''}`],
        ]}
      />

      <div className="stack tight">
        <div className="row">
          <span className="result-label">First {shown.length.toLocaleString()} bytes</span>
          {report.head.length > 512 && (
            <button className="linkish" onClick={() => setMore((m) => !m)}>
              {more ? 'Show less' : 'Show more (4 KB)'}
            </button>
          )}
        </div>
        {shown.length ? <pre className="code-view hexview">{hexDump(shown)}</pre> : <p className="small muted">The file is empty.</p>}
      </div>

      {reset}
    </div>
  );
}

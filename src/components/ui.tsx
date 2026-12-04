import { useEffect, useRef, useState, type ReactNode } from 'react';
import { matchesAccept } from '../lib/files';
import { takeHandoff } from '../lib/storage';

export function Field({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

export function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="stat">
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
}

export function Stats({ children }: { children: ReactNode }) {
  return <div className="stats">{children}</div>;
}

export function CopyButton({ text, label = 'Copy', className = 'btn ghost' }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={className}
      disabled={!text}
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1200);
      }}
    >
      {done ? 'Copied' : label}
    </button>
  );
}

export function Dropzone({
  accept,
  multiple,
  label,
  hint,
  compact,
  onFiles,
}: {
  accept?: string;
  multiple?: boolean;
  label?: string;
  hint?: string;
  compact?: boolean;
  onFiles: (files: File[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const cb = useRef(onFiles);
  cb.current = onFiles;

  const give = (list: File[]) => {
    const ok = list.filter((f) => matchesAccept(f, accept));
    if (ok.length) cb.current(multiple ? ok : ok.slice(0, 1));
  };

  useEffect(() => {
    const files = takeHandoff();
    if (files) give(files);
  }, []);

  return (
    <div
      className={`dropzone${over ? ' over' : ''}${compact ? ' compact' : ''}`}
      role="button"
      tabIndex={0}
      onClick={() => input.current?.click()}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && input.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        give(Array.from(e.dataTransfer.files));
      }}
    >
      <b>{label ?? (multiple ? 'Drop files here, or click to choose' : 'Drop a file here, or click to choose')}</b>
      {hint && <span>{hint}</span>}
      <input
        ref={input}
        type="file"
        hidden
        accept={accept}
        multiple={multiple}
        onChange={(e) => {
          give(Array.from(e.target.files ?? []));
          e.target.value = '';
        }}
      />
    </div>
  );
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: readonly (T | { value: T; label: ReactNode })[];
  onChange: (v: T) => void;
  label?: string;
}) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map((o) => {
        const v = typeof o === 'object' ? o.value : o;
        const l = typeof o === 'object' ? o.label : String(o);
        return (
          <button key={String(v)} type="button" role="radio" aria-checked={v === value} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>
            {l}
          </button>
        );
      })}
    </div>
  );
}

export function Check({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {children}
    </label>
  );
}

export function Range({
  label,
  value,
  min,
  max,
  step = 1,
  suffix = '',
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (v: number) => void;
}) {
  return (
    <Field label={`${label}: ${value}${suffix}`}>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} />
    </Field>
  );
}

export function Actions({ children }: { children: ReactNode }) {
  return <div className="actions">{children}</div>;
}

export function Notice({ children, tone }: { children: ReactNode; tone?: 'error' }) {
  return <p className={tone === 'error' ? 'notice error' : 'notice'}>{children}</p>;
}

export function Busy({ children = 'Working…' }: { children?: ReactNode }) {
  return <p className="busy">{children}</p>;
}

export function Progress({ value, label }: { value: number; label?: string }) {
  return (
    <div className="progress" role="progressbar" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <i style={{ width: `${Math.min(100, Math.max(0, value * 100))}%` }} />
      {label && <span>{label}</span>}
    </div>
  );
}

export function FileList({
  files,
  onChange,
  render,
}: {
  files: File[];
  onChange: (files: File[]) => void;
  render?: (file: File, index: number) => ReactNode;
}) {
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= files.length) return;
    const next = files.slice();
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  return (
    <ol className="filelist">
      {files.map((f, i) => (
        <li key={`${f.name}-${f.size}-${f.lastModified}-${i}`}>
          <span className="idx">{String(i + 1).padStart(2, '0')}</span>
          <span className="name">{render ? render(f, i) : f.name}</span>
          <span className="size">{formatBytes(f.size)}</span>
          <span className="ops">
            <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up">↑</button>
            <button type="button" onClick={() => move(i, 1)} disabled={i === files.length - 1} aria-label="Move down">↓</button>
            <button type="button" onClick={() => onChange(files.filter((_, k) => k !== i))} aria-label="Remove">×</button>
          </span>
        </li>
      ))}
    </ol>
  );
}

export function Output({
  value,
  label = 'Result',
  filename,
  mime = 'text/plain',
  rows,
  code = true,
}: {
  value: string;
  label?: string;
  filename?: string;
  mime?: string;
  rows?: number;
  code?: boolean;
}) {
  return (
    <div className="stack tight">
      <Field label={label}>
        <textarea className={`textarea${code ? ' code' : ''}`} value={value} readOnly rows={rows} />
      </Field>
      <Actions>
        <CopyButton text={value} label="Copy" />
        {filename && (
          <button className="btn ghost" disabled={!value} onClick={() => downloadBlob(new Blob([value], { type: mime }), filename)}>
            Download
          </button>
        )}
      </Actions>
    </div>
  );
}

export function KeyValue({ rows }: { rows: [ReactNode, ReactNode][] }) {
  return (
    <table className="table">
      <tbody>
        {rows.map(([k, v], i) => (
          <tr key={i}>
            <td>{k}</td>
            <td>{v}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function useObjectUrl(blob: Blob | null | undefined) {
  const [url, setUrl] = useState<string>('');
  useEffect(() => {
    if (!blob) return setUrl('');
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  const units = ['KB', 'MB', 'GB'];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v < 10 ? 2 : 1)} ${units[i]}`;
}

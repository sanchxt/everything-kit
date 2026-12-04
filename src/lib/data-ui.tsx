import { useCallback, useEffect, useRef, useState } from 'react';
import { Actions, Dropzone, Field, Notice, formatBytes } from '../components/ui';
import { baseName } from './files';

export const LARGE_TEXT = 1024 * 1024;

export function lineInfo(text: string, line: number) {
  const lines = text.split('\n');
  return { lines, current: (lines[line - 1] ?? '').replace(/\r$/, ''), prev: line > 1 ? (lines[line - 2] ?? '').replace(/\r$/, '') : null };
}

export function ErrorCaret({ text, line, column }: { text: string; line: number; column: number }) {
  const { current, prev } = lineInfo(text, line);
  const width = 100;
  const start = column > width - 10 ? column - Math.floor(width / 2) : 0;
  const shown = (start > 0 ? '…' : '') + current.slice(start, start + width) + (start + width < current.length ? '…' : '');
  const pad = String(line).length + 1;
  const ln = (n: number | string) => String(n).padStart(pad, ' ') + ' | ';
  const caret = (start > 0 ? ' ' : '') + current.slice(start, Math.max(start, column - 1)).replace(/[^\t]/g, ' ') + '^';
  return (
    <pre className="dk-caret" aria-label={`Line ${line}, column ${column}`}>
      {prev !== null && prev.length < 200 && (
        <>
          <span className="ln">{ln(line - 1)}</span>
          {prev}
          {'\n'}
        </>
      )}
      <span className="ln">{ln(line)}</span>
      {shown}
      {'\n'}
      <span className="ln">{ln('')}</span>
      <span className="c">{caret}</span>
    </pre>
  );
}

export function offsetToLineCol(text: string, offset: number) {
  let line = 1;
  let last = -1;
  for (let i = text.indexOf('\n'); i >= 0 && i < offset; i = text.indexOf('\n', i + 1)) {
    line++;
    last = i;
  }
  return { line, column: offset - last };
}

export function SourceBox({
  label,
  value,
  onChange,
  accept,
  fileLabel,
  placeholder,
  minHeight = 300,
  onName,
}: {
  label: string;
  value: string;
  onChange: (text: string) => void;
  accept: string;
  fileLabel: string;
  placeholder?: string;
  minHeight?: number;
  onName?: (name: string) => void;
}) {
  const [error, setError] = useState('');
  const [file, setFile] = useState<{ name: string; size: number } | null>(null);
  const load = async (f: File) => {
    setError('');
    try {
      const text = await f.text();
      onChange(text);
      onName?.(baseName(f.name) || 'data');
      setFile(text.length > LARGE_TEXT ? { name: f.name, size: f.size } : null);
    } catch {
      setError('This file could not be read.');
    }
  };
  return (
    <div className="stack tight">
      {file ? (
        <div className="dk-loaded">
          <span>
            <b>{file.name}</b> <span className="muted">{formatBytes(file.size)}. Large files are not shown as text so the page stays fast.</span>
          </span>
          <Actions>
            <button type="button" className="btn ghost sm" onClick={() => setFile(null)}>Show text</button>
          </Actions>
        </div>
      ) : (
        <Field label={label}>
          <textarea className="textarea code" style={{ minHeight }} value={value} onChange={(e) => onChange(e.target.value)} spellCheck={false} placeholder={placeholder} />
        </Field>
      )}
      <Dropzone compact accept={accept} label={fileLabel} hint="Read in your browser, never uploaded" onFiles={(f) => load(f[0])} />
      <Actions>
        <button
          type="button"
          className="btn ghost sm"
          disabled={!value}
          onClick={() => {
            onChange('');
            setFile(null);
          }}
        >
          Clear
        </button>
      </Actions>
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}

export function useScrollBox<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [box, setBox] = useState({ top: 0, left: 0, height: 480, width: 800 });
  const observer = useRef<ResizeObserver | null>(null);
  const attach = useCallback((el: T | null) => {
    observer.current?.disconnect();
    ref.current = el;
    if (!el) return;
    const measure = () => setBox((b) => ({ ...b, height: el.clientHeight, width: el.clientWidth }));
    observer.current = new ResizeObserver(measure);
    observer.current.observe(el);
    measure();
  }, []);
  useEffect(() => () => observer.current?.disconnect(), []);
  const onScroll = useCallback(() => {
    const el = ref.current;
    if (el) setBox((b) => (b.top === el.scrollTop && b.left === el.scrollLeft ? b : { ...b, top: el.scrollTop, left: el.scrollLeft }));
  }, []);
  return { ref, attach, box, onScroll };
}

export function textBytes(s: string) {
  return new TextEncoder().encode(s).length;
}

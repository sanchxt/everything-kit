import { useDeferredValue, useMemo, useState } from 'react';
import { Actions, Check, CopyButton, Dropzone, Field, Notice, Segmented, Stat, Stats, downloadBlob, formatBytes } from '../../components/ui';
import { baseName } from '../../lib/files';
import { caretLines, jsonStats, parseJson, sortKeysDeep } from '../../lib/dev-json';
import '../../styles/dev.css';

type Indent = '2' | '4' | 'tab';
type Mode = 'format' | 'minify';

const sample = '{"name":"everything-kit","version":1,"tags":["json","format"],"owner":{"id":7,"active":true,"email":null}}';

export default function JsonFormatter() {
  const [text, setText] = useState(sample);
  const [indent, setIndent] = useState<Indent>('2');
  const [mode, setMode] = useState<Mode>('format');
  const [sort, setSort] = useState(false);
  const [name, setName] = useState('data');
  const [loadError, setLoadError] = useState('');
  const input = useDeferredValue(text);

  const result = useMemo(() => {
    if (!input.trim()) return null;
    const parsed = parseJson(input);
    if (!parsed.ok) return parsed;
    const value = sort ? sortKeysDeep(parsed.value) : parsed.value;
    const output = mode === 'minify' ? JSON.stringify(value) : JSON.stringify(value, null, indent === 'tab' ? '\t' : Number(indent));
    return { ok: true as const, output, stats: jsonStats(parsed.value) };
  }, [input, sort, mode, indent]);

  const load = async (f: File) => {
    setLoadError('');
    try {
      setText(await f.text());
      setName(baseName(f.name) || 'data');
    } catch {
      setLoadError('This file could not be read.');
    }
  };

  const output = result?.ok ? result.output : '';
  const bytes = (s: string) => new TextEncoder().encode(s).length;

  return (
    <div className="stack">
      <div className="row">
        <Segmented label="Output" value={mode} onChange={setMode} options={[{ value: 'format', label: 'Format' }, { value: 'minify', label: 'Minify' }]} />
        {mode === 'format' && <Segmented label="Indent" value={indent} onChange={setIndent} options={[{ value: '2', label: '2 spaces' }, { value: '4', label: '4 spaces' }, { value: 'tab', label: 'Tab' }]} />}
        <Check checked={sort} onChange={setSort}>Sort keys A to Z</Check>
      </div>

      <div className="split">
        <div className="stack tight">
          <Field label="JSON input">
            <textarea className="textarea code" style={{ minHeight: 360 }} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} placeholder='{"paste": "JSON here"}' />
          </Field>
          <Dropzone compact accept=".json,application/json,text/plain" label="Open a .json file" hint="Read in your browser, never uploaded" onFiles={(f) => load(f[0])} />
          <Actions>
            <button type="button" className="btn ghost sm" onClick={() => setText('')} disabled={!text}>Clear</button>
            {result?.ok && result.output !== text && (
              <button type="button" className="btn ghost sm" onClick={() => setText(result.output)}>Replace input with result</button>
            )}
          </Actions>
        </div>
        <div className="stack tight">
          <Field label={mode === 'minify' ? 'Minified' : 'Formatted'}>
            <textarea className="textarea code" style={{ minHeight: 360 }} value={output} readOnly spellCheck={false} />
          </Field>
          <Actions>
            <CopyButton text={output} />
            <button type="button" className="btn ghost" disabled={!output} onClick={() => downloadBlob(new Blob([output], { type: 'application/json' }), `${name}-${mode === 'minify' ? 'min' : 'formatted'}.json`)}>
              Download
            </button>
          </Actions>
        </div>
      </div>

      {loadError && <Notice tone="error">{loadError}</Notice>}

      {result && !result.ok && (
        <div className="stack tight">
          <Notice tone="error">
            Invalid JSON at line {result.problem.line}, column {result.problem.column}: {result.problem.message}.
          </Notice>
          <ErrorLine text={input} line={result.problem.line} problem={result.problem} />
        </div>
      )}

      {result?.ok && (
        <Stats>
          <Stat label="Valid" value="Yes" />
          <Stat label="Keys" value={result.stats.keys.toLocaleString()} />
          <Stat label="Depth" value={result.stats.depth} />
          <Stat label="Input size" value={formatBytes(bytes(input))} />
          <Stat label="Output size" value={formatBytes(bytes(result.output))} />
        </Stats>
      )}
    </div>
  );
}

function ErrorLine({ text, line, problem }: { text: string; line: number; problem: Parameters<typeof caretLines>[0] }) {
  const { text: shown, caret } = caretLines(problem);
  const lines = text.split('\n');
  const prev = line > 1 ? lines[line - 2].replace(/\r$/, '') : null;
  const w = String(line).length + 1;
  const pad = (n: number | string) => String(n).padStart(w, ' ') + ' | ';
  return (
    <pre className="dev-caret" aria-label={`Line ${line}`}>
      {prev !== null && prev.length < 200 && (
        <>
          <span className="ln">{pad(line - 1)}</span>
          {prev}
          {'\n'}
        </>
      )}
      <span className="ln">{pad(line)}</span>
      {shown}
      {'\n'}
      <span className="ln">{pad('')}</span>
      <span className="c">{caret}</span>
    </pre>
  );
}

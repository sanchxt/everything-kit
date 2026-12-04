import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Check, Field, Notice, Output, Stat, Stats } from '../../components/ui';
import RegexWorker from '../../lib/dev-regex-worker?worker';
import { MAX_MATCHES, type RegexJob, type RegexReply } from '../../lib/dev-regex-worker';
import '../../styles/dev.css';

const FLAGS = [
  { f: 'g', name: 'Global: find all matches' },
  { f: 'i', name: 'Ignore case' },
  { f: 'm', name: 'Multiline: ^ and $ match at line breaks' },
  { f: 's', name: 'Dot all: . matches line breaks' },
  { f: 'u', name: 'Unicode' },
  { f: 'y', name: 'Sticky: match only at the last index' },
] as const;

const TIME_LIMIT = 2000;

const sampleText = `Contact ana@example.com or support@kit.dev for help.
Old address: bob@mail.example.org (no longer read).`;

function groupNames(src: string) {
  const names: (string | null)[] = [];
  let inClass = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (ch === '\\') {
      i++;
      continue;
    }
    if (inClass) {
      if (ch === ']') inClass = false;
      continue;
    }
    if (ch === '[') inClass = true;
    else if (ch === '(') {
      if (src[i + 1] !== '?') names.push(null);
      else if (src[i + 2] === '<' && src[i + 3] !== '=' && src[i + 3] !== '!') {
        const end = src.indexOf('>', i + 3);
        names.push(end > 0 ? src.slice(i + 3, end) : null);
      }
    }
  }
  return names;
}

function cleanError(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  return msg.replace(/^Invalid regular expression: \/.*\/[a-z]*: /s, '').replace(/^SyntaxError: /, '').replace(/^invalid regexp? ?/i, '') || 'The pattern is not valid.';
}

export default function RegexTester() {
  const [pattern, setPattern] = useState('([\\w.+-]+)@(?<domain>[\\w-]+(?:\\.[\\w-]+)+)');
  const [flags, setFlags] = useState('g');
  const [text, setText] = useState(sampleText);
  const [replaceOn, setReplaceOn] = useState(false);
  const [replacement, setReplacement] = useState('$1 at $<domain>');
  const [res, setRes] = useState<{ reply: RegexReply; text: string } | null>(null);
  const [running, setRunning] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const worker = useRef<Worker | null>(null);
  const jobId = useRef(0);

  const syntaxError = useMemo(() => {
    if (!pattern) return '';
    try {
      new RegExp(pattern, flags);
      return '';
    } catch (e) {
      return cleanError(e);
    }
  }, [pattern, flags]);

  useEffect(
    () => () => {
      worker.current?.terminate();
      worker.current = null;
    },
    [],
  );

  useEffect(() => {
    if (!pattern || syntaxError) {
      setRes(null);
      setRunning(false);
      setTimedOut(false);
      return;
    }
    const id = ++jobId.current;
    let timer = 0;
    const delay = window.setTimeout(() => {
      if (!worker.current) worker.current = new RegexWorker();
      const w = worker.current;
      setRunning(true);
      w.onmessage = (e: MessageEvent<RegexReply>) => {
        if (e.data.id !== jobId.current) return;
        window.clearTimeout(timer);
        setRunning(false);
        setTimedOut(false);
        setRes({ reply: e.data, text });
      };
      timer = window.setTimeout(() => {
        if (id !== jobId.current) return;
        w.terminate();
        worker.current = null;
        setRunning(false);
        setTimedOut(true);
        setRes(null);
      }, TIME_LIMIT);
      const job: RegexJob = { id, pattern, flags, text, replacement: replaceOn ? replacement : null };
      w.postMessage(job);
    }, 120);
    return () => {
      window.clearTimeout(delay);
      window.clearTimeout(timer);
    };
  }, [pattern, flags, text, replaceOn, replacement, syntaxError]);

  const toggle = (f: string) => setFlags((cur) => (cur.includes(f) ? cur.replace(f, '') : FLAGS.map((x) => x.f).filter((x) => x === f || cur.includes(x)).join('')));

  const reply = res?.reply ?? null;
  const names = useMemo(() => groupNames(pattern), [pattern]);

  const highlighted = useMemo(() => {
    if (!res) return null;
    const { reply, text } = res;
    const out: ReactNode[] = [];
    let at = 0;
    reply.matches.forEach((m, i) => {
      if (m.index > at) out.push(text.slice(at, m.index));
      out.push(
        m.end === m.index ? (
          <mark key={i} className="empty" title={`Empty match at ${m.index}`} />
        ) : (
          <mark key={i} className={i % 2 ? 'alt' : undefined} title={`Match ${i + 1}`}>
            {text.slice(m.index, m.end)}
          </mark>
        ),
      );
      at = Math.max(at, m.end);
    });
    if (at < text.length) out.push(text.slice(at));
    return out;
  }, [res]);

  const groupCount = reply?.matches[0]?.groups.length ?? 0;

  return (
    <div className="stack">
      <div className="row">
        <Field label="Pattern">
          <input className="input code" value={pattern} onChange={(e) => setPattern(e.target.value)} spellCheck={false} autoComplete="off" placeholder="[a-z]+" aria-invalid={!!syntaxError} />
        </Field>
        <div className="field" style={{ flex: '0 0 auto' }}>
          <span>Flags</span>
          <div className="dev-flags" role="group" aria-label="Flags">
            {FLAGS.map(({ f, name }) => (
              <button key={f} type="button" title={name} aria-label={name} aria-pressed={flags.includes(f)} onClick={() => toggle(f)}>
                {f}
              </button>
            ))}
          </div>
        </div>
      </div>
      <p className="mono small muted">
        /{pattern}/{flags}
      </p>

      {syntaxError && <Notice tone="error">Invalid pattern: {syntaxError}</Notice>}
      {timedOut && (
        <Notice tone="error">
          Stopped after {TIME_LIMIT / 1000} seconds. This pattern backtracks too much on this text (often caused by nested repeats like <span className="mono">(a+)+</span>). Simplify it or shorten the text.
        </Notice>
      )}

      <Field label="Test text">
        <textarea className="textarea code" style={{ minHeight: 160 }} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
      </Field>

      <div className="stack tight">
        <span className="result-label">Matches highlighted{running ? ' (running…)' : ''}</span>
        <pre className="dev-hl" aria-live="polite">
          {highlighted ?? text}
          {!text && <span className="muted">Enter some text to test.</span>}
        </pre>
      </div>

      {reply && (
        <Stats>
          <Stat label="Matches" value={`${reply.matches.length}${reply.truncated ? '+' : ''}`} />
          <Stat label="Groups" value={groupCount} />
          <Stat label="Text length" value={text.length.toLocaleString()} />
        </Stats>
      )}
      {reply?.truncated && <Notice>Showing the first {MAX_MATCHES.toLocaleString()} matches only.</Notice>}

      <div className="stack tight">
        <Check checked={replaceOn} onChange={setReplaceOn}>Replace mode</Check>
        {replaceOn && (
          <>
            <Field label="Replace with" hint="Use $1, $2 for groups, $<name> for named groups, $& for the whole match.">
              <input className="input code" value={replacement} onChange={(e) => setReplacement(e.target.value)} spellCheck={false} />
            </Field>
            <Output value={reply?.output ?? ''} label="Result" rows={6} />
          </>
        )}
      </div>

      {reply && reply.matches.length > 0 && (
        <div className="scroll-x">
          <table className="dev-table">
            <thead>
              <tr>
                <th className="num">#</th>
                <th>Position</th>
                <th>Match</th>
                <th>Groups</th>
              </tr>
            </thead>
            <tbody>
              {reply.matches.map((m, i) => (
                <tr key={i}>
                  <td className="num">{i + 1}</td>
                  <td className="num">
                    {m.index}–{m.end}
                  </td>
                  <td>{m.value === '' ? <span className="muted">(empty)</span> : m.value}</td>
                  <td>
                    {m.groups.length === 0 && <span className="muted">none</span>}
                    {m.groups.map((g, j) => (
                      <div key={j} className="group">
                        <span className="muted">
                          {j + 1}
                          {names[j] ? ` ${names[j]}` : ''}:{' '}
                        </span>
                        {g === null ? <span className="muted">(no match)</span> : g === '' ? <span className="muted">(empty)</span> : g}
                      </div>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {reply && reply.matches.length === 0 && !timedOut && <Notice>No matches.</Notice>}
    </div>
  );
}

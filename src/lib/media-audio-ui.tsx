import { useCallback, useEffect, useRef, useState } from 'react';
import { Field, Progress, Segmented, Stat, Stats, downloadBlob, formatBytes, useObjectUrl } from '../components/ui';
import { Cancelled, FORMATS, FORMAT_ORDER, codecName, encodableFormats, formatTime, parseTime, probeAudio, type AudioInfo, type FormatId } from './media-audio';

export function useEncodable() {
  const [set, setSet] = useState<Set<FormatId> | null>(null);
  useEffect(() => {
    let live = true;
    encodableFormats()
      .then((s) => live && setSet(s))
      .catch(() => live && setSet(new Set<FormatId>(['wav'])));
    return () => {
      live = false;
    };
  }, []);
  return set;
}

export function useProbe(file: File | null) {
  const [state, setState] = useState<{ info: AudioInfo | null; error: string }>({ info: null, error: '' });
  useEffect(() => {
    setState({ info: null, error: '' });
    if (!file) return;
    let live = true;
    probeAudio(file)
      .then((info) => live && setState({ info, error: '' }))
      .catch((e) => live && setState({ info: null, error: e instanceof Error ? e.message : 'This file could not be read.' }));
    return () => {
      live = false;
    };
  }, [file]);
  return state;
}

export function AudioFacts({ info, size }: { info: AudioInfo; size: number }) {
  return (
    <Stats>
      <Stat label="Duration" value={formatTime(info.duration)} />
      <Stat label="Sample rate" value={info.sampleRate ? `${(info.sampleRate / 1000).toFixed(info.sampleRate % 1000 ? 1 : 0)} kHz` : '–'} />
      <Stat label="Channels" value={info.channels === 1 ? 'Mono' : info.channels === 2 ? 'Stereo' : info.channels || '–'} />
      <Stat label="Codec" value={codecName(info.codec)} />
      <Stat label="Size" value={formatBytes(size)} />
    </Stats>
  );
}

export function FormatField({
  value,
  onChange,
  encodable,
  only,
  label = 'Format',
}: {
  value: FormatId;
  onChange: (f: FormatId) => void;
  encodable: Set<FormatId>;
  only?: FormatId[];
  label?: string;
}) {
  const ids = FORMAT_ORDER.filter((id) => encodable.has(id) && (!only || only.includes(id)));
  return (
    <Field label={label}>
      <Segmented label={label} value={value} onChange={onChange} options={ids.map((id) => ({ value: id, label: FORMATS[id].label }))} />
    </Field>
  );
}

export function BitrateField({ format, value, onChange }: { format: FormatId; value: number; onChange: (v: number) => void }) {
  const list = FORMATS[format].bitrates;
  if (!list.length) return null;
  return (
    <Field label="Bitrate">
      <select className="select" value={value} onChange={(e) => onChange(+e.target.value)}>
        {list.map((b) => (
          <option key={b} value={b}>
            {b} kbps
          </option>
        ))}
      </select>
    </Field>
  );
}

export function TimeField({ label, value, min, max, onCommit }: { label: string; value: number; min: number; max: number; onCommit: (v: number) => void }) {
  const [draft, setDraft] = useState(formatTime(value));
  const [bad, setBad] = useState(false);
  useEffect(() => {
    setDraft(formatTime(value));
    setBad(false);
  }, [value]);
  const commit = () => {
    const v = parseTime(draft);
    if (v === null) {
      setBad(true);
      return;
    }
    const c = Math.min(max, Math.max(min, v));
    setBad(false);
    setDraft(formatTime(c));
    if (Math.abs(c - value) > 1e-6) onCommit(c);
  };
  return (
    <Field label={label} hint={bad ? 'Use m:ss.00 or seconds' : undefined}>
      <input
        className="input code"
        inputMode="decimal"
        value={draft}
        aria-invalid={bad}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
      />
    </Field>
  );
}

export function useJob() {
  const [progress, setProgress] = useState<number | null>(null);
  const [label, setLabel] = useState('');
  const [error, setError] = useState('');
  const ctrl = useRef<AbortController | null>(null);

  useEffect(() => () => ctrl.current?.abort(), []);

  const run = useCallback(async (work: (signal: AbortSignal, report: (p: number, label?: string) => void) => Promise<void>) => {
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setError('');
    setProgress(0);
    setLabel('');
    try {
      await work(c.signal, (p, l) => {
        if (c.signal.aborted) return;
        setProgress(p);
        if (l !== undefined) setLabel(l);
      });
    } catch (e) {
      if (!(e instanceof Cancelled) && !c.signal.aborted) setError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      if (ctrl.current === c) {
        ctrl.current = null;
        setProgress(null);
      }
    }
  }, []);

  const cancel = useCallback(() => {
    ctrl.current?.abort();
    ctrl.current = null;
    setProgress(null);
  }, []);

  return { run, cancel, busy: progress !== null, progress: progress ?? 0, label, error, setError };
}

export function JobProgress({ job }: { job: ReturnType<typeof useJob> }) {
  if (!job.busy) return null;
  return (
    <div className="aud-progress">
      <Progress value={job.progress} label={`${job.label ? `${job.label} · ` : ''}${Math.round(job.progress * 100)}%`} />
      <button type="button" className="btn ghost sm" onClick={job.cancel}>
        Cancel
      </button>
    </div>
  );
}

export function AudioResult({ blob, name, sourceSize }: { blob: Blob; name: string; sourceSize?: number }) {
  const url = useObjectUrl(blob);
  const [dur, setDur] = useState<number | null>(null);
  useEffect(() => {
    setDur(null);
    let live = true;
    probeAudio(blob)
      .then((i) => live && setDur(i.duration))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [blob]);
  return (
    <div className="stack tight aud-result">
      <div className="result-label">Result</div>
      {url && <audio className="aud-player" controls src={url} aria-label="Preview of the result" />}
      <Stats>
        <Stat label="Output size" value={formatBytes(blob.size)} />
        <Stat label="Duration" value={dur === null ? '…' : formatTime(dur)} />
        {sourceSize ? <Stat label="Of original" value={`${Math.round((blob.size / sourceSize) * 100)}%`} /> : null}
      </Stats>
      <div className="actions">
        <button type="button" className="btn" onClick={() => downloadBlob(blob, name)}>
          Download {name.split('.').pop()?.toUpperCase()}
        </button>
        <span className="muted small aud-name">{name}</span>
      </div>
    </div>
  );
}

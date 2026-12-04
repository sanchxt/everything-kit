import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { Actions, Dropzone, Field, Notice, Progress, Stat, Stats, downloadBlob, formatBytes, useObjectUrl } from '../components/ui';
import { filmstrip } from './media-video-frames';
import {
  Canceled,
  fmtLength,
  fmtTime,
  hasWebCodecs,
  openSession,
  parseTime,
  percentChange,
  pickTarget,
  probe,
  probeBlob,
  type Ctl,
  type Session,
  type Target,
  type VideoInfo,
} from './media-video';
import '../styles/media.css';

export const videoAccept = 'video/*,.mp4,.webm,.mov,.mkv,.m4v';

export type VideoCtx = { file: File; info: VideoInfo; session: Session; reset: () => void };

export function VideoTool({ children, hint }: { children: (ctx: VideoCtx) => ReactNode; hint?: string }) {
  const [file, setFile] = useState<File | null>(null);
  const [state, setState] = useState<{ info: VideoInfo; session: Session } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setState(null);
    setError('');
    if (!file) return;
    let stale = false;
    let session: Session | null = null;
    openSession(file)
      .then(async (s) => {
        session = s;
        if (stale) return s.input.dispose();
        const info = await probe(s, file.size);
        if (!stale) setState({ info, session: s });
      })
      .catch((e: Error) => !stale && setError(e.message));
    return () => {
      stale = true;
      session?.input.dispose();
    };
  }, [file]);

  if (!hasWebCodecs())
    return (
      <Notice tone="error">
        This tool needs WebCodecs, which this browser does not have. Open it in a recent version of Chrome, Edge, Firefox or Safari.
      </Notice>
    );

  if (!file) return <Dropzone accept={videoAccept} hint={hint ?? 'MP4, WebM, MOV or MKV. The video stays on your device.'} onFiles={(f) => setFile(f[0])} />;

  const again = (
    <Actions>
      <button className="btn ghost" onClick={() => setFile(null)}>
        Choose another video
      </button>
    </Actions>
  );

  if (error)
    return (
      <div className="stack">
        <Notice tone="error">{error}</Notice>
        {again}
      </div>
    );
  if (!state) return <p className="busy">Reading video</p>;
  if (!state.info.canDecode)
    return (
      <div className="stack">
        <Notice tone="error">This browser cannot decode the {state.info.videoCodec} video in this file. Try another browser, or a file saved as H.264 or VP9.</Notice>
        {again}
      </div>
    );
  return <>{children({ file, info: state.info, session: state.session, reset: () => setFile(null) })}</>;
}

export function InfoStats({ file, info }: { file: File; info: VideoInfo }) {
  return (
    <Stats>
      <Stat label="Duration" value={fmtLength(info.duration)} />
      <Stat label="Resolution" value={`${info.width} × ${info.height}`} />
      <Stat label={`${info.formatName} · ${Math.round(info.fps * 100) / 100} fps`} value={info.hasAudio ? `${info.videoCodec} + ${info.audioCodec}` : `${info.videoCodec}, no sound`} />
      <Stat label="Size" value={formatBytes(file.size)} />
    </Stats>
  );
}

export type Player = ReturnType<typeof usePlayer>;

export function usePlayer() {
  const [el, setEl] = useState<HTMLVideoElement | null>(null);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [broken, setBroken] = useState(false);
  const stopAt = useRef<number | null>(null);

  useEffect(() => {
    if (!el) return;
    let raf = 0;
    const tick = () => {
      if (stopAt.current !== null && el.currentTime >= stopAt.current) {
        el.pause();
        el.currentTime = stopAt.current;
        stopAt.current = null;
      }
      setTime(el.currentTime);
      if (!el.paused) raf = requestAnimationFrame(tick);
    };
    const onPlay = () => {
      setPlaying(true);
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(tick);
    };
    const onPause = () => {
      setPlaying(false);
      cancelAnimationFrame(raf);
      setTime(el.currentTime);
    };
    const onSeek = () => setTime(el.currentTime);
    const onError = () => setBroken(true);
    el.addEventListener('play', onPlay);
    el.addEventListener('pause', onPause);
    el.addEventListener('seeked', onSeek);
    el.addEventListener('timeupdate', onSeek);
    el.addEventListener('error', onError);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener('play', onPlay);
      el.removeEventListener('pause', onPause);
      el.removeEventListener('seeked', onSeek);
      el.removeEventListener('timeupdate', onSeek);
      el.removeEventListener('error', onError);
    };
  }, [el]);

  const seek = (t: number) => {
    setTime(t);
    if (el) el.currentTime = t;
  };
  const playRange = (a: number, b: number) => {
    if (!el) return;
    stopAt.current = b;
    el.currentTime = a;
    void el.play();
  };
  const toggle = () => {
    if (!el) return;
    stopAt.current = null;
    if (el.paused) void el.play();
    else el.pause();
  };
  return { ref: setEl, el, time, playing, broken, seek, playRange, toggle };
}

export function PlayerView({ file, player, controls = true, children }: { file: Blob; player: Player; controls?: boolean; children?: ReactNode }) {
  const url = useObjectUrl(file);
  return (
    <div className="stack tight">
      <div className="mv-stage">
        <div className="mv-frame">
          <video ref={player.ref} src={url || undefined} controls={controls} playsInline preload="auto" className="mv-video" />
          {children}
        </div>
      </div>
      {player.broken && <Notice>This browser cannot play this file for preview. The tool can still work on it.</Notice>}
    </div>
  );
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function useStrip(session: Session, duration: number) {
  const [frames, setFrames] = useState<string[]>([]);
  useEffect(() => {
    let stale = false;
    const count = window.innerWidth < 640 ? 6 : 10;
    filmstrip(session, duration, count, 60, () => stale)
      .then((f) => !stale && setFrames(f))
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, [session, duration]);
  return frames;
}

export function Timeline({
  session,
  duration,
  player,
  range,
  onRange,
  step,
  maxLength,
}: {
  session: Session;
  duration: number;
  player: Player;
  range?: [number, number];
  onRange?: (r: [number, number]) => void;
  step: number;
  maxLength?: number;
}) {
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<{ what: 'start' | 'end' | 'seek'; id: number } | null>(null);
  const strip = useStrip(session, duration);
  const minLen = Math.min(duration, Math.max(step, 0.05));

  const setStart = (t: number) => {
    if (!range || !onRange) return;
    const s = clamp(t, 0, range[1] - minLen);
    const e = maxLength && range[1] - s > maxLength ? s + maxLength : range[1];
    onRange([s, e]);
    player.seek(s);
  };
  const setEnd = (t: number) => {
    if (!range || !onRange) return;
    const e = clamp(t, range[0] + minLen, duration);
    const s = maxLength && e - range[0] > maxLength ? e - maxLength : range[0];
    onRange([s, e]);
    player.seek(Math.max(s, e - step));
  };

  const at = (x: number) => {
    const r = track.current!.getBoundingClientRect();
    return clamp((x - r.left) / r.width, 0, 1) * duration;
  };

  const down = (what: 'start' | 'end' | 'seek') => (e: PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    track.current!.setPointerCapture(e.pointerId);
    drag.current = { what, id: e.pointerId };
    if (what === 'seek') player.seek(at(e.clientX));
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const t = at(e.clientX);
    if (d.what === 'seek') player.seek(t);
    else if (d.what === 'start') setStart(t);
    else setEnd(t);
  };
  const up = (e: PointerEvent) => {
    if (drag.current?.id === e.pointerId) drag.current = null;
  };

  const keys = (get: () => number, set: (t: number) => void) => (e: KeyboardEvent) => {
    const by = e.shiftKey ? 1 : step;
    const next = { ArrowLeft: get() - by, ArrowDown: get() - by, ArrowRight: get() + by, ArrowUp: get() + by, Home: 0, End: duration }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    set(clamp(next, 0, duration));
  };

  const pct = (t: number) => `${(t / duration) * 100}%`;

  return (
    <div className="mv-timeline">
      <div
        ref={track}
        className="mv-track"
        role="slider"
        tabIndex={0}
        aria-label="Playhead"
        aria-valuemin={0}
        aria-valuemax={duration}
        aria-valuenow={player.time}
        aria-valuetext={fmtTime(player.time)}
        onPointerDown={down('seek')}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={keys(() => player.time, player.seek)}
      >
        <div className="mv-strip" aria-hidden>
          {strip.map((src, i) => (src ? <img key={i} src={src} alt="" draggable={false} /> : <i key={i} />))}
        </div>
        {range && (
          <>
            <i className="mv-shade" style={{ left: 0, width: pct(range[0]) }} />
            <i className="mv-shade" style={{ left: pct(range[1]), right: 0 }} />
            <i className="mv-sel" style={{ left: pct(range[0]), width: pct(range[1] - range[0]) }} />
            <span
              className="mv-handle start"
              role="slider"
              tabIndex={0}
              aria-label="Start"
              aria-valuemin={0}
              aria-valuemax={duration}
              aria-valuenow={range[0]}
              aria-valuetext={fmtTime(range[0])}
              style={{ left: pct(range[0]) }}
              onPointerDown={down('start')}
              onKeyDown={keys(() => range[0], setStart)}
            />
            <span
              className="mv-handle end"
              role="slider"
              tabIndex={0}
              aria-label="End"
              aria-valuemin={0}
              aria-valuemax={duration}
              aria-valuenow={range[1]}
              aria-valuetext={fmtTime(range[1])}
              style={{ left: pct(range[1]) }}
              onPointerDown={down('end')}
              onKeyDown={keys(() => range[1], setEnd)}
            />
          </>
        )}
        <i className="mv-head" style={{ left: pct(clamp(player.time, 0, duration)) }} />
      </div>
      <div className="mv-scale">
        <span>{fmtTime(0)}</span>
        <span className="mv-now">{fmtTime(player.time)}</span>
        <span>{fmtTime(duration)}</span>
      </div>
    </div>
  );
}

export function TimeField({ label, value, onChange }: { label: string; value: number; onChange: (t: number) => void }) {
  const [draft, setDraft] = useState(fmtTime(value));
  const [bad, setBad] = useState(false);
  useEffect(() => {
    setDraft(fmtTime(value));
    setBad(false);
  }, [value]);
  const commit = () => {
    const t = parseTime(draft);
    if (Number.isNaN(t)) {
      setBad(true);
      return;
    }
    setBad(false);
    onChange(t);
    setDraft(fmtTime(value));
  };
  return (
    <Field label={label} hint={bad ? 'Use a time like 00:01:23.4 or 83.4' : undefined}>
      <input
        className="input code"
        inputMode="decimal"
        spellCheck={false}
        value={draft}
        aria-invalid={bad}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
      />
    </Field>
  );
}

export function RangeFields({
  range,
  onRange,
  duration,
  player,
  step,
  maxLength,
}: {
  range: [number, number];
  onRange: (r: [number, number]) => void;
  duration: number;
  player: Player;
  step: number;
  maxLength?: number;
}) {
  const minLen = Math.min(duration, Math.max(step, 0.05));
  const setStart = (t: number) => {
    const s = clamp(t, 0, Math.max(0, duration - minLen));
    let e = Math.max(range[1], s + minLen);
    if (maxLength && e - s > maxLength) e = s + maxLength;
    onRange([s, Math.min(e, duration)]);
  };
  const setEnd = (t: number) => {
    const e = clamp(t, minLen, duration);
    let s = Math.min(range[0], e - minLen);
    if (maxLength && e - s > maxLength) s = e - maxLength;
    onRange([Math.max(0, s), e]);
  };
  return (
    <div className="stack tight">
      <div className="mv-range">
        <div className="mv-range-col">
          <TimeField label="Start" value={range[0]} onChange={setStart} />
          <button type="button" className="btn ghost sm" onClick={() => setStart(player.time)}>
            Set to current time
          </button>
        </div>
        <div className="mv-range-col">
          <TimeField label="End" value={range[1]} onChange={setEnd} />
          <button type="button" className="btn ghost sm" onClick={() => setEnd(player.time)}>
            Set to current time
          </button>
        </div>
      </div>
      <div className="actions">
        <button type="button" className="btn ghost sm" onClick={() => (player.playing ? player.toggle() : player.playRange(range[0], range[1]))}>
          {player.playing ? 'Pause' : 'Play selection'}
        </button>
        <span className="small muted">
          Selected <b className="mono">{fmtLength(range[1] - range[0])}</b> of {fmtLength(duration)}
        </span>
      </div>
    </div>
  );
}

export function useJob() {
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');
  const ctrl = useRef<AbortController | null>(null);

  useEffect(() => () => ctrl.current?.abort(), []);

  const run = async <T,>(fn: (ctl: Ctl) => Promise<T>): Promise<T | null> => {
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setError('');
    setProgress(0);
    let last = 0;
    try {
      return await fn({
        signal: c.signal,
        progress: (p) => {
          const now = performance.now();
          if (now - last < 80 && p < 1) return;
          last = now;
          if (ctrl.current === c) setProgress(p);
        },
      });
    } catch (e) {
      if (!(e instanceof Canceled) && ctrl.current === c) setError(e instanceof Error ? e.message : 'Something went wrong.');
      return null;
    } finally {
      if (ctrl.current === c) {
        setProgress(null);
        ctrl.current = null;
      }
    }
  };
  const cancel = () => ctrl.current?.abort();
  return { busy: progress !== null, progress: progress ?? 0, error, run, cancel, setError };
}

export function JobBar({ job, label }: { job: ReturnType<typeof useJob>; label: string }) {
  if (!job.busy) return job.error ? <Notice tone="error">{job.error}</Notice> : null;
  return (
    <div className="mv-job">
      <Progress value={job.progress} label={`${label} ${Math.round(job.progress * 100)}%`} />
      <button type="button" className="btn ghost sm" onClick={job.cancel}>
        Cancel
      </button>
    </div>
  );
}

export function useTarget(info: VideoInfo, width: number, height: number) {
  const [target, setTarget] = useState<Target | null | undefined>(undefined);
  useEffect(() => {
    let stale = false;
    const t = setTimeout(() => {
      pickTarget(info.container, width, height)
        .then((r) => !stale && setTarget(r))
        .catch(() => !stale && setTarget(null));
    }, 150);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [info.container, width, height]);
  return target;
}

export function NoEncoder() {
  return <Notice tone="error">This browser cannot encode video in H.264, VP9, AV1 or VP8, so it cannot save the result. Try a recent Chrome or Edge.</Notice>;
}

export type Made = { blob: Blob; name: string; note?: string };

export function VideoResult({ made, source, offerOriginal }: { made: Made; source: File; offerOriginal?: boolean }) {
  const url = useObjectUrl(made.blob);
  const [info, setInfo] = useState<VideoInfo | null>(null);
  useEffect(() => {
    let stale = false;
    setInfo(null);
    probeBlob(made.blob)
      .then((i) => !stale && setInfo(i))
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, [made.blob]);
  const bigger = made.blob.size >= source.size;
  return (
    <div className="stack mv-result">
      <div className="result-label">Result</div>
      <div className="mv-stage">
        <video src={url || undefined} controls playsInline preload="metadata" className="mv-video" aria-label="Result preview" />
      </div>
      <Stats>
        <Stat label="Duration" value={info ? fmtLength(info.duration) : '…'} />
        <Stat label="Resolution" value={info ? `${info.width} × ${info.height}` : '…'} />
        <Stat label={info ? (info.hasAudio ? `${info.videoCodec} + ${info.audioCodec}` : `${info.videoCodec}, no sound`) : 'Codec'} value={formatBytes(made.blob.size)} />
        <Stat label={`vs ${formatBytes(source.size)} original`} value={percentChange(source.size, made.blob.size)} />
      </Stats>
      {made.note && <Notice>{made.note}</Notice>}
      {offerOriginal && bigger && <Notice tone="error">The new file is not smaller than the original. Keeping the original is the better choice here.</Notice>}
      <Actions>
        <button className="btn" onClick={() => downloadBlob(made.blob, made.name)}>
          Download {made.name.split('.').pop()?.toUpperCase()}
        </button>
        {offerOriginal && bigger && (
          <button className="btn ghost" onClick={() => downloadBlob(source, source.name)}>
            Download the original
          </button>
        )}
      </Actions>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Actions, Field, Notice, Range, Segmented, downloadBlob, formatBytes } from '../../components/ui';
import { baseName } from '../../lib/files';
import { zipBlobs } from '../../lib/image-kit';
import { fmtTime } from '../../lib/media-video';
import { grabFrames, type Frame } from '../../lib/media-video-frames';
import { InfoStats, JobBar, PlayerView, Timeline, VideoTool, useJob, usePlayer, type VideoCtx } from '../../lib/media-video-ui';

type Mode = 'current' | 'every' | 'count';
type Shot = Frame & { id: number; url: string; ext: string };

const formats = [
  { value: 'image/png', label: 'PNG', ext: 'png', lossy: false },
  { value: 'image/jpeg', label: 'JPG', ext: 'jpg', lossy: true },
  { value: 'image/webp', label: 'WebP', ext: 'webp', lossy: true },
] as const;
type Type = (typeof formats)[number]['value'];

const LIMIT = 500;
let nextId = 1;

function Frames({ file, info, session, reset }: VideoCtx) {
  const player = usePlayer();
  const job = useJob();
  const [mode, setMode] = useState<Mode>('current');
  const [every, setEvery] = useState(1);
  const [count, setCount] = useState(12);
  const [type, setType] = useState<Type>('image/png');
  const [quality, setQuality] = useState(90);
  const [shots, setShots] = useState<Shot[]>([]);
  const [zipping, setZipping] = useState(false);
  const fmt = formats.find((f) => f.value === type)!;
  const base = baseName(file.name);

  const live = useRef(shots);
  live.current = shots;
  useEffect(() => () => live.current.forEach((x) => URL.revokeObjectURL(x.url)), []);

  const times = (): number[] => {
    const end = Math.max(0, info.duration - 1 / info.fps / 2);
    if (mode === 'current') return [Math.min(player.time, end)];
    if (mode === 'every') {
      const step = Math.max(0.04, every);
      return Array.from({ length: Math.min(LIMIT, Math.floor(end / step) + 1) }, (_, i) => i * step);
    }
    const n = Math.max(1, Math.min(LIMIT, Math.round(count)));
    return Array.from({ length: n }, (_, i) => (n === 1 ? end / 2 : (i * end) / (n - 1)));
  };
  const planned = mode === 'current' ? 1 : times().length;
  const capped = mode === 'every' && Math.floor(info.duration / Math.max(0.04, every)) + 1 > LIMIT;

  const nameOf = (s: Shot) => `${base}-${fmtTime(s.time).replace(/:/g, '-')}.${s.ext}`;

  const go = async () => {
    if (mode !== 'current') {
      shots.forEach((s) => URL.revokeObjectURL(s.url));
      setShots([]);
    }
    await job.run((ctl) =>
      grabFrames(session, times(), type, quality / 100, ctl, (f) => setShots((list) => [...list, { ...f, id: nextId++, url: URL.createObjectURL(f.blob), ext: fmt.ext }])),
    );
  };

  const remove = (id: number) =>
    setShots((list) => {
      const s = list.find((x) => x.id === id);
      if (s) URL.revokeObjectURL(s.url);
      return list.filter((x) => x.id !== id);
    });

  const zipAll = async () => {
    setZipping(true);
    try {
      const zip = await zipBlobs(shots.map((s) => ({ name: nameOf(s), blob: s.blob })));
      downloadBlob(zip, `${base}-frames.zip`);
    } finally {
      setZipping(false);
    }
  };

  const total = shots.reduce((a, s) => a + s.blob.size, 0);

  return (
    <div className="stack">
      <InfoStats file={file} info={info} />
      <PlayerView file={file} player={player} />
      <Timeline session={session} duration={info.duration} player={player} step={1 / info.fps} />
      <Segmented
        label="Which frames"
        value={mode}
        onChange={setMode}
        options={[
          { value: 'current', label: 'Current frame' },
          { value: 'every', label: 'Every N seconds' },
          { value: 'count', label: 'N evenly spaced' },
        ]}
      />
      <div className="row">
        {mode === 'every' && (
          <Field label="Every (seconds)">
            <input className="input" type="number" min={0.1} step={0.5} value={every} onChange={(e) => setEvery(+e.target.value)} />
          </Field>
        )}
        {mode === 'count' && (
          <Field label="Number of frames">
            <input className="input" type="number" min={1} max={LIMIT} value={count} onChange={(e) => setCount(+e.target.value)} />
          </Field>
        )}
        <Field label="Format">
          <Segmented label="Image format" value={type} onChange={setType} options={formats.map((f) => ({ value: f.value, label: f.label }))} />
        </Field>
        {fmt.lossy && <Range label="Quality" value={quality} min={40} max={100} onChange={setQuality} />}
      </div>
      {mode === 'current' && <p className="small muted">Pause the video on the frame you want, or step with the arrow keys on the timeline. Each grab is added to the list below.</p>}
      {capped && <Notice>That would be more than {LIMIT} frames, so only the first {LIMIT} are saved.</Notice>}
      <JobBar job={job} label="Saving frames" />
      <Actions>
        <button className="btn" disabled={job.busy || (mode === 'every' && !(every > 0))} onClick={go}>
          {mode === 'current' ? `Grab frame at ${fmtTime(player.time)}` : `Extract ${planned} frames`}
        </button>
        <button className="btn ghost" onClick={reset} disabled={job.busy}>
          Choose another video
        </button>
      </Actions>
      {shots.length > 0 && (
        <div className="stack mv-result">
          <div className="actions">
            <span className="result-label">
              {shots.length} {shots.length === 1 ? 'frame' : 'frames'} · {formatBytes(total)} · {shots[0].width} × {shots[0].height}
            </span>
          </div>
          <div className="thumbs mv-frames">
            {shots.map((s) => (
              <div key={s.id} className="thumb">
                <div className="page">
                  <img src={s.url} alt={`Frame at ${fmtTime(s.time)}`} />
                </div>
                <div className="label">
                  <span>{fmtTime(s.time)}</span>
                  <span className="mv-ops">
                    <button type="button" onClick={() => downloadBlob(s.blob, nameOf(s))} aria-label={`Download frame at ${fmtTime(s.time)}`}>
                      Save
                    </button>
                    <button type="button" onClick={() => remove(s.id)} aria-label={`Remove frame at ${fmtTime(s.time)}`}>
                      Remove
                    </button>
                  </span>
                </div>
              </div>
            ))}
          </div>
          <Actions>
            <button className="btn" disabled={zipping || job.busy} onClick={zipAll}>
              {zipping ? 'Packing…' : `Download all as ZIP`}
            </button>
            <button
              className="btn ghost"
              disabled={job.busy}
              onClick={() => {
                shots.forEach((s) => URL.revokeObjectURL(s.url));
                setShots([]);
              }}
            >
              Clear
            </button>
          </Actions>
        </div>
      )}
    </div>
  );
}

export default function VideoFrameExtractor() {
  return <VideoTool>{(ctx) => <Frames key={ctx.file.name + ctx.file.size + ctx.file.lastModified} {...ctx} />}</VideoTool>;
}

import { useState } from 'react';
import { Actions, Notice, Range, Stat, Stats, downloadBlob, formatBytes, useObjectUrl } from '../../components/ui';
import { baseName } from '../../lib/files';
import { fmtLength } from '../../lib/media-video';
import { makeGif } from '../../lib/media-video-frames';
import { InfoStats, JobBar, PlayerView, RangeFields, Timeline, VideoTool, useJob, usePlayer, type VideoCtx } from '../../lib/media-video-ui';

const MAX = 30;

function Gif({ file, info, session, reset }: VideoCtx) {
  const player = usePlayer();
  const job = useJob();
  const [range, setRange] = useState<[number, number]>([0, Math.min(info.duration, 5)]);
  const [fps, setFps] = useState(12);
  const maxW = Math.min(info.width, 960);
  const [width, setWidth] = useState(Math.min(480, maxW));
  const [made, setMade] = useState<{ blob: Blob; frames: number; w: number; h: number } | null>(null);
  const url = useObjectUrl(made?.blob);
  const height = Math.max(1, Math.round((width * info.height) / info.width));
  const frames = Math.max(1, Math.round((range[1] - range[0]) * fps));
  const step = 1 / info.fps;

  const go = async () => {
    setMade(null);
    const r = await job.run((ctl) => makeGif(session, { start: range[0], end: range[1], fps, width, height }, ctl));
    if (r) setMade({ ...r, w: width, h: height });
  };

  return (
    <div className="stack">
      <InfoStats file={file} info={info} />
      <PlayerView file={file} player={player} />
      <Timeline session={session} duration={info.duration} player={player} range={range} onRange={setRange} step={step} maxLength={MAX} />
      <RangeFields range={range} onRange={setRange} duration={info.duration} player={player} step={step} maxLength={MAX} />
      <div className="cols">
        <Range label="Frames per second" value={fps} min={5} max={25} onChange={setFps} />
        <Range label="Width" value={width} min={Math.min(80, maxW)} max={maxW} step={maxW > 160 ? 10 : 1} suffix=" px" onChange={setWidth} />
      </div>
      <Stats>
        <Stat label="GIF size" value={`${width} × ${height}`} />
        <Stat label="Frames" value={frames} />
        <Stat label="Length" value={fmtLength(range[1] - range[0])} />
      </Stats>
      {info.duration > MAX && <Notice>A GIF can be up to {MAX} seconds long. Shorter clips, fewer frames per second and a smaller width make smaller files.</Notice>}
      <JobBar job={job} label="Making GIF" />
      <Actions>
        <button className="btn" disabled={job.busy} onClick={go}>
          Make GIF
        </button>
        <button className="btn ghost" onClick={reset} disabled={job.busy}>
          Choose another video
        </button>
      </Actions>
      {made && (
        <div className="stack mv-result">
          <div className="result-label">Result</div>
          <div className="mv-stage">{url && <img className="mv-video" src={url} alt={`Animated GIF from ${file.name}`} />}</div>
          <Stats>
            <Stat label="Size" value={`${made.w} × ${made.h}`} />
            <Stat label="Frames" value={made.frames} />
            <Stat label="File size" value={formatBytes(made.blob.size)} />
          </Stats>
          <Actions>
            <button className="btn" onClick={() => downloadBlob(made.blob, `${baseName(file.name)}.gif`)}>
              Download GIF
            </button>
          </Actions>
        </div>
      )}
    </div>
  );
}

export default function VideoToGif() {
  return <VideoTool>{(ctx) => <Gif key={ctx.file.name + ctx.file.size + ctx.file.lastModified} {...ctx} />}</VideoTool>;
}

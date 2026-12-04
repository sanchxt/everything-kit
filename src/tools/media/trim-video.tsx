import { useEffect, useState } from 'react';
import { Actions, Notice, Segmented } from '../../components/ui';
import { baseName } from '../../lib/files';
import { convert, fmtLength, fmtTime, keyframeBefore, pickTarget, targetLabel } from '../../lib/media-video';
import { InfoStats, JobBar, PlayerView, RangeFields, Timeline, VideoResult, VideoTool, useJob, usePlayer, useTarget, type Made, type VideoCtx } from '../../lib/media-video-ui';

type Mode = 'fast' | 'exact';

function Trim({ file, info, session, reset }: VideoCtx) {
  const player = usePlayer();
  const job = useJob();
  const [range, setRange] = useState<[number, number]>([0, info.duration]);
  const [mode, setMode] = useState<Mode>('fast');
  const [key, setKey] = useState<number | null>(null);
  const [made, setMade] = useState<Made | null>(null);
  const target = useTarget(info, info.width, info.height);
  const step = 1 / info.fps;

  useEffect(() => {
    let stale = false;
    const t = setTimeout(() => {
      keyframeBefore(session, range[0])
        .then((k) => !stale && setKey(k))
        .catch(() => !stale && setKey(null));
    }, 120);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [session, range[0]]);

  const whole = range[0] <= 0.0005 && range[1] >= info.duration - 0.0005;
  const snap = key !== null ? range[0] - key : 0;
  const hidesPreroll = info.container === 'mp4' || info.container === 'mov';

  const go = async () => {
    setMade(null);
    const result = await job.run(async (ctl) => {
      const trim = { start: range[0], end: range[1] };
      if (mode === 'fast') return convert(file, info.container, { trim, copy: { shiftTolerance: Infinity, boundaryPolicy: 'expand' } }, ctl);
      const t = target ?? (await pickTarget(info.container, info.width, info.height));
      if (!t) throw new Error('This browser cannot encode video, so a frame-exact cut is not possible here. Use the fast cut instead.');
      const { Quality } = await import('mediabunny');
      return convert(file, t.container, { trim, video: { codec: t.codec, forceTranscode: true, quality: new Quality('high') } }, ctl);
    });
    if (!result) return;
    const notes = [];
    if (mode === 'fast' && snap > 0.001)
      notes.push(
        hidesPreroll
          ? `The file also holds ${fmtLength(snap)} from the keyframe at ${fmtTime(key!)}, which players skip.`
          : `The cut starts at the keyframe at ${fmtTime(key!)}, ${fmtLength(snap)} before the start you picked.`,
      );
    if (result.audioDropped) notes.push('The sound could not be kept in this browser, so the result is silent.');
    setMade({ blob: result.blob, name: `${baseName(file.name)}-trimmed${result.ext}`, note: notes.join(' ') || undefined });
  };

  return (
    <div className="stack">
      <InfoStats file={file} info={info} />
      <PlayerView file={file} player={player} />
      <Timeline session={session} duration={info.duration} player={player} range={range} onRange={setRange} step={step} />
      <RangeFields range={range} onRange={setRange} duration={info.duration} player={player} step={step} />

      <div className="stack tight">
        <Segmented
          label="Cut method"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'fast', label: 'Fast, no re-encode' },
            { value: 'exact', label: 'Frame-exact, re-encode' },
          ]}
        />
        {mode === 'fast' ? (
          <Notice>
            {key === null
              ? 'Copies the video as it is, so quality stays the same.'
              : snap <= 0.001
                ? 'Copies the video as it is, so quality stays the same. Your start is on a keyframe, so the cut is exact.'
                : hidesPreroll
                  ? `Copies the video as it is, so quality stays the same. A copy has to begin on a keyframe, so the file also holds the ${fmtLength(snap)} from ${fmtTime(key)}; players skip that part and start at ${fmtTime(range[0])}. A few editors may show it. Choose frame-exact for a clean cut.`
                  : `Copies the video as it is, so quality stays the same. A copy has to begin on a keyframe, so this cut starts at ${fmtTime(key)}, ${fmtLength(snap)} early. Choose frame-exact to start at ${fmtTime(range[0])}.`}
          </Notice>
        ) : (
          <Notice>
            Starts on the exact frame you picked. The video is encoded again, which takes longer
            {target ? `, and is saved as ${targetLabel(target)}` : ''}.
          </Notice>
        )}
        {mode === 'exact' && target === null && <Notice tone="error">This browser cannot encode video. Use the fast cut instead.</Notice>}
      </div>

      <JobBar job={job} label="Trimming" />
      <Actions>
        <button className="btn" disabled={job.busy || whole || (mode === 'exact' && target === null)} onClick={go}>
          Trim video
        </button>
        <button className="btn ghost" onClick={reset} disabled={job.busy}>
          Choose another video
        </button>
        {whole && <span className="small muted">Move the start or end to choose a part.</span>}
      </Actions>
      {made && <VideoResult made={made} source={file} />}
    </div>
  );
}

export default function TrimVideo() {
  return <VideoTool>{(ctx) => <Trim key={ctx.file.name + ctx.file.size + ctx.file.lastModified} {...ctx} />}</VideoTool>;
}

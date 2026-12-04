import { useState } from 'react';
import { Actions, Field, Notice, Segmented, Stat, Stats, formatBytes } from '../../components/ui';
import { baseName } from '../../lib/files';
import { convert, fmtBitrate, percentChange, targetLabel } from '../../lib/media-video';
import { InfoStats, JobBar, NoEncoder, PlayerView, VideoResult, VideoTool, useJob, usePlayer, useTarget, type Made, type VideoCtx } from '../../lib/media-video-ui';

type Preset = 'high' | 'medium' | 'small' | 'custom';

const presets: Record<Exclude<Preset, 'custom'>, { res: number; perPixel: number; audio: number }> = {
  high: { res: 1080, perPixel: 0.11, audio: 128 },
  medium: { res: 720, perPixel: 0.08, audio: 96 },
  small: { res: 480, perPixel: 0.06, audio: 64 },
};
const resolutions = [0, 1080, 720, 480, 360];

function outSize(w: number, h: number, res: number) {
  const short = Math.min(w, h);
  if (!res || short <= res) return { w, h, scaled: false };
  const k = res / short;
  return { w: Math.ceil((w * k) / 2) * 2, h: Math.ceil((h * k) / 2) * 2, scaled: true };
}

function Compress({ file, info, reset }: VideoCtx) {
  const player = usePlayer();
  const job = useJob();
  const [preset, setPreset] = useState<Preset>('medium');
  const [customRes, setCustomRes] = useState(720);
  const [customKbps, setCustomKbps] = useState(1500);
  const [customAudio, setCustomAudio] = useState(96);
  const [made, setMade] = useState<Made | null>(null);

  const p = preset === 'custom' ? null : presets[preset];
  const res = p ? p.res : customRes;
  const size = outSize(info.width, info.height, res);
  const fps = Math.min(info.fps || 30, 60);
  const sourceVideo = info.videoBitrate || Math.max(0, (file.size * 8) / info.duration - info.audioBitrate);
  const scaledSource = sourceVideo * ((size.w * size.h) / (info.width * info.height));
  const videoBps = p
    ? Math.round(Math.max(150_000, Math.min(size.w * size.h * fps * p.perPixel, scaledSource * 0.7 || Infinity)) / 1000) * 1000
    : Math.max(50, customKbps) * 1000;
  const audioBps = info.hasAudio ? (p ? p.audio : customAudio) * 1000 : 0;
  const estimate = Math.round(((videoBps + audioBps) * info.duration) / 8 * 1.02);
  const target = useTarget(info, size.w, size.h);

  const go = async () => {
    if (!target) return;
    setMade(null);
    const result = await job.run(async (ctl) => {
      const { Quality, canEncodeAudio } = await import('mediabunny');
      let abr = audioBps || 96_000;
      if (target.container === 'mp4' && abr < 96_000 && !(await canEncodeAudio('aac', { quality: new Quality({ bitrate: abr }) }).catch(() => false))) abr = 96_000;
      const dims = size.scaled ? (info.width >= info.height ? { height: size.h } : { width: size.w }) : {};
      return convert(
        file,
        target.container,
        {
          video: { codec: target.codec, ...dims, quality: new Quality({ bitrate: videoBps }) },
          audio: { quality: new Quality({ bitrate: abr }) },
        },
        ctl,
      );
    });
    if (result)
      setMade({
        blob: result.blob,
        name: `${baseName(file.name)}-compressed${result.ext}`,
        note: result.audioDropped ? 'The sound could not be encoded in this browser, so the result is silent.' : undefined,
      });
  };

  return (
    <div className="stack">
      <InfoStats file={file} info={info} />
      <PlayerView file={file} player={player} />
      <Segmented
        label="Compression"
        value={preset}
        onChange={setPreset}
        options={[
          { value: 'high', label: 'High quality' },
          { value: 'medium', label: 'Medium' },
          { value: 'small', label: 'Smallest' },
          { value: 'custom', label: 'Custom' },
        ]}
      />
      {preset === 'custom' && (
        <div className="row">
          <Field label="Max resolution" hint="Applies to the shorter side, so a vertical 720p video is 720 wide.">
            <select className="select" value={customRes} onChange={(e) => setCustomRes(+e.target.value)}>
              {resolutions.map((r) => (
                <option key={r} value={r}>
                  {r ? `${r}p` : 'Keep original'}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Video bitrate (kbps)">
            <input className="input" type="number" min={50} step={50} value={customKbps} onChange={(e) => setCustomKbps(+e.target.value)} />
          </Field>
          {info.hasAudio && (
            <Field label="Sound bitrate">
              <select className="select" value={customAudio} onChange={(e) => setCustomAudio(+e.target.value)}>
                {[48, 64, 96, 128, 160].map((k) => (
                  <option key={k} value={k}>
                    {k} kbps
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>
      )}
      <Stats>
        <Stat label="New resolution" value={`${size.w} × ${size.h}`} />
        <Stat label={info.hasAudio ? `Video + ${audioBps / 1000} kbps sound` : 'Video bitrate'} value={fmtBitrate(videoBps)} />
        <Stat label="Estimated size" value={`~${formatBytes(estimate)}`} />
        <Stat label={`vs ${formatBytes(file.size)} original`} value={percentChange(file.size, estimate)} />
      </Stats>
      {estimate >= file.size * 0.95 && <Notice>This video is already small for these settings. Pick a smaller preset or a lower bitrate to save space.</Notice>}
      {target === null ? <NoEncoder /> : target && <p className="small muted">Saved as {targetLabel(target)}. The estimate is a guide; simple footage often comes out smaller.</p>}
      <JobBar job={job} label="Compressing" />
      <Actions>
        <button className="btn" disabled={job.busy || !target} onClick={go}>
          Compress video
        </button>
        <button className="btn ghost" onClick={reset} disabled={job.busy}>
          Choose another video
        </button>
      </Actions>
      {made && <VideoResult made={made} source={file} offerOriginal />}
    </div>
  );
}

export default function CompressVideo() {
  return <VideoTool>{(ctx) => <Compress key={ctx.file.name + ctx.file.size + ctx.file.lastModified} {...ctx} />}</VideoTool>;
}

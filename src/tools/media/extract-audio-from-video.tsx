import { useEffect, useRef, useState } from 'react';
import { Actions, Busy, Check, Dropzone, Field, Notice, Segmented, useObjectUrl } from '../../components/ui';
import { FORMATS, codecName, copyContainers, copyLabel, encodeAudio, formatTime, nearestBitrate, outName, type AudioInfo, type CopyContainer, type FormatId } from '../../lib/media-audio';
import { AudioFacts, AudioResult, BitrateField, JobProgress, TimeField, useEncodable, useJob, useProbe } from '../../lib/media-audio-ui';
import '../../styles/audio.css';

const ACCEPT = 'video/*,.mp4,.webm,.mov,.mkv,.m4v';

type Mode = 'original' | FormatId;

export default function ExtractAudioFromVideo() {
  const [file, setFile] = useState<File | null>(null);
  if (!file) return <Dropzone accept={ACCEPT} hint="MP4, WebM, MOV or MKV" onFiles={(f) => setFile(f[0])} />;
  return <Loader key={`${file.name}-${file.size}-${file.lastModified}`} file={file} onReset={() => setFile(null)} />;
}

function Loader({ file, onReset }: { file: File; onReset: () => void }) {
  const { info, error } = useProbe(file);
  const encodable = useEncodable();
  return (
    <div className="stack">
      <div className="aud-bar">
        <div className="aud-file">
          <b>{file.name}</b>
        </div>
        <button type="button" className="btn ghost sm" onClick={onReset}>
          Choose another file
        </button>
      </div>
      {error ? (
        <Notice tone="error">{error}</Notice>
      ) : !info || !encodable ? (
        <Busy>Reading video</Busy>
      ) : !info.hasAudio ? (
        <Notice tone="error">This video has no audio track, so there is no sound to save.</Notice>
      ) : (
        <Extractor file={file} info={info} encodable={encodable} />
      )}
    </div>
  );
}

function Extractor({ file, info, encodable }: { file: File; info: AudioInfo; encodable: Set<FormatId> }) {
  const containers = copyContainers(info.codec);
  const formats = (['mp3', 'wav', 'm4a'] as FormatId[]).filter((f) => encodable.has(f));
  const [mode, setMode] = useState<Mode>(containers.length ? 'original' : 'mp3');
  const [container, setContainer] = useState<CopyContainer>(containers[0] ?? 'm4a');
  const [kbps, setKbps] = useState(FORMATS.mp3.bitrate);
  const [trim, setTrim] = useState(false);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(info.duration);
  const [result, setResult] = useState<{ blob: Blob; name: string } | null>(null);
  const job = useJob();
  const video = useRef<HTMLVideoElement>(null);
  const src = useObjectUrl(file);
  const [canPreview, setCanPreview] = useState(true);

  useEffect(() => setResult(null), [mode, container, kbps, trim, start, end]);

  const pickMode = (m: Mode) => {
    setMode(m);
    if (m !== 'original') setKbps(nearestBitrate(m, null));
  };

  const ext = mode === 'original' ? container : FORMATS[mode].ext;

  const save = () =>
    job.run(async (signal, report) => {
      video.current?.pause();
      const r = await encodeAudio(
        file,
        {
          format: mode === 'original' ? { copy: container } : mode,
          kbps: mode === 'original' ? undefined : kbps,
          trim: trim ? { start, end } : undefined,
        },
        (p) => report(p, mode === 'original' ? 'Copying audio' : 'Encoding'),
        signal,
      );
      setResult({ blob: r.blob, name: outName(file, r.ext, '-audio') });
    });

  const now = () => Math.min(info.duration, video.current?.currentTime ?? 0);

  return (
    <>
      <AudioFacts info={info} size={file.size} />
      {canPreview && src && (
        <div className="preview plain">
          <video ref={video} src={src} controls preload="metadata" onError={() => setCanPreview(false)} aria-label="Video preview" />
        </div>
      )}
      <Field label="Save as">
        <Segmented
          label="Save as"
          value={mode}
          onChange={pickMode}
          options={[
            ...(containers.length ? [{ value: 'original' as Mode, label: `Original ${codecName(info.codec)}` }] : []),
            ...formats.map((f) => ({ value: f as Mode, label: FORMATS[f].label })),
          ]}
        />
      </Field>
      {mode === 'original' && containers.length > 1 && (
        <Field label="Container">
          <Segmented label="Container" value={container} onChange={setContainer} options={containers.map((c) => ({ value: c, label: copyLabel(c) }))} />
        </Field>
      )}
      {mode === 'original' ? (
        <Notice>
          Copies the {codecName(info.codec)} audio as it is, with no loss in quality, into a .{ext} file.
        </Notice>
      ) : (
        <div className="row">
          <BitrateField format={mode} value={kbps} onChange={setKbps} />
        </div>
      )}
      {!containers.length && <Notice>The {codecName(info.codec)} audio in this video has to be re-encoded to be saved on its own.</Notice>}
      <Check checked={trim} onChange={setTrim}>
        Save only part of the audio
      </Check>
      {trim && (
        <div className="stack tight">
          <div className="aud-times">
            <TimeField label="Start" value={start} min={0} max={Math.max(0, end - 0.05)} onCommit={setStart} />
            <TimeField label="End" value={end} min={Math.min(info.duration, start + 0.05)} max={info.duration} onCommit={setEnd} />
            <div className="aud-len">
              <span>Length</span>
              <b>{formatTime(Math.max(0, end - start))}</b>
            </div>
          </div>
          {canPreview && (
            <Actions>
              <button type="button" className="btn ghost sm" onClick={() => setStart(Math.min(now(), Math.max(0, end - 0.05)))}>
                Start at video position
              </button>
              <button type="button" className="btn ghost sm" onClick={() => setEnd(Math.max(now(), start + 0.05))}>
                End at video position
              </button>
            </Actions>
          )}
          {mode === 'original' && <small className="muted small">Without re-encoding, the cut lands on the nearest audio frame, a few milliseconds either way.</small>}
        </div>
      )}
      <Actions>
        <button type="button" className="btn" onClick={save} disabled={job.busy || (trim && end - start <= 0)}>
          Save audio as .{ext}
        </button>
      </Actions>
      <JobProgress job={job} />
      {job.error && <Notice tone="error">{job.error}</Notice>}
      {result && !job.busy && <AudioResult blob={result.blob} name={result.name} />}
    </>
  );
}

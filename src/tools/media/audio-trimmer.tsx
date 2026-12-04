import { useEffect, useMemo, useRef, useState } from 'react';
import { Actions, Busy, Dropzone, Notice, Progress, Range, useObjectUrl } from '../../components/ui';
import { computePeaks, formatForCodec, formatTime, nearestBitrate, encodeAudio, outName, type AudioInfo, type FormatId, type Peaks } from '../../lib/media-audio';
import { AudioFacts, AudioResult, BitrateField, FormatField, JobProgress, TimeField, useEncodable, useJob, useProbe } from '../../lib/media-audio-ui';
import { Waveform } from '../../lib/media-audio-wave';
import '../../styles/audio.css';

const ACCEPT = 'audio/*,.mp3,.wav,.ogg,.oga,.m4a,.aac,.flac,.opus,.weba';

export default function AudioTrimmer() {
  const [file, setFile] = useState<File | null>(null);
  if (!file) return <Dropzone accept={ACCEPT} hint="MP3, WAV, M4A, OGG, Opus or FLAC" onFiles={(f) => setFile(f[0])} />;
  return <Loader key={`${file.name}-${file.size}-${file.lastModified}`} file={file} onReset={() => setFile(null)} />;
}

function FileBar({ file, onReset }: { file: File; onReset: () => void }) {
  return (
    <div className="aud-bar">
      <div className="aud-file">
        <b>{file.name}</b>
      </div>
      <button type="button" className="btn ghost sm" onClick={onReset}>
        Choose another file
      </button>
    </div>
  );
}

function Loader({ file, onReset }: { file: File; onReset: () => void }) {
  const { info, error } = useProbe(file);
  const encodable = useEncodable();
  const problem = error || (info && !info.hasAudio ? 'This file has no audio track.' : info && !info.canDecode ? 'Your browser cannot decode the audio in this file.' : '');
  return (
    <div className="stack">
      <FileBar file={file} onReset={onReset} />
      {problem ? <Notice tone="error">{problem}</Notice> : !info || !encodable ? <Busy>Reading audio</Busy> : <Trimmer file={file} info={info} encodable={encodable} />}
    </div>
  );
}

function Trimmer({ file, info, encodable }: { file: File; info: AudioInfo; encodable: Set<FormatId> }) {
  const [peaks, setPeaks] = useState<Peaks | null>(null);
  const [peakProgress, setPeakProgress] = useState(0);
  const [peakError, setPeakError] = useState('');
  const duration = peaks?.duration ?? info.duration;
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(info.duration);
  const [fadeIn, setFadeIn] = useState(0);
  const [fadeOut, setFadeOut] = useState(0);
  const sourceFormat = formatForCodec(info.codec);
  const [format, setFormat] = useState<FormatId>(sourceFormat && encodable.has(sourceFormat) ? sourceFormat : 'mp3');
  const [kbps, setKbps] = useState(() => nearestBitrate(format, sourceFormat === format ? info.kbps : null));
  const [result, setResult] = useState<{ blob: Blob; name: string } | null>(null);
  const job = useJob();

  const audio = useRef<HTMLAudioElement>(null);
  const src = useObjectUrl(file);
  const [playing, setPlaying] = useState(false);
  const [playhead, setPlayhead] = useState<number | null>(null);
  const [playError, setPlayError] = useState(false);

  useEffect(() => {
    const c = new AbortController();
    computePeaks(file, setPeakProgress, c.signal)
      .then((p) => {
        if (c.signal.aborted) return;
        setPeaks(p);
        setEnd((e) => (e > p.duration || e === info.duration ? p.duration : e));
      })
      .catch((e) => !c.signal.aborted && setPeakError(e instanceof Error ? e.message : 'The waveform could not be drawn.'));
    return () => c.abort();
  }, [file, info.duration]);

  const len = Math.max(0, end - start);
  const maxFade = Math.max(0.1, Math.min(10, Math.floor((len / 2) * 10) / 10));
  const fi = Math.min(fadeIn, len / 2);
  const fo = Math.min(fadeOut, len / 2);

  const gainAt = useMemo(
    () => (t: number) => {
      let g = 1;
      if (fi > 0 && t < fi) g = Math.max(0, t / fi);
      if (fo > 0 && t > len - fo) g = Math.min(g, Math.max(0, (len - t) / fo));
      return Math.min(1, g * g);
    },
    [fi, fo, len],
  );

  useEffect(() => setResult(null), [start, end, fadeIn, fadeOut, format, kbps]);

  useEffect(() => {
    const a = audio.current;
    if (!playing || !a) return;
    let raf = 0;
    const tick = () => {
      const t = a.currentTime;
      if (t >= end || t < start - 0.25) {
        a.pause();
        a.volume = 1;
        setPlayhead(start);
        return;
      }
      a.volume = gainAt(t - start);
      setPlayhead(t);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, start, end, gainAt]);

  const toggle = async () => {
    const a = audio.current;
    if (!a) return;
    if (!a.paused) {
      a.pause();
      return;
    }
    const from = playhead !== null && playhead > start && playhead < end - 0.05 ? playhead : start;
    a.currentTime = from;
    a.volume = gainAt(from - start);
    try {
      await a.play();
    } catch {
      setPlayError(true);
    }
  };

  const setRange = (s: number, e: number) => {
    setStart(s);
    setEnd(e);
    if (playhead !== null && (playhead < s || playhead > e)) setPlayhead(null);
  };

  const pickFormat = (f: FormatId) => {
    setFormat(f);
    setKbps(nearestBitrate(f, f === sourceFormat ? info.kbps : null));
  };

  const save = () =>
    job.run(async (signal, report) => {
      audio.current?.pause();
      const r = await encodeAudio(file, { format, kbps, trim: { start, end }, fadeIn: fi, fadeOut: fo }, (p) => report(p, 'Encoding'), signal);
      setResult({ blob: r.blob, name: outName(file, r.ext, '-trimmed') });
    });

  return (
    <>
      <AudioFacts info={info} size={file.size} />
      {peaks ? (
        <Waveform peaks={peaks} start={start} end={end} playhead={playhead} onChange={setRange} />
      ) : peakError ? (
        <Notice tone="error">{peakError}</Notice>
      ) : (
        <div className="aud-loading">
          <Progress value={peakProgress} label={`Drawing waveform · ${Math.round(peakProgress * 100)}%`} />
        </div>
      )}
      <audio
        ref={audio}
        src={src || undefined}
        preload="auto"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setPlayhead(start);
        }}
        onError={() => setPlayError(true)}
      />
      <div className="aud-transport">
        <button type="button" className="btn ghost" onClick={toggle} disabled={playError || len <= 0}>
          {playing ? 'Pause' : 'Play selection'}
        </button>
        <span className="aud-clock">
          <b>{formatTime(playhead ?? start)}</b> of {formatTime(duration)}
        </span>
      </div>
      {playError && <Notice>Your browser cannot play this file here, but you can still cut it.</Notice>}
      <div className="aud-times">
        <TimeField label="Start" value={start} min={0} max={Math.max(0, end - 0.05)} onCommit={(v) => setRange(v, end)} />
        <TimeField label="End" value={end} min={Math.min(duration, start + 0.05)} max={duration} onCommit={(v) => setRange(start, v)} />
        <div className="aud-len">
          <span>Length</span>
          <b>{formatTime(len)}</b>
        </div>
      </div>
      <div className="cols">
        <Range label="Fade in" value={Math.min(fadeIn, maxFade)} min={0} max={maxFade} step={0.1} suffix=" s" onChange={setFadeIn} />
        <Range label="Fade out" value={Math.min(fadeOut, maxFade)} min={0} max={maxFade} step={0.1} suffix=" s" onChange={setFadeOut} />
      </div>
      <div className="row">
        <FormatField value={format} onChange={pickFormat} encodable={encodable} />
        <BitrateField format={format} value={kbps} onChange={setKbps} />
      </div>
      <Actions>
        <button type="button" className="btn" onClick={save} disabled={job.busy || len <= 0}>
          Cut and save
        </button>
        <span className="muted small">
          Keeps {formatTime(start)} to {formatTime(end)}
        </span>
      </Actions>
      <JobProgress job={job} />
      {job.error && <Notice tone="error">{job.error}</Notice>}
      {result && !job.busy && <AudioResult blob={result.blob} name={result.name} />}
    </>
  );
}

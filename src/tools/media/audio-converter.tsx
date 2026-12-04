import { useEffect, useRef, useState } from 'react';
import { Actions, Busy, Dropzone, Field, Notice, Segmented, downloadBlob, formatBytes, useObjectUrl } from '../../components/ui';
import { codecName, encodeAudio, formatTime, nearestBitrate, outName, probeAudio, FORMATS, type AudioInfo, type FormatId } from '../../lib/media-audio';
import { AudioResult, BitrateField, FormatField, JobProgress, useEncodable, useJob } from '../../lib/media-audio-ui';
import '../../styles/audio.css';

const ACCEPT = 'audio/*,.mp3,.wav,.ogg,.oga,.m4a,.aac,.flac,.opus,.weba';

type Item = { id: number; file: File; info?: AudioInfo; error?: string };
type Done = { id: number; blob: Blob; name: string; source: File };

let nextId = 1;

function uniqueNames(list: Done[]) {
  const seen = new Map<string, number>();
  return list.map((d) => {
    const n = seen.get(d.name.toLowerCase()) ?? 0;
    seen.set(d.name.toLowerCase(), n + 1);
    if (!n) return d.name;
    const dot = d.name.lastIndexOf('.');
    return `${d.name.slice(0, dot)} (${n + 1})${d.name.slice(dot)}`;
  });
}

function infoLine(info?: AudioInfo, error?: string) {
  if (error) return error;
  if (!info) return 'Reading…';
  if (!info.hasAudio) return 'No audio track';
  return `${codecName(info.codec)} · ${formatTime(info.duration)} · ${info.sampleRate / 1000} kHz · ${info.channels === 1 ? 'mono' : info.channels === 2 ? 'stereo' : `${info.channels} ch`}`;
}

function ResultRow({ done, name }: { done: Done; name: string }) {
  const url = useObjectUrl(done.blob);
  return (
    <li>
      <div className="aud-row-head">
        <span className="name">{name}</span>
        <span className="meta">
          {formatBytes(done.source.size)} → {formatBytes(done.blob.size)}
        </span>
        <button type="button" className="btn ghost sm" onClick={() => downloadBlob(done.blob, name)}>
          Download
        </button>
      </div>
      {url && <audio className="aud-player" controls preload="metadata" src={url} aria-label={`Preview of ${name}`} />}
    </li>
  );
}

export default function AudioConverter() {
  const [items, setItems] = useState<Item[]>([]);
  const encodable = useEncodable();
  const [format, setFormat] = useState<FormatId>('mp3');
  const [kbps, setKbps] = useState(FORMATS.mp3.bitrate);
  const [rate, setRate] = useState<0 | 44100 | 48000>(0);
  const [channels, setChannels] = useState<0 | 1 | 2>(0);
  const [done, setDone] = useState<Done[]>([]);
  const [failed, setFailed] = useState<string[]>([]);
  const job = useJob();

  const add = (files: File[]) => setItems((list) => [...list, ...files.map((file) => ({ id: nextId++, file }))]);

  const probing = useRef(new Set<number>());

  useEffect(() => {
    items
      .filter((i) => !i.info && !i.error && !probing.current.has(i.id))
      .forEach((it) => {
        probing.current.add(it.id);
        probeAudio(it.file)
          .then((info) => setItems((list) => list.map((x) => (x.id === it.id ? { ...x, info } : x))))
          .catch((e) => setItems((list) => list.map((x) => (x.id === it.id ? { ...x, error: e instanceof Error ? e.message : 'Could not read' } : x))));
      });
  }, [items]);

  const ids = items.map((i) => i.id).join(',');

  useEffect(() => {
    setDone([]);
    setFailed([]);
  }, [ids, format, kbps, rate, channels]);

  const pickFormat = (f: FormatId) => {
    setFormat(f);
    setKbps(nearestBitrate(f, null));
    if (f === 'ogg' && rate === 44100) setRate(0);
  };

  const usable = items.filter((i) => i.info?.hasAudio);
  const reading = items.some((i) => !i.info && !i.error);

  const convert = () =>
    job.run(async (signal, report) => {
      const out: Done[] = [];
      const bad: string[] = [];
      const list = usable;
      for (let k = 0; k < list.length; k++) {
        const it = list[k];
        const label = list.length > 1 ? `File ${k + 1} of ${list.length}` : 'Converting';
        report(k / list.length, label);
        try {
          const r = await encodeAudio(
            it.file,
            { format, kbps, sampleRate: rate || undefined, channels: channels || undefined },
            (p) => report((k + p) / list.length, label),
            signal,
          );
          out.push({ id: it.id, blob: r.blob, name: outName(it.file, r.ext), source: it.file });
        } catch (e) {
          if (signal.aborted) throw e;
          bad.push(`${it.file.name}: ${e instanceof Error ? e.message : 'failed'}`);
        }
        setDone(out.slice());
      }
      setFailed(bad);
    });

  const names = uniqueNames(done);

  const zip = async () => {
    const { zipSync } = await import('fflate');
    const files: Record<string, [Uint8Array, { level: 0 }]> = {};
    for (let i = 0; i < done.length; i++) files[names[i]] = [new Uint8Array(await done[i].blob.arrayBuffer()), { level: 0 }];
    downloadBlob(new Blob([zipSync(files) as BlobPart], { type: 'application/zip' }), `converted-${FORMATS[format].ext}.zip`);
  };

  if (!items.length) return <Dropzone accept={ACCEPT} multiple hint="MP3, WAV, M4A, OGG, Opus or FLAC. Add one file or many." onFiles={add} />;
  if (!encodable) return <Busy>Checking which formats your browser can encode</Busy>;

  const single = done.length === 1 && usable.length === 1;

  return (
    <div className="stack">
      <ul className="aud-rows" aria-label="Files to convert">
        {items.map((it) => (
          <li key={it.id}>
            <div className="aud-row-head">
              <span className="name">{it.file.name}</span>
              <span className={`meta${it.error || (it.info && !it.info.hasAudio) ? ' err' : ''}`}>{infoLine(it.info, it.error)}</span>
              <span className="meta">{formatBytes(it.file.size)}</span>
              <button
                type="button"
                className="btn ghost sm"
                aria-label={`Remove ${it.file.name}`}
                disabled={job.busy}
                onClick={() => setItems((list) => list.filter((x) => x.id !== it.id))}
              >
                Remove
              </button>
            </div>
          </li>
        ))}
      </ul>
      <Dropzone accept={ACCEPT} multiple compact label="Add more files" onFiles={add} />
      <div className="row">
        <FormatField value={format} onChange={pickFormat} encodable={encodable} />
        <BitrateField format={format} value={kbps} onChange={setKbps} />
      </div>
      <div className="row">
        <Field label="Sample rate" hint={format === 'ogg' ? 'Opus always stores 48 kHz.' : undefined}>
          <Segmented
            label="Sample rate"
            value={rate}
            onChange={setRate}
            options={[
              { value: 0, label: 'Keep' },
              ...(format === 'ogg' ? [] : [{ value: 44100 as const, label: '44.1 kHz' }]),
              { value: 48000, label: '48 kHz' },
            ]}
          />
        </Field>
        <Field label="Channels">
          <Segmented
            label="Channels"
            value={channels}
            onChange={setChannels}
            options={[
              { value: 0, label: 'Keep' },
              { value: 1, label: 'Mono' },
              { value: 2, label: 'Stereo' },
            ]}
          />
        </Field>
      </div>
      <Actions>
        <button type="button" className="btn" onClick={convert} disabled={job.busy || reading || !usable.length}>
          Convert {usable.length > 1 ? `${usable.length} files` : ''} to {FORMATS[format].label}
        </button>
        <button type="button" className="btn ghost" onClick={() => setItems([])} disabled={job.busy}>
          Clear
        </button>
      </Actions>
      <JobProgress job={job} />
      {job.error && <Notice tone="error">{job.error}</Notice>}
      {failed.map((f) => (
        <Notice key={f} tone="error">
          {f}
        </Notice>
      ))}
      {single && !job.busy && <AudioResult blob={done[0].blob} name={names[0]} sourceSize={done[0].source.size} />}
      {!single && done.length > 0 && (
        <div className="stack tight">
          <div className="aud-bar">
            <div className="result-label">
              {done.length} converted · {formatBytes(done.reduce((s, d) => s + d.blob.size, 0))}
            </div>
            <button type="button" className="btn" onClick={zip} disabled={job.busy}>
              Download all as ZIP
            </button>
          </div>
          <ul className="aud-rows" aria-label="Converted files">
            {done.map((d, i) => (
              <ResultRow key={d.id} done={d} name={names[i]} />
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

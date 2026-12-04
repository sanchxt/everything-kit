import { useEffect, useMemo, useState } from 'react';
import { Actions, Dropzone, Field, Notice, Progress, Segmented, Stat, Stats, downloadBlob, formatBytes, useObjectUrl } from '../../components/ui';
import { decodeImage, encode, outputFormats, outputName, pause, percentChange, release, scaleImage, sizeOf, zipBlobs, type Pic } from '../../lib/image-kit';
import { Compare } from '../../lib/image-ui';

type Mode = 'quality' | 'target';
type Done = { blob: Blob; w: number; h: number; q: number; kept: boolean; missed: boolean };
type Result = Done | { error: string };

const lossyFormats = () => outputFormats().filter((f) => f.lossy);

async function atQuality(img: Pic, type: string, quality: number) {
  const { w, h } = sizeOf(img);
  const canvas = scaleImage(img, w, h, type === 'image/jpeg' ? '#fff' : undefined);
  const blob = await encode(canvas, type, quality);
  canvas.width = 0;
  return { blob, w, h, q: quality };
}

async function toTarget(img: Pic, type: string, target: number) {
  const full = sizeOf(img);
  let scale = 1;
  let smallest: { blob: Blob; w: number; h: number; q: number } | null = null;
  for (let attempt = 0; attempt < 8; attempt++) {
    const w = Math.max(1, Math.round(full.w * scale));
    const h = Math.max(1, Math.round(full.h * scale));
    const canvas = scaleImage(img, w, h, type === 'image/jpeg' ? '#fff' : undefined);
    const top = await encode(canvas, type, 0.92);
    if (top.size <= target) return { blob: top, w, h, q: 0.92, missed: false };
    let lo = 0.05;
    let hi = 0.92;
    let best: Blob | null = null;
    let bestQ = lo;
    const floor = await encode(canvas, type, lo);
    if (!smallest || floor.size < smallest.blob.size) smallest = { blob: floor, w, h, q: lo };
    if (floor.size <= target) {
      best = floor;
      for (let i = 0; i < 7; i++) {
        const q = (lo + hi) / 2;
        const b = await encode(canvas, type, q);
        if (b.size <= target) {
          best = b;
          bestQ = q;
          lo = q;
        } else hi = q;
      }
      canvas.width = 0;
      return { blob: best, w, h, q: bestQ, missed: false };
    }
    canvas.width = 0;
    scale *= Math.min(0.85, Math.sqrt(target / floor.size) * 1.1);
    if (w <= 16 || h <= 16) break;
  }
  return { ...smallest!, missed: true };
}

export default function ImageCompressor() {
  const [files, setFiles] = useState<File[]>([]);
  const [sel, setSel] = useState(0);
  const [mode, setMode] = useState<Mode>('quality');
  const [format, setFormat] = useState('image/jpeg');
  const [quality, setQuality] = useState(75);
  const [targetKb, setTargetKb] = useState(100);
  const [results, setResults] = useState<Result[]>([]);
  const [done, setDone] = useState(0);
  const [zipping, setZipping] = useState(false);

  useEffect(() => {
    if (!files.length) return;
    let stale = false;
    setDone(0);
    const timer = setTimeout(async () => {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (stale) return;
        let res: Result;
        let img: Pic | null = null;
        try {
          img = await decodeImage(file);
          const r = mode === 'quality' ? { ...(await atQuality(img, format, quality / 100)), missed: false } : await toTarget(img, format, targetKb * 1024);
          const kept = r.blob.size >= file.size && file.type === format;
          res = kept ? { ...r, blob: file, kept, ...sizeOf(img), q: 1 } : { ...r, kept: false };
        } catch (e) {
          res = { error: e instanceof Error ? e.message : 'This file could not be compressed.' };
        } finally {
          release(img);
        }
        if (stale) return;
        setResults((prev) => {
          const next = prev.slice();
          next[i] = res;
          return next;
        });
        setDone(i + 1);
        await pause();
      }
    }, 250);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [files, mode, format, quality, targetKb]);

  const file = files[sel];
  const current = results[sel];
  const ok = current && 'blob' in current ? current : null;
  const beforeUrl = useObjectUrl(file);
  const afterUrl = useObjectUrl(ok?.blob);
  const ext = lossyFormats().find((f) => f.type === format)?.ext ?? 'jpg';
  const nameFor = (f: File, r: Done) => (r.kept ? f.name : outputName(f, '-compressed', ext));

  const totals = useMemo(() => {
    let before = 0;
    let after = 0;
    results.forEach((r, i) => {
      if ('blob' in r) {
        before += files[i].size;
        after += r.blob.size;
      }
    });
    return { before, after };
  }, [results, files]);

  if (!files.length)
    return (
      <Dropzone
        accept="image/*"
        multiple
        label="Drop images here, or click to choose"
        hint="JPG, PNG or WebP. One or many."
        onFiles={(f) => {
          setFiles(f);
          setSel(0);
        }}
      />
    );

  const saveAll = async () => {
    const items = files.flatMap((f, i) => {
      const r = results[i];
      return r && 'blob' in r ? [{ name: nameFor(f, r), blob: r.blob }] : [];
    });
    setZipping(true);
    try {
      downloadBlob(await zipBlobs(items), 'compressed-images.zip');
    } finally {
      setZipping(false);
    }
  };

  const multi = files.length > 1;

  return (
    <div className="stack">
      <Stats>
        <Stat label={multi ? 'Original total' : 'Original'} value={formatBytes(multi ? files.reduce((s, f) => s + f.size, 0) : file.size)} />
        <Stat label={multi ? 'Compressed total' : 'Compressed'} value={done === files.length && totals.after ? formatBytes(totals.after) : '…'} />
        <Stat label="Saved" value={done === files.length && totals.before ? `${Math.max(0, Math.round((1 - totals.after / totals.before) * 100))}%` : '…'} />
      </Stats>

      <div className="row">
        <Segmented
          label="Compression mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'quality', label: 'Quality' },
            { value: 'target', label: 'Target size' },
          ]}
        />
      </div>
      <div className="row">
        {mode === 'quality' ? (
          <Field label={`Quality: ${quality}`}>
            <input type="range" min={10} max={95} value={quality} onChange={(e) => setQuality(+e.target.value)} />
          </Field>
        ) : (
          <Field label="Keep each image under (KB)" hint="Lowers quality first, then shrinks the dimensions if needed.">
            <input className="input" type="number" min={5} step={5} value={targetKb} onChange={(e) => setTargetKb(Math.max(1, +e.target.value || 1))} />
          </Field>
        )}
        <Field label="Save as">
          <select className="select" value={format} onChange={(e) => setFormat(e.target.value)}>
            {lossyFormats().map((f) => (
              <option key={f.type} value={f.type}>
                {f.label}
              </option>
            ))}
          </select>
        </Field>
      </div>

      {done < files.length && <Progress value={done / files.length} label={`Compressing ${Math.min(done + 1, files.length)} of ${files.length}`} />}

      {current && 'error' in current && <Notice tone="error">{current.error}</Notice>}
      {ok && beforeUrl && afterUrl && <Compare before={beforeUrl} after={afterUrl} alt={file.name} />}
      {ok && (
        <p className="small muted">
          {ok.w} × {ok.h} px
          {ok.kept ? ' · The original is already smaller, so it is kept as is.' : mode === 'target' ? ` · quality ${Math.round(ok.q * 100)}` : ''}
          {ok.missed ? ` · Could not get under ${targetKb} KB. This is the smallest result.` : ''}
        </p>
      )}

      {multi && (
        <div className="scroll-x">
          <table className="table img-table">
            <thead>
              <tr>
                <th>File</th>
                <th className="num">Before</th>
                <th className="num">After</th>
                <th className="num">Change</th>
                <th className="num">Save</th>
              </tr>
            </thead>
            <tbody>
              {files.map((f, i) => {
                const r = results[i];
                return (
                  <tr key={`${f.name}-${i}`}>
                    <td className="name">
                      <button type="button" className="linkish" aria-pressed={i === sel} onClick={() => setSel(i)}>
                        {i === sel ? <b>{f.name}</b> : f.name}
                      </button>
                    </td>
                    <td className="num">{formatBytes(f.size)}</td>
                    <td className="num">{r ? ('blob' in r ? formatBytes(r.blob.size) : 'Failed') : '…'}</td>
                    <td className="num">{r && 'blob' in r ? percentChange(f.size, r.blob.size) : ''}</td>
                    <td className="num">
                      {r && 'blob' in r && (
                        <button type="button" className="btn ghost sm" onClick={() => downloadBlob(r.blob, nameFor(f, r))}>
                          Download
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Actions>
        {multi ? (
          <button className="btn" disabled={done < files.length || zipping || !totals.after} onClick={saveAll}>
            {zipping ? 'Making ZIP…' : 'Download all as ZIP'}
          </button>
        ) : (
          <button className="btn" disabled={!ok} onClick={() => ok && downloadBlob(ok.blob, nameFor(file, ok))}>
            Download
          </button>
        )}
        <button
          className="btn ghost"
          onClick={() => {
            setFiles([]);
            setResults([]);
            setSel(0);
          }}
        >
          Choose other images
        </button>
      </Actions>
    </div>
  );
}

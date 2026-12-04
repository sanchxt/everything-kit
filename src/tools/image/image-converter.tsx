import { useEffect, useState } from 'react';
import { Actions, Dropzone, Notice, Progress, Stat, Stats, downloadBlob, formatBytes, useObjectUrl } from '../../components/ui';
import { convertFile, formatOf, outputName, pause, percentChange, zipBlobs, type Converted } from '../../lib/image-kit';
import { BackgroundField, FormatSelect, QualityField } from '../../lib/image-ui';

type Result = Converted | { error: string };

export default function ImageConverter() {
  const [files, setFiles] = useState<File[]>([]);
  const [type, setType] = useState('image/jpeg');
  const [quality, setQuality] = useState(90);
  const [background, setBackground] = useState('#ffffff');
  const [results, setResults] = useState<Result[]>([]);
  const [done, setDone] = useState(0);
  const [zipping, setZipping] = useState(false);

  useEffect(() => {
    if (!files.length) return;
    let stale = false;
    setDone(0);
    const timer = setTimeout(async () => {
      for (let i = 0; i < files.length; i++) {
        if (stale) return;
        let r: Result;
        try {
          r = await convertFile(files[i], { type, quality: quality / 100, background });
        } catch (e) {
          r = { error: e instanceof Error ? e.message : 'This file could not be converted.' };
        }
        if (stale) return;
        setResults((prev) => {
          const next = prev.slice();
          next[i] = r;
          return next;
        });
        setDone(i + 1);
        await pause();
      }
    }, 200);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [files, type, quality, background]);

  const fmt = formatOf(type);
  const first = results[0];
  const previewUrl = useObjectUrl(files.length === 1 && first && 'blob' in first ? first.blob : null);

  if (!files.length)
    return (
      <Dropzone
        accept="image/*,.heic,.heif"
        multiple
        label="Drop images here, or click to choose"
        hint="JPG, PNG, WebP, GIF, BMP, AVIF or SVG. One or many."
        onFiles={(f) => {
          setResults([]);
          setFiles(f);
          if (f[0].type === 'image/jpeg') setType('image/png');
        }}
      />
    );

  const nameFor = (f: File) => outputName(f, '', fmt.ext);
  const okCount = results.filter((r) => r && 'blob' in r).length;
  const beforeTotal = files.reduce((s, f) => s + f.size, 0);
  const afterTotal = results.reduce((s, r) => s + (r && 'blob' in r ? r.blob.size : 0), 0);

  const saveAll = async () => {
    setZipping(true);
    try {
      const items = files.flatMap((f, i) => {
        const r = results[i];
        return r && 'blob' in r ? [{ name: nameFor(f), blob: r.blob }] : [];
      });
      downloadBlob(await zipBlobs(items), `converted-${fmt.ext}.zip`);
    } finally {
      setZipping(false);
    }
  };

  const single = files.length === 1;

  return (
    <div className="stack">
      <div className="row">
        <FormatSelect value={type} onChange={setType} label="Convert to" />
        <QualityField value={quality} onChange={setQuality} type={type} />
        {!fmt.alpha && <BackgroundField value={background} onChange={setBackground} />}
      </div>

      {done < files.length && <Progress value={done / files.length} label={`Converting ${Math.min(done + 1, files.length)} of ${files.length}`} />}

      <Stats>
        <Stat label={single ? 'Original' : 'Originals'} value={formatBytes(beforeTotal)} />
        <Stat label={fmt.label} value={done === files.length && afterTotal ? formatBytes(afterTotal) : '…'} />
        <Stat label="Change" value={done === files.length && afterTotal ? percentChange(beforeTotal, afterTotal) : '…'} />
      </Stats>

      {single && first && 'error' in first && <Notice tone="error">{first.error}</Notice>}
      {single && first && 'blob' in first && (
        <>
          <div className="preview">{previewUrl && <img src={previewUrl} alt={`${files[0].name} as ${fmt.label}`} />}</div>
          <p className="small muted">
            {first.w} × {first.h} px
          </p>
        </>
      )}

      {!single && (
        <div className="scroll-x">
          <table className="table img-table">
            <thead>
              <tr>
                <th>File</th>
                <th className="num">Size</th>
                <th className="num">Before</th>
                <th className="num">After</th>
                <th className="num">Save</th>
              </tr>
            </thead>
            <tbody>
              {files.map((f, i) => {
                const r = results[i];
                return (
                  <tr key={`${f.name}-${i}`}>
                    <td className="name">{f.name}</td>
                    <td className="num">{r && 'blob' in r ? `${r.w} × ${r.h}` : ''}</td>
                    <td className="num">{formatBytes(f.size)}</td>
                    <td className="num">{r ? ('blob' in r ? formatBytes(r.blob.size) : 'Failed') : '…'}</td>
                    <td className="num">
                      {r && 'blob' in r && (
                        <button type="button" className="btn ghost sm" onClick={() => downloadBlob(r.blob, nameFor(f))}>
                          {fmt.label}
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
      {!single &&
        results.map((r, i) =>
          r && 'error' in r ? (
            <Notice key={i} tone="error">
              {r.error}
            </Notice>
          ) : null,
        )}

      <Actions>
        {single ? (
          <button className="btn" disabled={!first || !('blob' in first)} onClick={() => first && 'blob' in first && downloadBlob(first.blob, nameFor(files[0]))}>
            Download {fmt.label}
          </button>
        ) : (
          <button className="btn" disabled={done < files.length || !okCount || zipping} onClick={saveAll}>
            {zipping ? 'Making ZIP…' : `Download ${okCount} as ZIP`}
          </button>
        )}
        <button
          className="btn ghost"
          onClick={() => {
            setFiles([]);
            setResults([]);
          }}
        >
          Choose other images
        </button>
      </Actions>
    </div>
  );
}

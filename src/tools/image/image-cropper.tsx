import { useEffect, useState } from 'react';
import { Actions, Dropzone, Notice, downloadBlob } from '../../components/ui';
import { AspectPicker, CropBox, CropFields, cropCanvas, fitAspect, ratioOf, type AspectId, type Rect } from '../../lib/image-crop';
import { encode, formatOf, keepFormat, outputName, sizeOf } from '../../lib/image-kit';
import { BackgroundField, FormatSelect, QualityField, useDecoded } from '../../lib/image-ui';

export default function ImageCropper() {
  const [file, setFile] = useState<File | null>(null);
  const { img, error } = useDecoded(file);
  const [aspect, setAspect] = useState<AspectId>('free');
  const [rect, setRect] = useState<Rect>({ x: 0, y: 0, w: 1, h: 1 });
  const [type, setType] = useState('keep');
  const [quality, setQuality] = useState(92);
  const [background, setBackground] = useState('#ffffff');
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState('');

  const size = img ? sizeOf(img) : { w: 1, h: 1 };

  useEffect(() => {
    if (!img) return;
    const s = sizeOf(img);
    setAspect('free');
    setRect({ x: Math.round(s.w * 0.1), y: Math.round(s.h * 0.1), w: Math.round(s.w * 0.8), h: Math.round(s.h * 0.8) });
  }, [img]);

  if (!file) return <Dropzone accept="image/*" hint="JPG, PNG, WebP, GIF, AVIF or SVG" onFiles={(f) => setFile(f[0])} />;
  if (error)
    return (
      <div className="stack">
        <Notice tone="error">{error}</Notice>
        <Actions>
          <button className="btn ghost" onClick={() => setFile(null)}>
            Choose another file
          </button>
        </Actions>
      </div>
    );
  if (!img) return <p className="busy">Reading image</p>;

  const ratio = ratioOf(aspect);
  const fmt = type === 'keep' ? keepFormat(file) : formatOf(type);

  const pickAspect = (a: AspectId) => {
    setAspect(a);
    const r = ratioOf(a);
    if (r) setRect(fitAspect(size.w, size.h, r, rect));
  };

  const save = async () => {
    setBusy(true);
    setFail('');
    try {
      const canvas = cropCanvas(img, rect, fmt.alpha ? undefined : background);
      const blob = await encode(canvas, fmt.type, quality / 100);
      canvas.width = 0;
      downloadBlob(blob, outputName(file, '-cropped', fmt.ext));
    } catch (e) {
      setFail(e instanceof Error ? e.message : 'The image could not be cropped.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack">
      <AspectPicker value={aspect} onChange={pickAspect} />
      <CropBox image={img} width={size.w} height={size.h} rect={rect} ratio={ratio} onChange={setRect} />
      <CropFields rect={rect} width={size.w} height={size.h} ratio={ratio} onChange={setRect} />
      <div className="actions">
        <button type="button" className="btn ghost sm" onClick={() => setRect(fitAspect(size.w, size.h, ratio))}>
          {ratio ? 'Largest area' : 'Select all'}
        </button>
        <span className="small muted">
          Source {size.w} × {size.h} px · Crop {rect.w} × {rect.h} px
        </span>
      </div>
      <div className="row">
        <FormatSelect value={type} onChange={setType} keep />
        <QualityField value={quality} onChange={setQuality} type={fmt.type} />
        {!fmt.alpha && <BackgroundField value={background} onChange={setBackground} />}
      </div>
      {fail && <Notice tone="error">{fail}</Notice>}
      <Actions>
        <button className="btn" disabled={busy} onClick={save}>
          {busy ? 'Saving…' : `Download ${fmt.label}`}
        </button>
        <button className="btn ghost" onClick={() => setFile(null)}>
          Choose another file
        </button>
      </Actions>
    </div>
  );
}

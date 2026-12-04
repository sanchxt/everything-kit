import { useEffect, useMemo, useState } from 'react';
import { Actions, Check, Dropzone, Field, Notice, Segmented, downloadBlob } from '../../components/ui';
import { encode, fitWithin, formatOf, keepFormat, mirror, orient, orientedSize, outputName, scaleImage, sizeOf, turn, upright, type Orientation } from '../../lib/image-kit';
import { BackgroundField, CanvasView, FormatSelect, QualityField, useDecoded } from '../../lib/image-ui';

type Edge = 'expand' | 'crop';

export default function RotateFlipImage() {
  const [file, setFile] = useState<File | null>(null);
  const { img, error } = useDecoded(file);
  const [o, setO] = useState<Orientation>(upright);
  const [angle, setAngle] = useState(0);
  const [edge, setEdge] = useState<Edge>('expand');
  const [fill, setFill] = useState(false);
  const [background, setBackground] = useState('#ffffff');
  const [type, setType] = useState('keep');
  const [quality, setQuality] = useState(92);
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState('');

  const base = useMemo(() => {
    if (!img) return null;
    const s = sizeOf(img);
    const t = fitWithin(s.w, s.h, 1000, 1000);
    return scaleImage(img, t.w, t.h);
  }, [img]);

  useEffect(() => {
    setO(upright);
    setAngle(0);
  }, [img]);

  const fmt = file ? (type === 'keep' ? keepFormat(file) : formatOf(type)) : formatOf('image/png');
  const corners = angle !== 0 && edge === 'expand';
  const bg = !fmt.alpha || (corners && fill) ? background : undefined;

  const preview = useMemo(() => (base ? orient(base, o, angle, edge === 'expand', bg) : null), [base, o, angle, edge, bg]);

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

  const src = sizeOf(img);
  const outSize = orientedSize(src.w, src.h, o, angle, edge === 'expand');

  const save = async () => {
    setBusy(true);
    setFail('');
    try {
      const canvas = orient(img, o, angle, edge === 'expand', bg);
      const blob = await encode(canvas, fmt.type, quality / 100);
      canvas.width = 0;
      downloadBlob(blob, outputName(file, '-rotated', fmt.ext));
    } catch (e) {
      setFail(e instanceof Error ? e.message : 'The image could not be saved.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack">
      <div className="actions">
        <button type="button" className="btn ghost sm" onClick={() => setO(turn(o, -90))}>
          Rotate left
        </button>
        <button type="button" className="btn ghost sm" onClick={() => setO(turn(o, 90))}>
          Rotate right
        </button>
        <button type="button" className="btn ghost sm" onClick={() => setO(turn(o, 180))}>
          Rotate 180°
        </button>
        <button type="button" className="btn ghost sm" onClick={() => setO(mirror(o, 'h'))}>
          Flip horizontal
        </button>
        <button type="button" className="btn ghost sm" onClick={() => setO(mirror(o, 'v'))}>
          Flip vertical
        </button>
        <button
          type="button"
          className="linkish"
          onClick={() => {
            setO(upright);
            setAngle(0);
          }}
        >
          Reset
        </button>
      </div>

      <div className="row">
        <Field label={`Straighten: ${angle}°`}>
          <input type="range" min={-45} max={45} step={0.5} value={angle} onChange={(e) => setAngle(+e.target.value)} />
        </Field>
        <Field label="Exact angle">
          <input className="input" type="number" min={-180} max={180} step={0.1} value={angle} onChange={(e) => setAngle(Math.max(-180, Math.min(180, +e.target.value || 0)))} />
        </Field>
      </div>
      {angle !== 0 && (
        <div className="row">
          <Segmented
            label="Edges after straightening"
            value={edge}
            onChange={setEdge}
            options={[
              { value: 'expand', label: 'Expand canvas' },
              { value: 'crop', label: 'Crop to fit' },
            ]}
          />
          {edge === 'expand' && fmt.alpha && (
            <Check checked={fill} onChange={setFill}>
              Fill corners with a colour
            </Check>
          )}
        </div>
      )}

      <CanvasView className="img-stage" canvas={preview} label="Preview" />
      <p className="small muted">
        Output {outSize.w} × {outSize.h} px
      </p>

      <div className="row">
        <FormatSelect value={type} onChange={setType} keep />
        <QualityField value={quality} onChange={setQuality} type={fmt.type} />
        {bg !== undefined && <BackgroundField value={background} onChange={setBackground} hint={fmt.alpha ? 'Colour of the new corners.' : undefined} />}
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

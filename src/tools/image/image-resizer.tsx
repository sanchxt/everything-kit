import { useEffect, useState } from 'react';
import { Actions, Check, Dropzone, Field, Notice, Segmented, Stat, Stats, downloadBlob, formatBytes, useObjectUrl } from '../../components/ui';
import { makeCanvas } from '../../lib/files';
import { encode, formatOf, keepFormat, outputName, scaleImage, sizeOf, type Pic } from '../../lib/image-kit';
import { BackgroundField, Chips, FormatSelect, QualityField, useDecoded } from '../../lib/image-ui';

type Mode = 'px' | 'pct';
type Fit = 'stretch' | 'cover' | 'contain';

const MAX_SIDE = 16384;
const MAX_AREA = 120_000_000;

const presets: { label: string; pct?: number; w?: number; h?: number }[] = [
  { label: '50%', pct: 50 },
  { label: '25%', pct: 25 },
  { label: '1920 wide', w: 1920 },
  { label: '1280 wide', w: 1280 },
  { label: '1080 wide', w: 1080 },
  { label: '1080 × 1080', w: 1080, h: 1080 },
  { label: '600 × 600 (2 × 2 in passport)', w: 600, h: 600 },
  { label: '413 × 531 (35 × 45 mm passport)', w: 413, h: 531 },
];

function render(img: Pic, W: number, H: number, fit: Fit, background?: string) {
  const { w, h } = sizeOf(img);
  if (fit === 'stretch') return scaleImage(img, W, H, background);
  if (fit === 'cover') {
    const s = Math.max(W / w, H / h);
    const rw = W / s;
    const rh = H / s;
    return scaleImage(img, W, H, background, { x: (w - rw) / 2, y: (h - rh) / 2, w: rw, h: rh });
  }
  const s = Math.min(W / w, H / h);
  const dw = Math.max(1, Math.round(w * s));
  const dh = Math.max(1, Math.round(h * s));
  const inner = scaleImage(img, dw, dh);
  const out = makeCanvas(W, H);
  if (background) {
    out.ctx.fillStyle = background;
    out.ctx.fillRect(0, 0, W, H);
  }
  out.ctx.drawImage(inner, Math.round((W - dw) / 2), Math.round((H - dh) / 2));
  inner.width = 0;
  return out.canvas;
}

export default function ImageResizer() {
  const [file, setFile] = useState<File | null>(null);
  const { img, error } = useDecoded(file);
  const [mode, setMode] = useState<Mode>('px');
  const [width, setWidth] = useState(0);
  const [height, setHeight] = useState(0);
  const [lock, setLock] = useState(true);
  const [pct, setPct] = useState(50);
  const [fit, setFit] = useState<Fit>('cover');
  const [type, setType] = useState('keep');
  const [quality, setQuality] = useState(90);
  const [background, setBackground] = useState('#ffffff');
  const [transparentPad, setTransparentPad] = useState(true);
  const [out, setOut] = useState<Blob | null>(null);
  const [fail, setFail] = useState('');
  const [busy, setBusy] = useState(false);
  const url = useObjectUrl(out);

  const src = img ? sizeOf(img) : { w: 1, h: 1 };

  useEffect(() => {
    if (!img) return;
    const s = sizeOf(img);
    setWidth(s.w);
    setHeight(s.h);
  }, [img]);

  const target =
    mode === 'pct'
      ? { w: Math.max(1, Math.round((src.w * pct) / 100)), h: Math.max(1, Math.round((src.h * pct) / 100)) }
      : { w: Math.max(1, Math.round(width || 1)), h: Math.max(1, Math.round(height || 1)) };
  const ratioKept = mode === 'pct' || lock;
  const fmt = file ? (type === 'keep' ? keepFormat(file) : formatOf(type)) : formatOf('image/png');
  const tooBig = target.w > MAX_SIDE || target.h > MAX_SIDE || target.w * target.h > MAX_AREA;
  const blank = mode === 'px' && (!width || !height);

  useEffect(() => {
    if (!img || !file || tooBig || blank) return;
    let stale = false;
    setBusy(true);
    setFail('');
    const timer = setTimeout(async () => {
      try {
        const effectiveFit: Fit = ratioKept ? 'stretch' : fit;
        const padBg = effectiveFit === 'contain' && !(fmt.alpha && transparentPad) ? background : undefined;
        const canvas = render(img, target.w, target.h, effectiveFit, fmt.alpha ? padBg : background);
        const blob = await encode(canvas, fmt.type, quality / 100);
        canvas.width = 0;
        if (!stale) setOut(blob);
      } catch (e) {
        if (!stale) setFail(e instanceof Error ? e.message : 'The image could not be resized.');
      } finally {
        if (!stale) setBusy(false);
      }
    }, 250);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [img, file, target.w, target.h, ratioKept, fit, fmt.type, fmt.alpha, quality, background, transparentPad, tooBig, blank]);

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

  const setW = (v: number) => {
    setWidth(v);
    if (lock) setHeight(Math.max(1, Math.round((v * src.h) / src.w)));
  };
  const setH = (v: number) => {
    setHeight(v);
    if (lock) setWidth(Math.max(1, Math.round((v * src.w) / src.h)));
  };

  const applyPreset = (p: (typeof presets)[number]) => {
    if (p.pct) {
      setMode('pct');
      setPct(p.pct);
      return;
    }
    setMode('px');
    if (p.w && p.h) {
      setLock(false);
      setWidth(p.w);
      setHeight(p.h);
      setFit('cover');
    } else if (p.w) {
      setLock(true);
      setWidth(p.w);
      setHeight(Math.max(1, Math.round((p.w * src.h) / src.w)));
    }
  };

  const showBg = !fmt.alpha || (!ratioKept && fit === 'contain' && !transparentPad);

  return (
    <div className="stack">
      <Chips>
        {presets.map((p) => (
          <button key={p.label} type="button" className="chip" onClick={() => applyPreset(p)}>
            {p.label}
          </button>
        ))}
      </Chips>

      <div className="row">
        <Segmented
          label="Resize by"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'px', label: 'Pixels' },
            { value: 'pct', label: 'Percentage' },
          ]}
        />
      </div>

      {mode === 'px' ? (
        <div className="row">
          <Field label="Width (px)">
            <input className="input" type="number" min={1} value={width || ''} onChange={(e) => setW(+e.target.value)} />
          </Field>
          <Field label="Height (px)">
            <input className="input" type="number" min={1} value={height || ''} onChange={(e) => setH(+e.target.value)} />
          </Field>
          <Check
            checked={lock}
            onChange={(v) => {
              setLock(v);
              if (v) setHeight(Math.max(1, Math.round((width * src.h) / src.w)));
            }}
          >
            Keep aspect ratio
          </Check>
        </div>
      ) : (
        <Field label={`Scale: ${pct}%`}>
          <input type="range" min={1} max={400} value={pct} onChange={(e) => setPct(+e.target.value)} />
        </Field>
      )}

      {!ratioKept && (
        <div className="row">
          <Field label="When the shape changes">
            <select className="select" value={fit} onChange={(e) => setFit(e.target.value as Fit)}>
              <option value="cover">Crop to fill</option>
              <option value="contain">Fit inside and pad</option>
              <option value="stretch">Stretch</option>
            </select>
          </Field>
          {fit === 'contain' && fmt.alpha && (
            <Check checked={transparentPad} onChange={setTransparentPad}>
              Transparent padding
            </Check>
          )}
        </div>
      )}

      <div className="row">
        <FormatSelect value={type} onChange={setType} keep />
        <QualityField value={quality} onChange={setQuality} type={fmt.type} />
        {showBg && <BackgroundField value={background} onChange={setBackground} hint={fmt.alpha ? 'Colour of the padding.' : undefined} />}
      </div>

      <Stats>
        <Stat label="Original" value={`${src.w} × ${src.h}`} />
        <Stat label="New size" value={`${target.w} × ${target.h}`} />
        <Stat label="File size" value={out && !busy ? formatBytes(out.size) : '…'} />
      </Stats>

      {tooBig && <Notice tone="error">That is larger than browsers can draw. Keep each side under {MAX_SIDE} px.</Notice>}
      {fail && <Notice tone="error">{fail}</Notice>}
      <div className="preview">{url && <img src={url} alt={`${file.name} resized to ${target.w} by ${target.h}`} />}</div>

      <Actions>
        <button className="btn" disabled={!out || busy || tooBig || blank} onClick={() => out && downloadBlob(out, outputName(file, `-${target.w}x${target.h}`, fmt.ext))}>
          Download {fmt.label}
        </button>
        <button
          className="btn ghost"
          onClick={() => {
            setFile(null);
            setOut(null);
          }}
        >
          Choose another file
        </button>
      </Actions>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Link } from 'react-router-dom';
import { Busy, Check, Dropzone, Field, Notice, Range, Segmented, Stat, Stats, downloadBlob } from '../components/ui';
import { baseName, canvasToBlob, loadImage, makeCanvas } from '../lib/files';
import { aspectLabel, coverGeometry, renderFrame, type Backdrop, type FitMode } from '../lib/social-render';
import { getSocialSize, socialSizes, type SocialSize } from './data/social-sizes';
import '../styles/social.css';

type Format = 'jpg' | 'png';

let kept: File | null = null;

const PREVIEW_MAX = 960;

function SizeLinks({ current }: { current: SocialSize }) {
  const same = socialSizes.filter((x) => x.platform === current.platform);
  return (
    <div className="social-links">
      {same.length > 1 && (
        <div className="field">
          <span>{`${current.platform} sizes`}</span>
          <div className="chips">
            {same.map((x) => (
              <Link key={x.id} to={`/tools/${x.id}`} className={`chip${x.id === current.id ? ' on' : ''}`} aria-current={x.id === current.id ? 'page' : undefined}>
                {x.name.replace(`${x.platform} `, '').replace(/ Size$/, '')} · {x.width}×{x.height}
              </Link>
            ))}
          </div>
        </div>
      )}
      <div className="field">
        <span>All sizes</span>
        <div className="chips">
          {socialSizes.map((x) => (
            <Link key={x.id} to={`/tools/${x.id}`} className={`chip${x.id === current.id ? ' on' : ''}`} aria-current={x.id === current.id ? 'page' : undefined}>
              {x.name.replace(/ Size$/, '')}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

function Editor({ sz }: { sz: SocialSize }) {
  const W = sz.width;
  const H = sz.height;
  const [file, setFile] = useState<File | null>(kept);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<FitMode>('fill');
  const [zoom, setZoom] = useState(1);
  const [center, setCenter] = useState({ cx: 0.5, cy: 0.5 });
  const [backdrop, setBackdrop] = useState<Backdrop>('blur');
  const [color, setColor] = useState('#ffffff');
  const [format, setFormat] = useState<Format>('jpg');
  const [quality, setQuality] = useState(90);
  const [showSafe, setShowSafe] = useState(true);
  const [busy, setBusy] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null);

  const k = Math.min(1, PREVIEW_MAX / Math.max(W, H));
  const pw = Math.round(W * k);
  const ph = Math.round(H * k);

  useEffect(() => {
    kept = file;
    if (!file) return setImg(null);
    let stale = false;
    setError('');
    loadImage(file)
      .then((i) => {
        if (stale) return;
        setImg(i);
        setZoom(1);
        setCenter({ cx: 0.5, cy: 0.5 });
      })
      .catch(() => {
        if (stale) return;
        setImg(null);
        setError('This file could not be read as an image. Try a JPG, PNG or WebP.');
      });
    return () => {
      stale = true;
    };
  }, [file]);

  const proxy = useMemo(() => {
    if (!img) return null;
    const limit = Math.max(pw, ph) * 2;
    const s = Math.min(1, limit / Math.max(img.naturalWidth, img.naturalHeight));
    if (s >= 1) return img;
    const { canvas: c, ctx } = makeCanvas(img.naturalWidth * s, img.naturalHeight * s);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c;
  }, [img, pw, ph]);

  const transparent = mode === 'fit' && backdrop === 'transparent';
  const outFormat: Format = transparent ? 'png' : format;

  const settings = useMemo(
    () => ({ mode, zoom, cx: center.cx, cy: center.cy, backdrop, color, opaque: outFormat === 'jpg' }),
    [mode, zoom, center, backdrop, color, outFormat],
  );

  useEffect(() => {
    const c = canvas.current;
    if (!c || !proxy) return;
    const id = requestAnimationFrame(() => {
      const ctx = c.getContext('2d')!;
      ctx.setTransform(k, 0, 0, k, 0, 0);
      renderFrame(ctx, proxy, W, H, settings);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    });
    return () => cancelAnimationFrame(id);
  }, [proxy, settings, W, H, k]);

  const geometry = () => (img ? coverGeometry(img.naturalWidth, img.naturalHeight, W, H, zoom, center.cx, center.cy) : null);

  const nudge = (dxTarget: number, dyTarget: number, from = geometry()) => {
    if (!from) return;
    const g = img ? coverGeometry(img.naturalWidth, img.naturalHeight, W, H, zoom, from.cx - dxTarget / from.dw, from.cy - dyTarget / from.dh) : null;
    if (g) setCenter({ cx: g.cx, cy: g.cy });
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (mode !== 'fill' || !img) return;
    const g = geometry();
    if (!g) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, cx: g.cx, cy: g.cy };
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || !img || !frame.current) return;
    const ratio = W / frame.current.getBoundingClientRect().width;
    const g = coverGeometry(img.naturalWidth, img.naturalHeight, W, H, zoom, d.cx, d.cy);
    const next = coverGeometry(img.naturalWidth, img.naturalHeight, W, H, zoom, d.cx - ((e.clientX - d.x) * ratio) / g.dw, d.cy - ((e.clientY - d.y) * ratio) / g.dh);
    setCenter({ cx: next.cx, cy: next.cy });
  };

  const onPointerUp = () => {
    drag.current = null;
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (mode !== 'fill') return;
    const step = (e.shiftKey ? 0.1 : 0.02) * Math.max(W, H);
    const moves: Record<string, [number, number]> = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (moves[e.key]) {
      e.preventDefault();
      nudge(...moves[e.key]);
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      setZoom((z) => Math.min(4, +(z + 0.1).toFixed(2)));
    } else if (e.key === '-') {
      e.preventDefault();
      setZoom((z) => Math.max(1, +(z - 0.1).toFixed(2)));
    }
  };

  const save = async () => {
    if (!img || !file) return;
    setBusy(true);
    setError('');
    try {
      const { canvas: out, ctx } = makeCanvas(W, H);
      renderFrame(ctx, img, W, H, settings);
      const blob = await canvasToBlob(out, outFormat === 'jpg' ? 'image/jpeg' : 'image/png', outFormat === 'jpg' ? quality / 100 : undefined);
      downloadBlob(blob, `${baseName(file.name)}-${sz.id.replace(/^social-/, '')}-${W}x${H}.${outFormat}`);
    } catch {
      setError('Could not save the image. Try a smaller photo.');
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setFile(null);
    setImg(null);
    setError('');
  };

  const info = (
    <Stats>
      <Stat label="Platform" value={sz.platform} />
      <Stat label="Size in pixels" value={`${W} × ${H}`} />
      <Stat label="Aspect ratio" value={aspectLabel(W, H)} />
    </Stats>
  );

  if (!file) {
    return (
      <div className="stack">
        {info}
        <Dropzone accept="image/*" label="Drop a photo here, or click to choose" hint={`JPG, PNG or WebP. It will be fitted to ${W} × ${H}.`} onFiles={(f) => setFile(f[0])} />
        {error && <Notice tone="error">{error}</Notice>}
        <SizeLinks current={sz} />
      </div>
    );
  }

  const scale = img ? (mode === 'fill' ? Math.max(W / img.naturalWidth, H / img.naturalHeight) * zoom : Math.min(W / img.naturalWidth, H / img.naturalHeight)) : 1;
  const safe = sz.safe;

  return (
    <div className="stack">
      {info}
      <div className="split side">
        <div className="stack">
          <div className="field">
            <span>Fit</span>
            <Segmented
              label="Fit"
              value={mode}
              options={[{ value: 'fill', label: 'Fill frame' }, { value: 'fit', label: 'Fit whole photo' }]}
              onChange={setMode}
            />
          </div>
          {mode === 'fill' ? (
            <>
              <Range label="Zoom" value={Math.round(zoom * 100)} min={100} max={400} suffix="%" onChange={(v) => setZoom(v / 100)} />
              <p className="small muted">Drag the photo in the frame to choose what stays in view. Arrow keys work too.</p>
              <button type="button" className="linkish" style={{ justifySelf: 'start' }} onClick={() => { setZoom(1); setCenter({ cx: 0.5, cy: 0.5 }); }}>Re-centre</button>
            </>
          ) : (
            <>
              <div className="field">
                <span>Background</span>
                <Segmented
                  label="Background"
                  value={backdrop}
                  options={[{ value: 'blur', label: 'Blurred photo' }, { value: 'color', label: 'Colour' }, { value: 'transparent', label: 'Transparent' }]}
                  onChange={setBackdrop}
                />
              </div>
              {backdrop === 'color' && (
                <Field label="Background colour">
                  <span className="row" style={{ gap: 8, alignItems: 'center' }}>
                    <input className="input" type="color" value={color} onChange={(e) => setColor(e.target.value)} aria-label="Background colour" />
                    <span className="mono small">{color}</span>
                  </span>
                </Field>
              )}
            </>
          )}
          <div className="field">
            <span>Save as</span>
            <Segmented label="Format" value={outFormat} options={[{ value: 'jpg', label: 'JPG' }, { value: 'png', label: 'PNG' }]} onChange={(v) => { setFormat(v); if (v === 'jpg' && transparent) setBackdrop('blur'); }} />
          </div>
          {transparent && <p className="small muted">A transparent background saves as PNG.</p>}
          {outFormat === 'jpg' && <Range label="JPG quality" value={quality} min={50} max={100} onChange={setQuality} />}
          {safe && <Check checked={showSafe} onChange={setShowSafe}>Show safe area</Check>}
          {img && scale > 1.05 && (
            <Notice>Your photo is {img.naturalWidth} × {img.naturalHeight}, so it is enlarged {Math.round(scale * 100)}% here and may look soft.</Notice>
          )}
          {error && <Notice tone="error">{error}</Notice>}
          <div className="actions">
            <button type="button" className="btn" disabled={!img || busy} onClick={save}>Download {outFormat.toUpperCase()}</button>
            <button type="button" className="btn ghost" onClick={reset}>Choose another photo</button>
          </div>
          {busy && <Busy>Saving</Busy>}
        </div>

        <div className="preview social-stage">
          {img ? (
            <div
              ref={frame}
              className={`social-frame${mode === 'fill' ? ' drag' : ''}`}
              style={{ aspectRatio: `${W} / ${H}`, width: `min(100%, calc(64vh * ${(W / H).toFixed(4)}))` }}
              tabIndex={mode === 'fill' ? 0 : -1}
              role={mode === 'fill' ? 'application' : undefined}
              aria-label={mode === 'fill' ? 'Photo position. Drag, or use arrow keys to move and + or - to zoom.' : `Preview at ${W} × ${H}`}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              onKeyDown={onKeyDown}
            >
              <canvas ref={canvas} width={pw} height={ph} />
              {safe && showSafe && (
                <div
                  className="social-safe"
                  style={{ left: `${(safe.x / W) * 100}%`, top: `${(safe.y / H) * 100}%`, width: `${(safe.w / W) * 100}%`, height: `${(safe.h / H) * 100}%` }}
                >
                  <span>{safe.label}</span>
                </div>
              )}
            </div>
          ) : (
            !error && <Busy>Loading photo</Busy>
          )}
        </div>
      </div>
      <SizeLinks current={sz} />
    </div>
  );
}

export default function SocialImage({ size }: { size: string }) {
  const sz = getSocialSize(size);
  if (!sz) return <Notice tone="error">This size is not set up yet.</Notice>;
  return <Editor key={sz.id} sz={sz} />;
}

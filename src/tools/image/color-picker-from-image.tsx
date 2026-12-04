import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Actions, CopyButton, Dropzone, Notice, Segmented } from '../../components/ui';
import { fitWithin, scaleImage, sizeOf } from '../../lib/image-kit';
import { useDecoded } from '../../lib/image-ui';

type RGB = [number, number, number];

const hex = ([r, g, b]: RGB) => `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
const rgbText = ([r, g, b]: RGB) => `rgb(${r}, ${g}, ${b})`;

function hsl([r, g, b]: RGB) {
  const R = r / 255;
  const G = g / 255;
  const B = b / 255;
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === R ? (G - B) / d + (G < B ? 6 : 0) : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
    h *= 60;
  }
  return `hsl(${Math.round(h)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
}

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function palette(data: Uint8ClampedArray, k: number): { rgb: RGB; share: number }[] {
  const pts: number[] = [];
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 127) pts.push(data[i], data[i + 1], data[i + 2]);
  const n = pts.length / 3;
  if (!n) return [];
  const rand = rng(n * 31 + 7);
  const cents: number[] = [];
  const first = Math.floor(rand() * n) * 3;
  cents.push(pts[first], pts[first + 1], pts[first + 2]);
  const dist = new Float64Array(n).fill(Infinity);
  while (cents.length / 3 < Math.min(k, n)) {
    const c = cents.length - 3;
    let total = 0;
    for (let i = 0; i < n; i++) {
      const dr = pts[i * 3] - cents[c];
      const dg = pts[i * 3 + 1] - cents[c + 1];
      const db = pts[i * 3 + 2] - cents[c + 2];
      dist[i] = Math.min(dist[i], dr * dr + dg * dg + db * db);
      total += dist[i];
    }
    if (!total) break;
    let t = rand() * total;
    let pick = 0;
    for (; pick < n - 1; pick++) {
      t -= dist[pick];
      if (t <= 0) break;
    }
    cents.push(pts[pick * 3], pts[pick * 3 + 1], pts[pick * 3 + 2]);
  }
  const kk = cents.length / 3;
  const assign = new Int32Array(n);
  for (let iter = 0; iter < 12; iter++) {
    const sums = new Float64Array(kk * 4);
    for (let i = 0; i < n; i++) {
      let best = 0;
      let bd = Infinity;
      for (let c = 0; c < kk; c++) {
        const dr = pts[i * 3] - cents[c * 3];
        const dg = pts[i * 3 + 1] - cents[c * 3 + 1];
        const db = pts[i * 3 + 2] - cents[c * 3 + 2];
        const d = dr * dr + dg * dg + db * db;
        if (d < bd) {
          bd = d;
          best = c;
        }
      }
      assign[i] = best;
      sums[best * 4] += pts[i * 3];
      sums[best * 4 + 1] += pts[i * 3 + 1];
      sums[best * 4 + 2] += pts[i * 3 + 2];
      sums[best * 4 + 3]++;
    }
    let moved = 0;
    for (let c = 0; c < kk; c++) {
      const cnt = sums[c * 4 + 3];
      if (!cnt) continue;
      for (let j = 0; j < 3; j++) {
        const v = sums[c * 4 + j] / cnt;
        moved += Math.abs(v - cents[c * 3 + j]);
        cents[c * 3 + j] = v;
      }
    }
    if (moved < 1) break;
  }
  const counts = new Array<number>(kk).fill(0);
  for (let i = 0; i < n; i++) counts[assign[i]]++;
  const merged: { c: number[]; count: number }[] = [];
  counts
    .map((count, c) => ({ c: [cents[c * 3], cents[c * 3 + 1], cents[c * 3 + 2]], count }))
    .sort((a, b) => b.count - a.count)
    .forEach((p) => {
      const near = merged.find((m) => Math.hypot(m.c[0] - p.c[0], m.c[1] - p.c[1], m.c[2] - p.c[2]) < 24);
      if (!near) return merged.push(p);
      const t = near.count + p.count;
      near.c = near.c.map((v, j) => (v * near.count + p.c[j] * p.count) / t);
      near.count = t;
    });
  return merged
    .map((m) => ({ rgb: m.c.map((v) => Math.round(v)) as RGB, share: m.count / n }))
    .filter((p) => p.share > 0.004)
    .sort((a, b) => b.share - a.share);
}

const LOUPE = 15;
const CELL = 12;

export default function ColorPickerFromImage() {
  const [file, setFile] = useState<File | null>(null);
  const { img, error } = useDecoded(file);
  const view = useRef<HTMLCanvasElement>(null);
  const loupe = useRef<HTMLCanvasElement>(null);
  const [pixels, setPixels] = useState<ImageData | null>(null);
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const [picked, setPicked] = useState<RGB[]>([]);
  const [count, setCount] = useState(8);

  const work = useMemo(() => {
    if (!img) return null;
    const s = sizeOf(img);
    const t = fitWithin(s.w, s.h, 2400, 2400);
    return scaleImage(img, t.w, t.h);
  }, [img]);

  useEffect(() => {
    if (!work || !view.current) return;
    const c = view.current;
    c.width = work.width;
    c.height = work.height;
    c.getContext('2d')!.drawImage(work, 0, 0);
    setPixels(work.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, work.width, work.height));
    setAt({ x: Math.floor(work.width / 2), y: Math.floor(work.height / 2) });
  }, [work]);

  const colours = useMemo(() => {
    if (!work) return [];
    const t = fitWithin(work.width, work.height, 120, 120);
    const small = scaleImage(work, t.w, t.h);
    return palette(small.getContext('2d')!.getImageData(0, 0, t.w, t.h).data, count);
  }, [work, count]);

  const colourAt = (x: number, y: number): RGB | null => {
    if (!pixels || x < 0 || y < 0 || x >= pixels.width || y >= pixels.height) return null;
    const i = (y * pixels.width + x) * 4;
    return [pixels.data[i], pixels.data[i + 1], pixels.data[i + 2]];
  };

  const current = at ? colourAt(at.x, at.y) : null;

  useEffect(() => {
    const c = loupe.current;
    if (!c || !pixels || !at) return;
    const size = LOUPE * CELL;
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, size, size);
    const half = Math.floor(LOUPE / 2);
    for (let j = 0; j < LOUPE; j++) {
      for (let i = 0; i < LOUPE; i++) {
        const col = colourAt(at.x - half + i, at.y - half + j);
        if (!col) continue;
        ctx.fillStyle = hex(col);
        ctx.fillRect(i * CELL, j * CELL, CELL - 1, CELL - 1);
      }
    }
    ctx.strokeStyle = getComputedStyle(c).getPropertyValue('--accent').trim() || 'red';
    ctx.lineWidth = 2;
    ctx.strokeRect(half * CELL - 1, half * CELL - 1, CELL + 1, CELL + 1);
  }, [pixels, at]);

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

  const locate = (e: { currentTarget: HTMLCanvasElement; clientX: number; clientY: number }) => {
    const c = e.currentTarget;
    const r = c.getBoundingClientRect();
    return {
      x: Math.min(c.width - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * c.width))),
      y: Math.min(c.height - 1, Math.max(0, Math.floor(((e.clientY - r.top) / r.height) * c.height))),
    };
  };

  const pick = (col: RGB | null) => {
    if (!col) return;
    setPicked((p) => [col, ...p.filter((q) => hex(q) !== hex(col))].slice(0, 24));
  };

  const key = (e: KeyboardEvent<HTMLCanvasElement>) => {
    if (!at || !pixels) return;
    const step = e.shiftKey ? 10 : 1;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (d) {
      e.preventDefault();
      setAt({ x: Math.min(pixels.width - 1, Math.max(0, at.x + d[0])), y: Math.min(pixels.height - 1, Math.max(0, at.y + d[1])) });
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      pick(current);
    }
  };

  return (
    <div className="stack">
      <div className="split side">
        <div className="stack">
          <canvas ref={loupe} className="loupe" aria-hidden="true" />
          {current && (
            <div className="pick-now">
              <i className="pick-chip" style={{ background: hex(current) }} />
              <div className="pick-codes" aria-live="polite">
                <b>{hex(current).toUpperCase()}</b>
                <span>{rgbText(current)}</span>
                <span>{hsl(current)}</span>
              </div>
            </div>
          )}
          <p className="small muted">Move over the image to look closely. Click or tap to keep a colour. With the keyboard, use the arrow keys and press Enter.</p>
          {picked.length > 0 && (
            <div className="stack tight">
              <div className="actions">
                <b className="small">Picked colours</b>
                <CopyButton text={picked.map(hex).join('\n')} label="Copy all HEX" className="linkish" />
                <button type="button" className="linkish" onClick={() => setPicked([])}>
                  Clear
                </button>
              </div>
              <ul className="pick-list">
                {picked.map((c) => (
                  <li key={hex(c)}>
                    <i className="pick-chip" style={{ background: hex(c) }} />
                    <div className="pick-codes">
                      <CopyButton text={hex(c).toUpperCase()} label={hex(c).toUpperCase()} className="" />
                      <CopyButton text={rgbText(c)} label={rgbText(c)} className="" />
                      <CopyButton text={hsl(c)} label={hsl(c)} className="" />
                    </div>
                    <button type="button" className="linkish" aria-label={`Remove ${hex(c)}`} onClick={() => setPicked((p) => p.filter((q) => hex(q) !== hex(c)))}>
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <div className="pick-stage">
          <canvas
            ref={view}
            tabIndex={0}
            aria-label="Image. Use the arrow keys to move the picker and Enter to keep a colour."
            onPointerMove={(e) => setAt(locate(e))}
            onPointerDown={(e) => setAt(locate(e))}
            onClick={(e) => {
              const p = locate(e);
              setAt(p);
              pick(colourAt(p.x, p.y));
            }}
            onKeyDown={key}
          />
        </div>
      </div>

      <div className="stack tight">
        <div className="actions">
          <b>Main colours</b>
          <Segmented label="Number of colours" value={count} onChange={setCount} options={[6, 8]} />
          <CopyButton text={colours.map((c) => hex(c.rgb)).join('\n')} label="Copy all" className="linkish" />
        </div>
        <div className="palette-row">
          {colours.map((c) => (
            <button key={hex(c.rgb)} type="button" title="Add to picked colours" onClick={() => pick(c.rgb)}>
              <i style={{ background: hex(c.rgb) }} />
              <span>{hex(c.rgb).toUpperCase()}</span>
              <span>{Math.round(c.share * 100)}%</span>
            </button>
          ))}
        </div>
      </div>

      <Actions>
        <button
          className="btn ghost"
          onClick={() => {
            setFile(null);
            setPixels(null);
            setAt(null);
          }}
        >
          Choose another image
        </button>
      </Actions>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Actions, Busy, Dropzone, Field, Notice, Segmented, downloadBlob } from '../../components/ui';
import { adjustControls, applyAdjust, filterPresets, isNeutral, neutral, presetAdjust, type Adjust } from '../../lib/image-adjust';
import { AspectPicker, CropBox, CropFields, cropCanvas, fitAspect, mirrorRect, ratioOf, turnRect, type AspectId, type Rect } from '../../lib/image-crop';
import { encode, fitWithin, flatten, formatOf, mirror, orient, orientedSize, outputFormats, outputName, scaleImage, sizeOf, turn, upright, type Orientation } from '../../lib/image-kit';
import { BackgroundField, CanvasView, QualityField, useDecoded } from '../../lib/image-ui';

type Tab = 'crop' | 'rotate' | 'adjust' | 'filters';
type Edit = { o: Orientation; crop: Rect | null; adj: Adjust; preset: string };

const blank: Edit = { o: upright, crop: null, adj: neutral, preset: 'none' };
const PREVIEW = 1200;
const LIMIT = 60;

function scaled(r: Rect, k: number): Rect {
  return { x: Math.round(r.x * k), y: Math.round(r.y * k), w: Math.max(1, Math.round(r.w * k)), h: Math.max(1, Math.round(r.h * k)) };
}

export default function PhotoEditor() {
  const [file, setFile] = useState<File | null>(null);
  const { img, error } = useDecoded(file);
  const [tab, setTab] = useState<Tab>('adjust');
  const [hist, setHist] = useState<{ list: Edit[]; i: number }>({ list: [blank], i: 0 });
  const last = useRef({ key: '', t: 0 });
  const [aspect, setAspect] = useState<AspectId>('free');
  const [comparing, setComparing] = useState(false);
  const [type, setType] = useState('image/jpeg');
  const [quality, setQuality] = useState(92);
  const [background, setBackground] = useState('#ffffff');
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState('');

  const edit = hist.list[hist.i];

  useEffect(() => {
    setHist({ list: [blank], i: 0 });
    setAspect('free');
    if (img) setType(file?.type === 'image/png' ? 'image/png' : 'image/jpeg');
  }, [img]);

  const full = img ? sizeOf(img) : { w: 1, h: 1 };
  const oriented = orientedSize(full.w, full.h, edit.o);

  const base = useMemo(() => {
    if (!img) return null;
    const t = fitWithin(full.w, full.h, PREVIEW, PREVIEW);
    return scaleImage(img, t.w, t.h);
  }, [img]);
  const k = base ? base.width / full.w : 1;

  const orientedPreview = useMemo(() => (base ? orient(base, edit.o) : null), [base, edit.o]);

  const croppedPreview = useMemo(() => {
    if (!orientedPreview) return null;
    if (!edit.crop) return orientedPreview;
    return cropCanvas(orientedPreview, scaled(edit.crop, k));
  }, [orientedPreview, edit.crop, k]);

  const result = useMemo(() => {
    if (!croppedPreview || tab === 'crop') return null;
    return applyAdjust(croppedPreview, edit.adj);
  }, [croppedPreview, edit.adj, tab]);

  const cropSource = useMemo(() => {
    if (!orientedPreview || tab !== 'crop') return null;
    return applyAdjust(orientedPreview, edit.adj);
  }, [orientedPreview, edit.adj, tab]);

  const thumbs = useMemo(() => {
    if (!croppedPreview || tab !== 'filters') return [];
    const t = fitWithin(croppedPreview.width, croppedPreview.height, 180, 180);
    const small = scaleImage(croppedPreview, t.w, t.h);
    return filterPresets.map((p) => ({ ...p, canvas: applyAdjust(small, presetAdjust(p.id)) }));
  }, [croppedPreview, tab]);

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
  if (!img || !base) return <Busy>Reading image</Busy>;

  const commit = (next: Edit, key = '') => {
    const now = Date.now();
    const merge = !!key && last.current.key === key && now - last.current.t < 900;
    last.current = { key, t: now };
    setHist((h) => {
      const list = h.list.slice(0, h.i + 1);
      if (merge && h.i > 0) list[list.length - 1] = next;
      else list.push(next);
      const trimmed = list.slice(-LIMIT);
      return { list: trimmed, i: trimmed.length - 1 };
    });
  };

  const undo = () => {
    last.current = { key: '', t: 0 };
    setHist((h) => ({ ...h, i: Math.max(0, h.i - 1) }));
  };
  const redo = () => {
    last.current = { key: '', t: 0 };
    setHist((h) => ({ ...h, i: Math.min(h.list.length - 1, h.i + 1) }));
  };

  const rotate = (by: number) => {
    const crop = edit.crop ? turnRect(edit.crop, oriented.w, oriented.h, by) : null;
    commit({ ...edit, o: turn(edit.o, by), crop });
  };
  const flip = (axis: 'h' | 'v') => {
    const crop = edit.crop ? mirrorRect(edit.crop, oriented.w, oriented.h, axis) : null;
    commit({ ...edit, o: mirror(edit.o, axis), crop });
  };

  const ratio = ratioOf(aspect);
  const cropRect = edit.crop ?? { x: 0, y: 0, w: oriented.w, h: oriented.h };
  const setCrop = (r: Rect) => commit({ ...edit, crop: r.x === 0 && r.y === 0 && r.w === oriented.w && r.h === oriented.h ? null : r }, 'crop');
  const pickAspect = (a: AspectId) => {
    setAspect(a);
    const r = ratioOf(a);
    if (r) setCrop(fitAspect(oriented.w, oriented.h, r, edit.crop ?? undefined));
  };

  const setAdj = (key: keyof Adjust, v: number) => commit({ ...edit, adj: { ...edit.adj, [key]: v }, preset: '' }, `adj:${key}`);

  const fmt = formatOf(type);
  const outSize = edit.crop ? { w: edit.crop.w, h: edit.crop.h } : oriented;

  const save = async () => {
    setBusy(true);
    setFail('');
    await new Promise((r) => setTimeout(r, 30));
    try {
      let canvas = orient(img, edit.o);
      if (edit.crop) {
        const c = cropCanvas(canvas, edit.crop);
        canvas.width = 0;
        canvas = c;
      }
      const adjusted = applyAdjust(canvas, edit.adj);
      if (adjusted !== canvas) canvas.width = 0;
      const final = fmt.alpha ? adjusted : flatten(adjusted, background);
      const blob = await encode(final, fmt.type, quality / 100);
      adjusted.width = 0;
      final.width = 0;
      downloadBlob(blob, outputName(file, '-edited', fmt.ext));
    } catch {
      setFail('The full-size image could not be saved. It may be too large for this browser’s memory. Try cropping it, or use a desktop browser.');
    } finally {
      setBusy(false);
    }
  };

  const onKey = (e: KeyboardEvent) => {
    const mod = e.ctrlKey || e.metaKey;
    if (!mod) return;
    const t = e.target as HTMLElement;
    if (t.tagName === 'INPUT' && (t as HTMLInputElement).type !== 'range') return;
    const z = e.key.toLowerCase() === 'z';
    if (z && !e.shiftKey) {
      e.preventDefault();
      undo();
    } else if ((z && e.shiftKey) || e.key.toLowerCase() === 'y') {
      e.preventDefault();
      redo();
    }
  };

  const holdOn = () => setComparing(true);
  const holdOff = () => setComparing(false);
  const changed = hist.list.length > 1 || hist.i > 0;
  const shown = comparing ? base : result;

  return (
    <div className="stack" onKeyDown={onKey}>
      <div className="actions">
        <Segmented
          label="Editing step"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'crop', label: 'Crop' },
            { value: 'rotate', label: 'Rotate' },
            { value: 'adjust', label: 'Adjust' },
            { value: 'filters', label: 'Filters' },
          ]}
        />
        <button type="button" className="btn ghost sm" disabled={hist.i === 0} onClick={undo} title="Ctrl+Z">
          Undo
        </button>
        <button type="button" className="btn ghost sm" disabled={hist.i >= hist.list.length - 1} onClick={redo} title="Ctrl+Shift+Z">
          Redo
        </button>
        <button type="button" className="btn ghost sm" disabled={edit === blank} onClick={() => commit(blank)}>
          Reset
        </button>
        {tab !== 'crop' && (
          <button
            type="button"
            className="btn ghost sm hold"
            aria-pressed={comparing}
            onPointerDown={holdOn}
            onPointerUp={holdOff}
            onPointerLeave={holdOff}
            onPointerCancel={holdOff}
            onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && !e.repeat && holdOn()}
            onKeyUp={(e) => (e.key === ' ' || e.key === 'Enter') && holdOff()}
            onContextMenu={(e) => e.preventDefault()}
          >
            Hold to see original
          </button>
        )}
      </div>

      {tab === 'crop' && cropSource && (
        <div className="stack tight">
          <AspectPicker value={aspect} onChange={pickAspect} />
          <CropBox image={cropSource} width={oriented.w} height={oriented.h} rect={cropRect} ratio={ratio} onChange={setCrop} />
          <CropFields rect={cropRect} width={oriented.w} height={oriented.h} ratio={ratio} onChange={setCrop} />
          <div className="actions">
            <button type="button" className="btn ghost sm" disabled={!edit.crop} onClick={() => commit({ ...edit, crop: null })}>
              Clear crop
            </button>
            <span className="small muted">
              Crop {cropRect.w} × {cropRect.h} px
            </span>
          </div>
        </div>
      )}

      {tab !== 'crop' && <CanvasView className="img-stage" canvas={shown} label={comparing ? 'Original image' : 'Edited image'} />}

      {tab === 'rotate' && (
        <div className="actions">
          <button type="button" className="btn ghost sm" onClick={() => rotate(-90)}>
            Rotate left
          </button>
          <button type="button" className="btn ghost sm" onClick={() => rotate(90)}>
            Rotate right
          </button>
          <button type="button" className="btn ghost sm" onClick={() => rotate(180)}>
            Rotate 180°
          </button>
          <button type="button" className="btn ghost sm" onClick={() => flip('h')}>
            Flip horizontal
          </button>
          <button type="button" className="btn ghost sm" onClick={() => flip('v')}>
            Flip vertical
          </button>
        </div>
      )}

      {tab === 'adjust' && (
        <div className="stack tight">
          <div className="cols">
            {adjustControls.map((c) => (
              <Field key={c.key} label={`${c.label}: ${edit.adj[c.key]}${c.suffix ?? ''}`}>
                <input
                  type="range"
                  min={c.min}
                  max={c.max}
                  value={edit.adj[c.key]}
                  onChange={(e) => setAdj(c.key, +e.target.value)}
                  onDoubleClick={() => setAdj(c.key, 0)}
                />
              </Field>
            ))}
          </div>
          <div className="actions">
            <button type="button" className="btn ghost sm" disabled={isNeutral(edit.adj)} onClick={() => commit({ ...edit, adj: neutral, preset: 'none' })}>
              Reset adjustments
            </button>
            <span className="small muted">Double-click a slider to reset it.</span>
          </div>
        </div>
      )}

      {tab === 'filters' && (
        <div className="thumbs">
          {thumbs.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`thumb${edit.preset === t.id ? ' on' : ''}`}
              aria-pressed={edit.preset === t.id}
              onClick={() => commit({ ...edit, adj: presetAdjust(t.id), preset: t.id })}
            >
              <CanvasView className="page" canvas={t.canvas} label={t.label} />
              <span className="label">{t.label}</span>
            </button>
          ))}
        </div>
      )}

      <p className="small muted">
        Output {outSize.w} × {outSize.h} px. The preview is scaled down for speed; the download uses the full image.
      </p>

      <div className="row">
        <Field label="Save as">
          <select className="select" value={type} onChange={(e) => setType(e.target.value)}>
            {outputFormats().map((f) => (
              <option key={f.type} value={f.type}>
                {f.label}
              </option>
            ))}
          </select>
        </Field>
        <QualityField value={quality} onChange={setQuality} type={type} />
        {!fmt.alpha && <BackgroundField value={background} onChange={setBackground} />}
      </div>
      {fail && <Notice tone="error">{fail}</Notice>}
      <Actions>
        <button className="btn" disabled={busy} onClick={save}>
          {busy ? 'Saving…' : `Download ${fmt.label}`}
        </button>
        <button className="btn ghost" onClick={() => setFile(null)}>
          {changed ? 'Discard and choose another' : 'Choose another file'}
        </button>
        {busy && <Busy>Applying edits to the full image</Busy>}
      </Actions>
    </div>
  );
}

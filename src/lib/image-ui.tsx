import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Field } from '../components/ui';
import { decodeImage, formatOf, outputFormats, release, type Pic } from './image-kit';
import '../styles/image.css';

export function useDecoded(file: File | null) {
  const [img, setImg] = useState<Pic | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    setImg(null);
    setError('');
    if (!file) return;
    let stale = false;
    let got: Pic | null = null;
    decodeImage(file)
      .then((i) => {
        got = i;
        if (stale) release(i);
        else setImg(i);
      })
      .catch((e: Error) => !stale && setError(e.message));
    return () => {
      stale = true;
      release(got);
    };
  }, [file]);
  return { img, error };
}

export function FormatSelect({
  value,
  onChange,
  keep,
  label = 'Save as',
}: {
  value: string;
  onChange: (v: string) => void;
  keep?: boolean;
  label?: string;
}) {
  return (
    <Field label={label}>
      <select className="select" value={value} onChange={(e) => onChange(e.target.value)}>
        {keep && <option value="keep">Same as original</option>}
        {outputFormats().map((f) => (
          <option key={f.type} value={f.type}>
            {f.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function QualityField({ value, onChange, type }: { value: number; onChange: (v: number) => void; type?: string }) {
  const lossy = !type || type === 'keep' || formatOf(type).lossy;
  return (
    <Field label={`Quality: ${value}`} hint={lossy ? undefined : 'PNG is lossless, so quality has no effect.'}>
      <input type="range" min={10} max={100} value={value} disabled={!lossy} onChange={(e) => onChange(+e.target.value)} />
    </Field>
  );
}

export function BackgroundField({ value, onChange, hint }: { value: string; onChange: (v: string) => void; hint?: string }) {
  return (
    <Field label="Background" hint={hint ?? 'Fills transparent areas, since this format has no transparency.'}>
      <input className="input" type="color" value={value} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

export function Compare({ before, after, alt = '' }: { before: string; after: string; alt?: string }) {
  const [pos, setPos] = useState(50);
  return (
    <div className="stack tight">
      <div className="preview img-compare">
        <div className="img-compare-frame">
          <img src={before} alt={alt ? `${alt}, before` : 'Before'} draggable={false} />
          <img className="img-compare-after" src={after} alt={alt ? `${alt}, after` : 'After'} draggable={false} style={{ clipPath: `inset(0 0 0 ${pos}%)` }} />
          <i className="img-compare-line" style={{ left: `${pos}%` }} />
        </div>
      </div>
      <div className="img-compare-bar">
        <span className="small muted">Before</span>
        <input type="range" min={0} max={100} value={pos} aria-label="Before and after divider" onChange={(e) => setPos(+e.target.value)} />
        <span className="small muted">After</span>
      </div>
    </div>
  );
}

export function CanvasView({ canvas, className, label }: { canvas: HTMLCanvasElement | null; className?: string; label?: string }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    el.replaceChildren();
    if (canvas) {
      canvas.setAttribute('role', 'img');
      if (label) canvas.setAttribute('aria-label', label);
      el.appendChild(canvas);
    }
  }, [canvas, label]);
  return <div ref={host} className={className} />;
}

export function Chips({ children }: { children: ReactNode }) {
  return <div className="img-chips">{children}</div>;
}

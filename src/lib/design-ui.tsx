import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Field } from '../components/ui';
import { cssColor, hex, parse, sameColor, type Rgba } from './design-color';

const show = (c: Rgba, alpha: boolean) => (alpha ? cssColor(c) : hex(c));

export function ColorText({
  value,
  onChange,
  alpha = false,
  label,
  className = 'input code',
}: {
  value: Rgba;
  onChange: (c: Rgba) => void;
  alpha?: boolean;
  label?: string;
  className?: string;
}) {
  const [text, setText] = useState(() => show(value, alpha));
  const last = useRef(alpha ? value : { ...value, a: 1 });
  useEffect(() => {
    const v = alpha ? value : { ...value, a: 1 };
    if (!sameColor(v, last.current)) {
      last.current = v;
      setText(show(value, alpha));
    }
  }, [value, alpha]);
  const bad = !!text.trim() && !parse(text);
  return (
    <input
      className={className}
      value={text}
      aria-label={label}
      aria-invalid={bad}
      spellCheck={false}
      autoComplete="off"
      onChange={(e) => {
        setText(e.target.value);
        const p = parse(e.target.value);
        if (!p) return;
        const next = alpha ? p : { ...p, a: 1 };
        last.current = next;
        onChange(next);
      }}
      onBlur={() => {
        if (parse(text)) return;
        setText(show(value, alpha));
      }}
    />
  );
}

export function ColorPick({ value, onChange, label }: { value: Rgba; onChange: (c: Rgba) => void; label: string }) {
  return (
    <input
      className="input"
      type="color"
      aria-label={label}
      value={hex(value)}
      onChange={(e) => {
        const p = parse(e.target.value);
        if (p) onChange({ ...p, a: value.a });
      }}
    />
  );
}

export function ColorField({
  label,
  value,
  onChange,
  alpha = false,
  hint,
}: {
  label: string;
  value: Rgba;
  onChange: (c: Rgba) => void;
  alpha?: boolean;
  hint?: ReactNode;
}) {
  return (
    <div className="ds-colorfield">
      <div className="ds-color">
        <Field label={label}>
          <ColorText value={value} onChange={onChange} alpha={alpha} />
        </Field>
        <ColorPick value={value} onChange={onChange} label={`Pick ${label.toLowerCase()}`} />
      </div>
      {hint && <small>{hint}</small>}
    </div>
  );
}

export function Num({
  value,
  onChange,
  min,
  max,
  step = 1,
  label,
  className = 'input',
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number | 'any';
  label?: string;
  className?: string;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => {
    if (parseFloat(text) !== value) setText(String(value));
  }, [value]);
  return (
    <input
      className={className}
      type="number"
      inputMode="decimal"
      value={text}
      min={min}
      max={max}
      step={step}
      aria-label={label}
      onChange={(e) => {
        setText(e.target.value);
        const v = parseFloat(e.target.value);
        if (!Number.isFinite(v)) return;
        onChange(Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v)));
      }}
      onBlur={() => setText(String(value))}
    />
  );
}

export function Slider({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  unit = '',
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step?: number;
  unit?: string;
}) {
  return (
    <div className="field ds-slider">
      <span>{label}</span>
      <div className="ds-slider-row">
        <input type="range" min={min} max={max} step={step} value={Math.min(max, Math.max(min, value))} aria-label={label} onChange={(e) => onChange(+e.target.value)} />
        <div className="ds-num">
          <Num value={value} onChange={onChange} min={min} max={max} step={step} label={`${label} value`} />
          {unit && <i>{unit}</i>}
        </div>
      </div>
    </div>
  );
}

export function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="field" role="group" aria-label={label}>
      <span>{label}</span>
      <div className="ds-inline">{children}</div>
    </div>
  );
}

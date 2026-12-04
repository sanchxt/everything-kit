import { useMemo, useState } from 'react';
import { Check, CopyButton, Field, Output } from '../../components/ui';
import { trimNum } from '../../lib/design-color';
import { Num } from '../../lib/design-ui';
import '../../styles/design.css';

type Unit = 'px' | 'rem' | 'em';

const COMMON = [1, 2, 4, 6, 8, 10, 12, 13, 14, 15, 16, 18, 20, 24, 28, 32, 36, 40, 48, 56, 64, 72, 80, 96, 128];

const SAMPLE = `.card {
  padding: 24px 32px;
  margin: 0 auto 48px;
  font-size: 18px;
  line-height: 28px;
  border: 1px solid #ddd;
  border-radius: 12px;
}

@media (min-width: 768px) {
  .card { padding: 40px; }
}`;

function convertCss(css: string, base: number, opts: { skipOne: boolean; skipMedia: boolean; precision: number }) {
  const swap = (chunk: string) =>
    chunk.replace(/(?<![\w.#-])(-?(?:\d+\.?\d*|\.\d+))px\b/g, (m, n: string) => {
      const v = parseFloat(n);
      if (v === 0) return '0';
      if (opts.skipOne && Math.abs(v) === 1) return m;
      return `${trimNum(v / base, opts.precision)}rem`;
    });
  if (!opts.skipMedia) return swap(css);
  return css
    .split(/(@media[^{]*)/g)
    .map((part) => (part.startsWith('@media') ? part : swap(part)))
    .join('');
}

function UnitBox({ unit, value, onChange }: { unit: Unit; value: number; onChange: (v: number) => void }) {
  return (
    <Field label={unit === 'px' ? 'Pixels' : unit === 'rem' ? 'REM' : 'EM'}>
      <div className="ds-unit">
        <Num value={value} onChange={onChange} min={-100000} max={100000} step="any" />
        <i>{unit}</i>
      </div>
    </Field>
  );
}

export default function PxToRem() {
  const [base, setBase] = useState(16);
  const [parent, setParent] = useState(16);
  const [pxv, setPx] = useState(24);
  const [css, setCss] = useState(SAMPLE);
  const [skipOne, setSkipOne] = useState(true);
  const [skipMedia, setSkipMedia] = useState(false);

  const b = base > 0 ? base : 16;
  const p = parent > 0 ? parent : 16;
  const r = (v: number) => Number(trimNum(v, 4));
  const table = COMMON.map((v) => [v, r(v / b)] as const);
  const tableText = ['px\trem', ...table.map(([a, c]) => `${a}px\t${c}rem`)].join('\n');
  const converted = useMemo(() => convertCss(css, b, { skipOne, skipMedia, precision: 4 }), [css, b, skipOne, skipMedia]);

  return (
    <div className="stack">
      <div className="row">
        <Field label="Root font size (px)" hint="What 1rem equals. Browsers default to 16.">
          <Num value={base} min={1} max={200} onChange={setBase} />
        </Field>
        <Field label="Parent font size (px)" hint="What 1em equals where the value is used.">
          <Num value={parent} min={1} max={200} onChange={setParent} />
        </Field>
      </div>

      <div className="ds-units">
        <UnitBox unit="px" value={r(pxv)} onChange={setPx} />
        <UnitBox unit="rem" value={r(pxv / b)} onChange={(v) => setPx(v * b)} />
        <UnitBox unit="em" value={r(pxv / p)} onChange={(v) => setPx(v * p)} />
      </div>
      <p className="small muted">Type in any box and the others follow.</p>

      <div className="split ds-split">
        <div className="stack tight">
          <div className="actions" style={{ justifyContent: 'space-between' }}>
            <span className="result-label">Common sizes at {b} px</span>
            <CopyButton text={tableText} label="Copy table" className="btn ghost sm" />
          </div>
          <div className="scroll-x">
            <table className="table ds-table">
              <thead>
                <tr>
                  <th>px</th>
                  <th>rem</th>
                  <th>
                    <span className="sr">Copy</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {table.map(([a, c]) => (
                  <tr key={a} className={a === r(pxv) ? 'hit' : ''}>
                    <td>{a}px</td>
                    <td>{c}rem</td>
                    <td>
                      <CopyButton text={`${c}rem`} className="linkish" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="stack tight">
          <span className="result-label">Convert CSS</span>
          <Field label="Paste CSS with px values">
            <textarea className="textarea code" value={css} onChange={(e) => setCss(e.target.value)} rows={12} spellCheck={false} />
          </Field>
          <div className="actions">
            <Check checked={skipOne} onChange={setSkipOne}>
              Keep 1px as px
            </Check>
            <Check checked={skipMedia} onChange={setSkipMedia}>
              Keep px in @media rules
            </Check>
          </div>
          <Output label={`CSS in rem (1rem = ${b}px)`} value={converted} rows={12} filename="converted.css" mime="text/css" />
        </div>
      </div>
    </div>
  );
}

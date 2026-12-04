import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { Segmented } from '../../components/ui';
import { ExprError, evaluate, formatNumber } from '../../lib/util-expr';
import '../../styles/util.css';

type Angle = 'deg' | 'rad';
type Entry = { x: string; y: string };
type Key = { label: string; insert?: string; act?: 'clear' | 'back' | 'eq'; title?: string; cls?: string };

const HISTORY_KEY = 'ek-calc-history';
const ANGLE_KEY = 'ek-calc-angle';

const FN_KEYS: Key[] = [
  { label: 'sin', insert: 'sin(' },
  { label: 'cos', insert: 'cos(' },
  { label: 'tan', insert: 'tan(' },
  { label: 'ln', insert: 'ln(', title: 'Natural log' },
  { label: 'log', insert: 'log(', title: 'Log base 10' },
  { label: 'log₂', insert: 'log2(', title: 'Log base 2' },
  { label: 'sin⁻¹', insert: 'asin(', title: 'Inverse sine' },
  { label: 'cos⁻¹', insert: 'acos(', title: 'Inverse cosine' },
  { label: 'tan⁻¹', insert: 'atan(', title: 'Inverse tangent' },
  { label: '√', insert: '√(', title: 'Square root' },
  { label: '∛', insert: '∛(', title: 'Cube root' },
  { label: '|x|', insert: 'abs(', title: 'Absolute value' },
  { label: 'sinh', insert: 'sinh(' },
  { label: 'cosh', insert: 'cosh(' },
  { label: 'tanh', insert: 'tanh(' },
  { label: 'eˣ', insert: 'exp(', title: 'e to the power' },
  { label: 'x²', insert: '^2', title: 'Square' },
  { label: 'xʸ', insert: '^', title: 'Power' },
  { label: 'π', insert: 'π' },
  { label: 'e', insert: 'e' },
  { label: '(', insert: '(' },
  { label: ')', insert: ')' },
  { label: 'x!', insert: '!', title: 'Factorial' },
  { label: '%', insert: '%', title: 'Percent (divide by 100)' },
  { label: 'nCr', insert: 'nCr(', title: 'Combinations, like nCr(5,2)' },
  { label: 'nPr', insert: 'nPr(', title: 'Permutations, like nPr(5,2)' },
  { label: 'rnd', insert: 'round(', title: 'Round' },
  { label: 'flr', insert: 'floor(', title: 'Round down' },
  { label: 'ceil', insert: 'ceil(', title: 'Round up' },
  { label: 'Ans', insert: 'Ans', title: 'Last answer' },
];

const NUM_KEYS: Key[] = [
  { label: 'AC', act: 'clear', cls: 'ghost', title: 'Clear (Esc)' },
  { label: '⌫', act: 'back', cls: 'ghost', title: 'Delete (Backspace)' },
  { label: ',', insert: ',', cls: 'ghost', title: 'Separates the two numbers in nCr and nPr' },
  { label: '÷', insert: '÷', cls: 'ghost' },
  { label: '7', insert: '7' },
  { label: '8', insert: '8' },
  { label: '9', insert: '9' },
  { label: '×', insert: '×', cls: 'ghost' },
  { label: '4', insert: '4' },
  { label: '5', insert: '5' },
  { label: '6', insert: '6' },
  { label: '−', insert: '−', cls: 'ghost' },
  { label: '1', insert: '1' },
  { label: '2', insert: '2' },
  { label: '3', insert: '3' },
  { label: '+', insert: '+', cls: 'ghost' },
  { label: '0', insert: '0' },
  { label: '.', insert: '.' },
  { label: '=', act: 'eq', cls: 'eq wide', title: 'Equals (Enter)' },
];

const TOKEN_TAIL = /(asin\(|acos\(|atan\(|sinh\(|cosh\(|tanh\(|sin\(|cos\(|tan\(|log2\(|log\(|ln\(|sqrt\(|cbrt\(|abs\(|exp\(|round\(|floor\(|ceil\(|nCr\(|nPr\(|√\(|∛\(|Ans)$/;

function loadHistory(): Entry[] {
  try {
    const v = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((e) => e && typeof e.x === 'string' && typeof e.y === 'string').slice(0, 50) : [];
  } catch {
    return [];
  }
}

const startsFresh = (text: string) => /^[0-9.a-zA-Zπ√∛(]/.test(text);

export default function ScientificCalculator() {
  const [expr, setExpr] = useState('');
  const [angle, setAngle] = useState<Angle>(() => (localStorage.getItem(ANGLE_KEY) === 'rad' ? 'rad' : 'deg'));
  const [ans, setAns] = useState(0);
  const [memory, setMemory] = useState(0);
  const [history, setHistory] = useState<Entry[]>(loadHistory);
  const [last, setLast] = useState<{ x: string; y: string } | null>(null);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);

  const deg = angle === 'deg';

  useEffect(() => {
    try {
      localStorage.setItem(ANGLE_KEY, angle);
    } catch {}
  }, [angle]);

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    } catch {}
  }, [history]);

  useLayoutEffect(() => {
    const el = input.current;
    if (el && caret.current !== null && document.activeElement === el) el.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  });

  const preview = useMemo(() => {
    if (!expr.trim() || last) return { text: '', err: false };
    try {
      return { text: `= ${formatNumber(evaluate(expr, { deg, ans, lenient: true }))}`, err: false };
    } catch (e) {
      if (e instanceof ExprError && !e.incomplete) return { text: e.message, err: true };
      return { text: '', err: false };
    }
  }, [expr, deg, ans, last]);

  const change = (next: string, pos: number) => {
    setExpr(next);
    setLast(null);
    setError('');
    caret.current = pos;
  };

  const insert = (text: string) => {
    const el = input.current;
    if (last && startsFresh(text)) return change(text, text.length);
    const focused = el && document.activeElement === el;
    const a = focused ? el.selectionStart ?? expr.length : expr.length;
    const b = focused ? el.selectionEnd ?? expr.length : expr.length;
    change(expr.slice(0, a) + text + expr.slice(b), a + text.length);
  };

  const back = () => {
    const el = input.current;
    const focused = el && document.activeElement === el;
    const a = focused ? el.selectionStart ?? expr.length : expr.length;
    const b = focused ? el.selectionEnd ?? expr.length : expr.length;
    if (a !== b) return change(expr.slice(0, a) + expr.slice(b), a);
    if (a === 0) return;
    const m = TOKEN_TAIL.exec(expr.slice(0, a));
    const cut = m ? m[0].length : 1;
    change(expr.slice(0, a - cut) + expr.slice(a), a - cut);
  };

  const clear = () => {
    change('', 0);
  };

  const equals = () => {
    if (!expr.trim()) return;
    try {
      const v = evaluate(expr, { deg, ans });
      const y = formatNumber(v);
      setAns(v);
      setHistory((h) => [{ x: expr, y }, ...h].slice(0, 50));
      setLast({ x: expr, y });
      setExpr(y);
      setError('');
      caret.current = y.length;
    } catch (e) {
      setError(e instanceof ExprError ? e.message : 'Could not work that out.');
    }
  };

  const currentValue = () => {
    if (!expr.trim()) return ans;
    return evaluate(expr, { deg, ans, lenient: true });
  };

  const memAdd = (sign: 1 | -1) => {
    try {
      const v = currentValue();
      setMemory((m) => m + sign * v);
      setError('');
    } catch (e) {
      setError(e instanceof ExprError ? e.message : 'Could not work that out.');
    }
  };

  const memRecall = () => {
    const t = formatNumber(memory);
    insert(memory < 0 ? `(${t})` : t);
  };

  const press = (k: Key) => {
    if (k.act === 'clear') return clear();
    if (k.act === 'back') return back();
    if (k.act === 'eq') return equals();
    if (k.insert) insert(k.insert);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || (e.key === '=' && !e.ctrlKey && !e.metaKey)) {
      e.preventDefault();
      equals();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      clear();
    } else if (e.key === 'Backspace' && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      back();
    } else if (last && e.key.length === 1 && !e.ctrlKey && !e.metaKey && startsFresh(e.key)) {
      e.preventDefault();
      change(e.key, 1);
    }
  };

  const keep = (e: MouseEvent) => e.preventDefault();

  return (
    <div className="calc">
      <div className="calc-main">
        <div className="calc-display">
          <div className="calc-status">
            <Segmented label="Angle unit" value={angle} options={[{ value: 'deg', label: 'DEG' }, { value: 'rad', label: 'RAD' }]} onChange={setAngle} />
            {memory !== 0 && <span className="badge accent" title={`Memory: ${formatNumber(memory)}`}>M</span>}
            {last && <span className="muted small mono" style={{ marginLeft: 'auto', overflowWrap: 'anywhere', textAlign: 'right' }}>{last.x} =</span>}
          </div>
          <input
            ref={input}
            className="calc-input"
            value={expr}
            onChange={(e) => {
              setExpr(e.target.value);
              setLast(null);
              setError('');
            }}
            onKeyDown={onKeyDown}
            placeholder="0"
            aria-label="Expression"
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="off"
            autoFocus
          />
          <div className={`calc-preview${error || preview.err ? ' err' : ''}`} aria-live="polite">
            {error || preview.text}
          </div>
        </div>

        <div className="calc-keys mem">
          <button type="button" className="btn ghost" onMouseDown={keep} onClick={() => setMemory(0)} title="Clear memory">MC</button>
          <button type="button" className="btn ghost" onMouseDown={keep} onClick={memRecall} title="Insert memory">MR</button>
          <button type="button" className="btn ghost" onMouseDown={keep} onClick={() => memAdd(1)} title="Add current value to memory">M+</button>
          <button type="button" className="btn ghost" onMouseDown={keep} onClick={() => memAdd(-1)} title="Subtract current value from memory">M−</button>
        </div>

        <div className="calc-pads">
          <div className="calc-keys fn">
            {FN_KEYS.map((k) => (
              <button key={k.label} type="button" className="btn ghost" title={k.title} aria-label={k.title ?? k.label} onMouseDown={keep} onClick={() => press(k)}>
                {k.label}
              </button>
            ))}
          </div>
          <div className="calc-keys num">
            {NUM_KEYS.map((k) => (
              <button key={k.label} type="button" className={`btn ${k.cls ?? ''}`} title={k.title} aria-label={k.title ?? k.label} onMouseDown={keep} onClick={() => press(k)}>
                {k.label}
              </button>
            ))}
          </div>
        </div>
        <p className="small muted">Type with your keyboard too. Enter works it out, Esc clears. Write 2π or 3(4) for multiplication, nCr(5,2) for combinations.</p>
      </div>

      <div className="calc-side">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <h3>History</h3>
          {history.length > 0 && (
            <button type="button" className="linkish" onClick={() => setHistory([])}>Clear history</button>
          )}
        </div>
        {history.length ? (
          <ul className="calc-history">
            {history.map((h, i) => (
              <li key={i}>
                <button
                  type="button"
                  title="Use this again"
                  onClick={() => {
                    change(h.x, h.x.length);
                    input.current?.focus();
                  }}
                >
                  <span className="x">{h.x}</span>
                  <span className="y">= {h.y}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="small muted">Your sums show up here. Click one to use it again. Kept on this device only.</p>
        )}
      </div>
    </div>
  );
}

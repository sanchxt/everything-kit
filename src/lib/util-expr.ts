export class ExprError extends Error {
  incomplete: boolean;
  constructor(message: string, incomplete = false) {
    super(message);
    this.incomplete = incomplete;
  }
}

type Tok =
  | { t: 'num'; v: number }
  | { t: 'id'; v: string }
  | { t: 'op'; v: string }
  | { t: '('; v: '(' }
  | { t: ')'; v: ')' }
  | { t: ','; v: ',' };

export interface ExprContext {
  deg: boolean;
  ans: number;
  lenient?: boolean;
}

const ALIASES: Record<string, string> = {
  '−': '-',
  '–': '-',
  '×': '*',
  '·': '*',
  '÷': '/',
  '√': 'sqrt',
  '∛': 'cbrt',
  'π': 'pi',
};

const FUNCS = new Set([
  'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sinh', 'cosh', 'tanh',
  'ln', 'log', 'log2', 'sqrt', 'cbrt', 'abs', 'exp', 'round', 'floor', 'ceil', 'ncr', 'npr',
]);
const CONSTS = new Set(['pi', 'e', 'ans']);
const NAMES = [...FUNCS, ...CONSTS];

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ALIASES[ch]) {
      const a = ALIASES[ch];
      i++;
      if (a.length > 1) out.push({ t: 'id', v: a });
      else out.push({ t: 'op', v: a });
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let j = i;
      while (j < src.length && /[0-9]/.test(src[j])) j++;
      if (src[j] === '.') {
        j++;
        while (j < src.length && /[0-9]/.test(src[j])) j++;
      }
      const body = src.slice(i, j);
      if (body === '.' || (body.match(/\./g)?.length ?? 0) > 1) throw new ExprError('That number is not valid.');
      const exp = src[j] === 'E' ? /^E[+-]?[0-9]+/.exec(src.slice(j)) : null;
      if (exp) j += exp[0].length;
      if (src[j] === '.') throw new ExprError('That number is not valid.');
      out.push({ t: 'num', v: parseFloat(src.slice(i, j)) });
      i = j;
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let j = i;
      while (j < src.length && /[a-zA-Z]/.test(src[j])) j++;
      let word = src.slice(i, j).toLowerCase();
      if (word.endsWith('log') && src.slice(j, j + 2) === '2(') {
        word += '2';
        j++;
      }
      i = j;
      while (word) {
        let match = '';
        for (const name of NAMES) if (word.startsWith(name) && name.length > match.length) match = name;
        if (!match) throw new ExprError(`Unknown name "${word}".`);
        out.push({ t: 'id', v: match });
        word = word.slice(match.length);
      }
      continue;
    }
    if ('+-*/^%!'.includes(ch)) {
      out.push({ t: 'op', v: ch });
      i++;
      continue;
    }
    if (ch === '(' || ch === '[') {
      out.push({ t: '(', v: '(' });
      i++;
      continue;
    }
    if (ch === ')' || ch === ']') {
      out.push({ t: ')', v: ')' });
      i++;
      continue;
    }
    if (ch === ',' || ch === ';') {
      out.push({ t: ',', v: ',' });
      i++;
      continue;
    }
    throw new ExprError(`"${ch}" is not something this calculator understands.`);
  }
  return out;
}

const RAD = Math.PI / 180;

function trigDeg(x: number, f: 'sin' | 'cos' | 'tan') {
  const r = ((x % 360) + 360) % 360;
  if (r % 90 === 0) {
    const q = r / 90;
    const s = [0, 1, 0, -1][q];
    const c = [1, 0, -1, 0][q];
    if (f === 'sin') return s;
    if (f === 'cos') return c;
    if (c === 0) throw new ExprError('tan is undefined at this angle.');
    return s / c;
  }
  return Math[f](r * RAD);
}

function factorial(n: number) {
  if (!Number.isInteger(n) || n < 0) throw new ExprError('Factorial needs a whole number, 0 or more.');
  if (n > 170) throw new ExprError('That factorial is too large.');
  let r = 1;
  for (let k = 2; k <= n; k++) r *= k;
  return r;
}

function combo(n: number, r: number, perm: boolean) {
  const name = perm ? 'nPr' : 'nCr';
  if (!Number.isInteger(n) || !Number.isInteger(r) || n < 0 || r < 0) throw new ExprError(`${name} needs whole numbers, 0 or more.`);
  if (r > n) throw new ExprError(`${name} needs r to be no larger than n.`);
  let k = perm ? r : Math.min(r, n - r);
  let out = 1;
  for (let i = 0; i < k; i++) {
    out *= n - i;
    if (!perm) out /= i + 1;
  }
  return perm ? out : Math.round(out);
}

function callFn(name: string, args: number[], ctx: ExprContext): number {
  const want = name === 'ncr' || name === 'npr' ? 2 : name === 'round' ? [1, 2] : 1;
  const ok = Array.isArray(want) ? want.includes(args.length) : args.length === want;
  const label = name === 'ncr' ? 'nCr' : name === 'npr' ? 'nPr' : name;
  if (!ok) {
    if (name === 'ncr' || name === 'npr') throw new ExprError(`${label} takes two numbers, like ${label}(5,2).`);
    throw new ExprError(`${label} takes one number.`);
  }
  const [x, y] = args;
  const fromRad = (v: number) => (ctx.deg ? v / RAD : v);
  switch (name) {
    case 'sin':
    case 'cos':
    case 'tan':
      return ctx.deg ? trigDeg(x, name) : Math[name](x);
    case 'asin':
    case 'acos':
      if (x < -1 || x > 1) throw new ExprError(`${name} needs a number from −1 to 1.`);
      return fromRad(Math[name](x));
    case 'atan':
      return fromRad(Math.atan(x));
    case 'sinh':
    case 'cosh':
    case 'tanh':
      return Math[name](x);
    case 'ln':
    case 'log':
    case 'log2':
      if (x <= 0) throw new ExprError('Logs need a number above 0.');
      return name === 'ln' ? Math.log(x) : name === 'log' ? Math.log10(x) : Math.log2(x);
    case 'sqrt':
      if (x < 0) throw new ExprError('No real square root of a negative number.');
      return Math.sqrt(x);
    case 'cbrt':
      return Math.cbrt(x);
    case 'abs':
      return Math.abs(x);
    case 'exp':
      return Math.exp(x);
    case 'round': {
      if (args.length === 1) return Math.round(x);
      if (!Number.isInteger(y) || y < 0 || y > 15) throw new ExprError('round(x, places) needs 0 to 15 places.');
      const f = 10 ** y;
      return Math.round(x * f) / f;
    }
    case 'floor':
      return Math.floor(x);
    case 'ceil':
      return Math.ceil(x);
    case 'ncr':
      return combo(x, y, false);
    case 'npr':
      return combo(x, y, true);
  }
  throw new ExprError(`Unknown name "${name}".`);
}

class Parser {
  private i = 0;
  private toks: Tok[];
  private ctx: ExprContext;
  constructor(toks: Tok[], ctx: ExprContext) {
    this.toks = toks;
    this.ctx = ctx;
  }

  private peek() {
    return this.toks[this.i];
  }
  private isOp(v: string) {
    const t = this.peek();
    return t?.t === 'op' && t.v === v;
  }

  run() {
    if (!this.toks.length) throw new ExprError('Type an expression.', true);
    const v = this.expr();
    const t = this.peek();
    if (t) {
      if (t.t === ')') throw new ExprError('There is a ) without a matching (.');
      if (t.t === ',') throw new ExprError('Commas only go inside nCr, nPr or round.');
      throw new ExprError('Check the expression near the end.');
    }
    return v;
  }

  private expr(): number {
    let v = this.term();
    while (this.isOp('+') || this.isOp('-')) {
      const op = this.toks[this.i++].v;
      const r = this.term();
      v = op === '+' ? v + r : v - r;
    }
    return v;
  }

  private startsOperand() {
    const t = this.peek();
    return !!t && (t.t === 'num' || t.t === 'id' || t.t === '(');
  }

  private term(): number {
    let v = this.unary();
    for (;;) {
      if (this.isOp('*') || this.isOp('/')) {
        const op = this.toks[this.i++].v;
        const r = this.unary();
        if (op === '/') {
          if (r === 0) throw new ExprError('Cannot divide by zero.');
          v /= r;
        } else v *= r;
      } else if (this.startsOperand()) {
        v *= this.unary();
      } else break;
    }
    return v;
  }

  private unary(): number {
    if (this.isOp('-')) {
      this.i++;
      return -this.unary();
    }
    if (this.isOp('+')) {
      this.i++;
      return this.unary();
    }
    return this.power();
  }

  private power(): number {
    const base = this.postfix();
    if (this.isOp('^')) {
      this.i++;
      const e = this.unary();
      if (base === 0 && e < 0) throw new ExprError('Cannot divide by zero.');
      return base ** e;
    }
    return base;
  }

  private postfix(): number {
    let v = this.primary();
    for (;;) {
      if (this.isOp('!')) {
        this.i++;
        v = factorial(v);
      } else if (this.isOp('%')) {
        this.i++;
        v /= 100;
      } else break;
    }
    return v;
  }

  private closeParen() {
    const t = this.peek();
    if (t?.t === ')') {
      this.i++;
      return;
    }
    if (!t && this.ctx.lenient) return;
    throw new ExprError('Missing ).');
  }

  private primary(): number {
    const t = this.peek();
    if (!t) throw new ExprError('The expression is not finished.', true);
    if (t.t === 'num') {
      this.i++;
      return t.v;
    }
    if (t.t === '(') {
      this.i++;
      if (this.peek()?.t === ')') throw new ExprError('Empty brackets.');
      if (!this.peek() && this.ctx.lenient) throw new ExprError('The expression is not finished.', true);
      const v = this.expr();
      this.closeParen();
      return v;
    }
    if (t.t === 'id') {
      this.i++;
      if (t.v === 'pi') return Math.PI;
      if (t.v === 'e') return Math.E;
      if (t.v === 'ans') return this.ctx.ans;
      if (this.peek()?.t === '(') {
        this.i++;
        const args: number[] = [];
        if (this.peek()?.t === ')') throw new ExprError(`${t.v} needs a number inside the brackets.`);
        args.push(this.expr());
        while (this.peek()?.t === ',') {
          this.i++;
          args.push(this.expr());
        }
        this.closeParen();
        return callFn(t.v, args, this.ctx);
      }
      if (!this.peek()) throw new ExprError(`${t.v} needs a number after it.`, true);
      return callFn(t.v, [this.unary()], this.ctx);
    }
    if (t.t === ')') throw new ExprError('There is a ) without a matching (.');
    if (t.t === ',') throw new ExprError('Commas only go inside nCr, nPr or round.');
    if (t.v === '!' || t.v === '%') throw new ExprError(`Put a number before ${t.v}.`);
    throw new ExprError(`Put a number before ${t.v === '*' ? '×' : t.v === '/' ? '÷' : t.v}.`);
  }
}

export function evaluate(src: string, ctx: ExprContext): number {
  const v = new Parser(tokenize(src), ctx).run();
  if (Number.isNaN(v)) throw new ExprError('The result is not a real number.');
  if (!Number.isFinite(v)) throw new ExprError('The result is too large.');
  return v;
}

export function formatNumber(n: number): string {
  if (Object.is(n, -0) || n === 0) return '0';
  const abs = Math.abs(n);
  if (abs >= 1e15 || abs < 1e-9) {
    const [m, e] = n.toExponential(11).split('e');
    return `${m.replace(/\.?0+$/, '')}E${e.replace('+', '')}`;
  }
  const s = n.toPrecision(12);
  return s.includes('.') ? s.replace(/\.?0+$/, '') : s;
}

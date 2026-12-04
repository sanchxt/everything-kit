export type Seg = string | number;

const ident = /^[A-Za-z_$][\w$]*$/;

export const childPtr = (ptr: string, key: Seg) => {
  const k = String(key);
  return `${ptr}/${k.includes('~') || k.includes('/') ? k.replace(/~/g, '~0').replace(/\//g, '~1') : k}`;
};

export function ptrToSegs(root: unknown, ptr: string): Seg[] {
  if (!ptr) return [];
  const out: Seg[] = [];
  let node = root;
  for (const raw of ptr.slice(1).split('/')) {
    const k = raw.replace(/~1/g, '/').replace(/~0/g, '~');
    if (Array.isArray(node)) {
      out.push(Number(k));
      node = node[Number(k)];
    } else {
      out.push(k);
      node = node && typeof node === 'object' ? (node as Record<string, unknown>)[k] : undefined;
    }
  }
  return out;
}

export function valueAt(root: unknown, segs: Seg[]) {
  let node = root;
  for (const s of segs) node = node && typeof node === 'object' ? (node as Record<string, unknown>)[s as string] : undefined;
  return node;
}

export const ancestors = (ptr: string) => {
  const out = [''];
  for (let i = ptr.indexOf('/', 1); i > 0; i = ptr.indexOf('/', i + 1)) out.push(ptr.slice(0, i));
  return ptr ? out : [];
};

export function jsonPath(segs: Seg[]) {
  return '$' + segs.map((s) => (typeof s === 'number' ? `[${s}]` : ident.test(s) ? `.${s}` : `['${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}']`)).join('');
}

export function jsPath(segs: Seg[], root = 'data') {
  return root + segs.map((s) => (typeof s === 'number' ? `[${s}]` : ident.test(s) ? `.${s}` : `[${JSON.stringify(s)}]`)).join('');
}

export function pointer(segs: Seg[]) {
  return segs.map((s) => '/' + String(s).replace(/~/g, '~0').replace(/\//g, '~1')).join('');
}

export function typeName(v: unknown) {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  return typeof v;
}

export interface TreeRow {
  ptr: string;
  key: Seg | null;
  value: unknown;
  depth: number;
}

export function flattenTree(root: unknown, isOpen: (ptr: string) => boolean): TreeRow[] {
  const out: TreeRow[] = [];
  const stack: TreeRow[] = [{ ptr: '', key: null, value: root, depth: 0 }];
  while (stack.length) {
    const row = stack.pop()!;
    out.push(row);
    const v = row.value;
    if (v && typeof v === 'object' && isOpen(row.ptr)) {
      if (Array.isArray(v)) {
        for (let i = v.length - 1; i >= 0; i--) stack.push({ ptr: childPtr(row.ptr, i), key: i, value: v[i], depth: row.depth + 1 });
      } else {
        const keys = Object.keys(v);
        for (let i = keys.length - 1; i >= 0; i--) stack.push({ ptr: childPtr(row.ptr, keys[i]), key: keys[i], value: (v as Record<string, unknown>)[keys[i]], depth: row.depth + 1 });
      }
    }
  }
  return out;
}

export function searchJson(root: unknown, query: string, limit = 20000) {
  const q = query.toLowerCase();
  const hits: string[] = [];
  if (!q) return { hits, capped: false };
  const stack: [unknown, string, Seg | null][] = [[root, '', null]];
  while (stack.length) {
    const [v, ptr, key] = stack.pop()!;
    const keyHit = typeof key === 'string' && key.toLowerCase().includes(q);
    const valueHit = !(v && typeof v === 'object') && String(v).toLowerCase().includes(q);
    if (keyHit || valueHit) {
      hits.push(ptr);
      if (hits.length >= limit) return { hits, capped: true };
    }
    if (v && typeof v === 'object') {
      if (Array.isArray(v)) for (let i = v.length - 1; i >= 0; i--) stack.push([v[i], childPtr(ptr, i), i]);
      else {
        const keys = Object.keys(v);
        for (let i = keys.length - 1; i >= 0; i--) stack.push([(v as Record<string, unknown>)[keys[i]], childPtr(ptr, keys[i]), keys[i]]);
      }
    }
  }
  return { hits, capped: false };
}

type Step = { t: 'key'; k: string } | { t: 'idx'; i: number } | { t: 'all' } | { t: 'deep'; k: string | null };

export class QueryError extends Error {
  constructor(message: string, public at: number) {
    super(message);
  }
}

export function parseQuery(input: string): { steps: Step[]; wild: boolean } {
  const s = input.trim();
  const steps: Step[] = [];
  let i = 0;
  if (s[0] === '$') i = 1;
  else if (s && s[0] !== '.' && s[0] !== '[') i = -1;
  const name = () => {
    const start = i;
    while (i < s.length && s[i] !== '.' && s[i] !== '[') i++;
    const n = s.slice(start, i).trim();
    if (!n) throw new QueryError(`Expected a key name at position ${start + 1}`, start);
    return n;
  };
  if (i === -1) {
    i = 0;
    steps.push({ t: 'key', k: name() });
  }
  while (i < s.length) {
    const c = s[i];
    if (c === '.') {
      if (s[i + 1] === '.') {
        i += 2;
        if (s[i] === '*') {
          i++;
          steps.push({ t: 'deep', k: null });
        } else steps.push({ t: 'deep', k: name() });
      } else {
        i++;
        if (s[i] === '*') {
          i++;
          steps.push({ t: 'all' });
        } else steps.push({ t: 'key', k: name() });
      }
    } else if (c === '[') {
      const open = i;
      i++;
      while (s[i] === ' ') i++;
      const q = s[i];
      if (q === '*') {
        i++;
        steps.push({ t: 'all' });
      } else if (q === '"' || q === "'") {
        i++;
        let k = '';
        while (i < s.length && s[i] !== q) {
          if (s[i] === '\\' && i + 1 < s.length) i++;
          k += s[i++];
        }
        if (s[i] !== q) throw new QueryError(`The quoted key at position ${open + 2} is never closed`, open);
        i++;
        steps.push({ t: 'key', k });
      } else {
        const m = /^-?\d+/.exec(s.slice(i));
        if (!m) throw new QueryError(`Expected a number, a quoted key or * at position ${i + 1}`, i);
        i += m[0].length;
        steps.push({ t: 'idx', i: Number(m[0]) });
      }
      while (s[i] === ' ') i++;
      if (s[i] !== ']') throw new QueryError(`Expected “]” at position ${i + 1}`, i);
      i++;
    } else throw new QueryError(`Unexpected “${c}” at position ${i + 1}. Use .key, [0], ['key'] or [*]`, i);
  }
  return { steps, wild: steps.some((x) => x.t === 'all' || x.t === 'deep') };
}

export function runQuery(root: unknown, steps: Step[], limit = 100000) {
  let nodes: { v: unknown; p: Seg[] }[] = [{ v: root, p: [] }];
  for (const step of steps) {
    const next: { v: unknown; p: Seg[] }[] = [];
    for (const { v, p } of nodes) {
      if (step.t === 'key') {
        if (v && typeof v === 'object' && !Array.isArray(v) && Object.prototype.hasOwnProperty.call(v, step.k)) next.push({ v: (v as Record<string, unknown>)[step.k], p: [...p, step.k] });
      } else if (step.t === 'idx') {
        if (Array.isArray(v)) {
          const i = step.i < 0 ? v.length + step.i : step.i;
          if (i >= 0 && i < v.length) next.push({ v: v[i], p: [...p, i] });
        }
      } else if (step.t === 'all') {
        if (Array.isArray(v)) v.forEach((x, i) => next.push({ v: x, p: [...p, i] }));
        else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) next.push({ v: x, p: [...p, k] });
      } else {
        const walk = (x: unknown, xp: Seg[]) => {
          if (next.length >= limit || !x || typeof x !== 'object') return;
          if (Array.isArray(x)) {
            x.forEach((y, i) => {
              if (step.k === null) next.push({ v: y, p: [...xp, i] });
              walk(y, [...xp, i]);
            });
          } else {
            if (step.k !== null && Object.prototype.hasOwnProperty.call(x, step.k)) next.push({ v: (x as Record<string, unknown>)[step.k], p: [...xp, step.k] });
            for (const [k, y] of Object.entries(x)) {
              if (step.k === null) next.push({ v: y, p: [...xp, k] });
              walk(y, [...xp, k]);
            }
          }
        };
        walk(v, p);
      }
      if (next.length >= limit) break;
    }
    nodes = next;
  }
  return nodes;
}

interface Shape {
  prims: Set<string>;
  obj: ObjShape | null;
  arr: Shape | null;
}
interface ObjShape {
  n: number;
  fields: Map<string, { count: number; type: Shape }>;
}

const emptyShape = (): Shape => ({ prims: new Set(), obj: null, arr: null });

function infer(v: unknown): Shape {
  const s = emptyShape();
  if (v === null) s.prims.add('null');
  else if (Array.isArray(v)) {
    let items = emptyShape();
    for (const x of v) items = merge(items, infer(x));
    s.arr = items;
  } else if (typeof v === 'object') {
    const fields = new Map<string, { count: number; type: Shape }>();
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) fields.set(k, { count: 1, type: infer(x) });
    s.obj = { n: 1, fields };
  } else s.prims.add(typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string' ? typeof v : 'unknown');
  return s;
}

function mergeObj(a: ObjShape, b: ObjShape): ObjShape {
  const fields = new Map(a.fields);
  for (const [k, f] of b.fields) {
    const prev = fields.get(k);
    fields.set(k, prev ? { count: prev.count + f.count, type: merge(prev.type, f.type) } : f);
  }
  return { n: a.n + b.n, fields };
}

function merge(a: Shape, b: Shape): Shape {
  return {
    prims: new Set([...a.prims, ...b.prims]),
    obj: a.obj && b.obj ? mergeObj(a.obj, b.obj) : a.obj ?? b.obj,
    arr: a.arr && b.arr ? merge(a.arr, b.arr) : a.arr ?? b.arr,
  };
}

const pascal = (s: string) => {
  const p = s
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join('');
  return !p ? 'Item' : /^\d/.test(p) ? `T${p}` : p;
};

const singular = (s: string) => {
  if (/ies$/i.test(s) && s.length > 4) return s.slice(0, -3) + 'y';
  if (/(ss|us|is)$/i.test(s)) return s + 'Item';
  if (/s$/i.test(s) && s.length > 2) return s.slice(0, -1);
  return s + 'Item';
};

export function toTypeScript(value: unknown, rootName = 'Root') {
  const root = pascal(rootName) || 'Root';
  const decls: ({ name: string; body: string } | null)[] = [];
  const bySig = new Map<string, string>();
  const used = new Set<string>([root]);

  const typeOf = (s: Shape, hint: string, preferred?: string, itemHint?: string): string => {
    const parts: string[] = [];
    if (s.obj) parts.push(iface(s.obj, hint, preferred));
    if (s.arr) {
      const inner = typeOf(s.arr, itemHint ?? singular(hint));
      parts.push(inner.includes(' | ') ? `(${inner})[]` : `${inner}[]`);
    }
    for (const p of ['string', 'number', 'boolean', 'unknown']) if (s.prims.has(p)) parts.push(p);
    if (s.prims.has('null')) parts.push('null');
    return parts.length ? parts.join(' | ') : 'unknown';
  };

  const iface = (o: ObjShape, hint: string, preferred?: string): string => {
    if (!o.fields.size) return 'Record<string, unknown>';
    const slot = decls.push(null) - 1;
    const lines: string[] = [];
    for (const [k, f] of o.fields) {
      const prop = ident.test(k) ? k : JSON.stringify(k);
      lines.push(`  ${prop}${f.count < o.n ? '?' : ''}: ${typeOf(f.type, pascal(k))};`);
    }
    const body = lines.join('\n');
    const existing = bySig.get(body);
    if (existing && !preferred) return existing;
    let name = preferred ?? pascal(hint);
    if (!preferred) {
      let n = 2;
      const base = name;
      while (used.has(name)) name = `${base}${n++}`;
    }
    used.add(name);
    bySig.set(body, name);
    decls[slot] = { name, body };
    return name;
  };

  const shape = infer(value);
  const isPlainObject = !!shape.obj && !shape.arr && !shape.prims.size;
  const top = isPlainObject ? typeOf(shape, root, root) : typeOf(shape, root, undefined, `${root}Item`);
  const out = decls.filter((d): d is { name: string; body: string } => !!d).map((d) => `export interface ${d.name} {\n${d.body}\n}`);
  if (!isPlainObject) out.unshift(`export type ${root} = ${top};`);
  return out.join('\n\n') + '\n';
}

export function preview(v: unknown, max = 80): string {
  if (v === null) return 'null';
  if (typeof v === 'string') return JSON.stringify(v.length > max ? v.slice(0, max) : v) + (v.length > max ? '…' : '');
  if (typeof v !== 'object') return String(v);
  let s = '';
  if (Array.isArray(v)) {
    for (const x of v) {
      s += (s ? ', ' : '') + (x && typeof x === 'object' ? (Array.isArray(x) ? '[…]' : '{…}') : preview(x, 20));
      if (s.length > max) return `[${s.slice(0, max)}…]`;
    }
    return `[${s}]`;
  }
  for (const [k, x] of Object.entries(v)) {
    s += (s ? ', ' : '') + `${k}: ` + (x && typeof x === 'object' ? (Array.isArray(x) ? '[…]' : '{…}') : preview(x, 20));
    if (s.length > max) return `{${s.slice(0, max)}…}`;
  }
  return `{${s}}`;
}

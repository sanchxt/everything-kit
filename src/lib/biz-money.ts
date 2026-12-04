export const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AUD', 'CAD', 'SGD', 'AED', 'JPY', 'NZD', 'CHF', 'HKD', 'ZAR'] as const;
export type Currency = (typeof CURRENCIES)[number];

export const CURRENCY_NAMES: Record<Currency, string> = {
  INR: 'Indian rupee',
  USD: 'US dollar',
  EUR: 'Euro',
  GBP: 'British pound',
  AUD: 'Australian dollar',
  CAD: 'Canadian dollar',
  SGD: 'Singapore dollar',
  AED: 'UAE dirham',
  JPY: 'Japanese yen',
  NZD: 'New Zealand dollar',
  CHF: 'Swiss franc',
  HKD: 'Hong Kong dollar',
  ZAR: 'South African rand',
};

export const isCurrency = (v: unknown): v is Currency => CURRENCIES.includes(v as Currency);

const localeOf = (c: Currency) => (c === 'INR' ? 'en-IN' : 'en-US');
const formatters = new Map<Currency, Intl.NumberFormat>();

function formatter(c: Currency) {
  let f = formatters.get(c);
  if (!f) {
    f = new Intl.NumberFormat(localeOf(c), { style: 'currency', currency: c });
    formatters.set(c, f);
  }
  return f;
}

export const decimalsOf = (c: Currency) => formatter(c).resolvedOptions().maximumFractionDigits ?? 2;

export function formatMoney(minor: number, c: Currency) {
  const d = decimalsOf(c);
  return formatter(c).format(minor / 10 ** d).replace(/[  ]/g, ' ');
}

export function formatPlain(minor: number, c: Currency) {
  const d = decimalsOf(c);
  return new Intl.NumberFormat(localeOf(c), { minimumFractionDigits: d, maximumFractionDigits: d }).format(minor / 10 ** d);
}

function parseScaled(input: string, places: number): number {
  const s = input.replace(/[\s,_]/g, '').replace(/^\+/, '');
  if (!s) return 0;
  const m = /^(-)?(\d*)(?:\.(\d*))?$/.exec(s);
  if (!m || (!m[2] && !m[3])) return NaN;
  const frac = m[3] ?? '';
  let n = BigInt((m[2] || '0') + frac.slice(0, places).padEnd(places, '0'));
  if (frac.length > places && Number(frac[places]) >= 5) n += 1n;
  const v = Number(n);
  return m[1] ? -v : v;
}

export const parseMoney = (input: string, c: Currency) => parseScaled(input, decimalsOf(c));
export const parseQty = (input: string) => parseScaled(input, 3);
export const parsePct = (input: string) => parseScaled(input, 3);

export function mulDiv(a: number, b: number, d: number) {
  const n = BigInt(a) * BigInt(b);
  const D = BigInt(d);
  const neg = n < 0n !== D < 0n;
  const an = n < 0n ? -n : n;
  const ad = D < 0n ? -D : D;
  const q = (an * 2n + ad) / (2n * ad);
  return Number(neg ? -q : q);
}

export function formatPct(milli: number) {
  return `${+(milli / 1000).toFixed(3)}%`;
}

export function formatQty(milli: number) {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 }).format(milli / 1000);
}

export type TaxMode = 'tax' | 'cgst-sgst' | 'igst';

export interface LineInput {
  qty: string;
  rate: string;
  tax: string;
}

export interface TaxRow {
  label: string;
  rate: number;
  base: number;
  amount: number;
}

export interface Totals {
  ok: boolean;
  bad: Set<string>;
  lines: { qty: number; rate: number; tax: number; amount: number; discount: number; taxable: number; taxAmount: number }[];
  subtotal: number;
  discount: number;
  taxable: number;
  taxes: TaxRow[];
  taxTotal: number;
  total: number;
  paid: number;
  balance: number;
}

export function allocate(total: number, weights: number[]) {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (!total || sum <= 0) return weights.map(() => 0);
  const raw = weights.map((w) => (BigInt(total) * BigInt(Math.max(0, w))));
  const base = raw.map((r) => Number(r / BigInt(sum)));
  const rest = raw.map((r, i) => ({ i, r: Number(r % BigInt(sum)) }));
  let left = total - base.reduce((a, b) => a + b, 0);
  rest.sort((a, b) => b.r - a.r || a.i - b.i);
  for (const { i } of rest) {
    if (left <= 0) break;
    base[i]++;
    left--;
  }
  return base;
}

export function computeTotals(
  items: LineInput[],
  c: Currency,
  opts: { discountKind: 'pct' | 'amt'; discount: string; mode: TaxMode; taxLabel: string; paid?: string },
): Totals {
  const bad = new Set<string>();
  const lines = items.map((it, i) => {
    const qty = parseQty(it.qty);
    const rate = parseMoney(it.rate, c);
    const tax = parsePct(it.tax);
    if (Number.isNaN(qty)) bad.add(`${i}:qty`);
    if (Number.isNaN(rate)) bad.add(`${i}:rate`);
    if (Number.isNaN(tax) || tax < 0) bad.add(`${i}:tax`);
    const q = Number.isNaN(qty) ? 0 : qty;
    const r = Number.isNaN(rate) ? 0 : rate;
    return { qty: q, rate: r, tax: Number.isNaN(tax) || tax < 0 ? 0 : tax, amount: mulDiv(q, r, 1000), discount: 0, taxable: 0, taxAmount: 0 };
  });
  const subtotal = lines.reduce((a, l) => a + l.amount, 0);

  let discount = 0;
  if (opts.discount.trim()) {
    if (opts.discountKind === 'pct') {
      const p = parsePct(opts.discount);
      if (Number.isNaN(p) || p < 0 || p > 100000) bad.add('discount');
      else discount = mulDiv(subtotal, p, 100000);
    } else {
      const a = parseMoney(opts.discount, c);
      if (Number.isNaN(a) || a < 0) bad.add('discount');
      else discount = Math.min(a, Math.max(0, subtotal));
    }
  }
  if (subtotal <= 0) discount = 0;

  const shares = allocate(discount, lines.map((l) => l.amount));
  const groups = new Map<string, TaxRow>();
  const add = (label: string, rate: number, base: number, amount: number) => {
    const key = `${label}|${rate}`;
    const g = groups.get(key) ?? { label, rate, base: 0, amount: 0 };
    g.base += base;
    g.amount += amount;
    groups.set(key, g);
  };

  lines.forEach((l, i) => {
    l.discount = shares[i];
    l.taxable = l.amount - shares[i];
    if (!l.tax) return;
    if (opts.mode === 'cgst-sgst') {
      const half = mulDiv(l.taxable, l.tax, 200000);
      add('CGST', l.tax / 2, l.taxable, half);
      add('SGST', l.tax / 2, l.taxable, half);
      l.taxAmount = half * 2;
    } else {
      l.taxAmount = mulDiv(l.taxable, l.tax, 100000);
      add(opts.mode === 'igst' ? 'IGST' : opts.taxLabel.trim() || 'Tax', l.tax, l.taxable, l.taxAmount);
    }
  });

  const taxes = [...groups.values()].sort((a, b) => a.rate - b.rate || a.label.localeCompare(b.label));
  const taxTotal = lines.reduce((a, l) => a + l.taxAmount, 0);
  const taxable = subtotal - discount;
  const total = taxable + taxTotal;
  let paid = 0;
  if (opts.paid?.trim()) {
    const p = parseMoney(opts.paid, c);
    if (Number.isNaN(p) || p < 0) bad.add('paid');
    else paid = p;
  }
  return { ok: bad.size === 0, bad, lines, subtotal, discount, taxable, taxes, taxTotal, total, paid, balance: total - paid };
}

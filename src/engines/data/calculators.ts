import type { AudienceId, CategoryId } from '../../registry/types';
import {
  daysBetween,
  daysInMonth,
  DAY,
  fixed,
  fmt,
  gcd,
  longDate,
  money,
  monthsAndDays,
  num,
  ok,
  parseDate,
  parseRows,
  pct,
  plural,
  utc,
  weekdayName,
  weekdays,
} from '../../lib/calc';

export type CalcValues = Record<string, string>;

export interface CalcOption {
  value: string;
  label: string;
}

export interface CalcColumn {
  id: string;
  label: string;
  type?: 'number' | 'text';
  placeholder?: string;
}

export interface CalcField {
  id: string;
  label: string;
  type: 'number' | 'date' | 'select' | 'text' | 'check' | 'rows';
  default?: string;
  prefix?: string;
  suffix?: string | ((values: CalcValues) => string);
  min?: number;
  max?: number;
  step?: number;
  hint?: string;
  options?: CalcOption[];
  showIf?: (values: CalcValues) => boolean;
  placeholder?: string;
  lines?: number;
  columns?: CalcColumn[];
  addLabel?: string;
  remember?: boolean;
}

export interface CalcResult {
  label: string;
  value: string;
  primary?: boolean;
}

export interface CalcTable {
  title?: string;
  head: string[];
  rows: string[][];
  highlight?: number;
}

export interface CalcBar {
  label: string;
  value: number;
  display?: string;
}

export interface CalcOutput {
  results: CalcResult[];
  table?: CalcTable;
  tables?: CalcTable[];
  bars?: CalcBar[];
  note?: string;
  hint?: string;
  summary?: string;
}

export interface Calculator {
  id: string;
  name: string;
  description: string;
  category: Extract<CategoryId, 'calculators' | 'business' | 'student'>;
  audiences: AudienceId[];
  keywords?: string[];
  fields: CalcField[];
  compute: (values: CalcValues) => CalcOutput;
}

const wait = (hint: string): CalcOutput => ({ results: [], hint });
const opt = (value: string, label: string): CalcOption => ({ value, label });
const is = (id: string, ...vals: string[]) => (v: CalcValues) => vals.includes(v[id]);
const optional = (v: string | undefined) => {
  const x = num(v);
  return Number.isFinite(x) ? x : 0;
};

const WHO_BMI: [string, string, number][] = [
  ['Underweight', 'Below 18.5', 18.5],
  ['Normal weight', '18.5 – 24.9', 25],
  ['Overweight (pre-obesity)', '25.0 – 29.9', 30],
  ['Obesity class I', '30.0 – 34.9', 35],
  ['Obesity class II', '35.0 – 39.9', 40],
  ['Obesity class III', '40.0 and above', Infinity],
];

const RATIOS: [number, number, string][] = [
  [1, 1, 'Square posts, profile photos'],
  [5, 4, 'Large-format prints, some monitors'],
  [4, 3, 'Older screens, iPad, many phone photos'],
  [3, 2, '35mm and DSLR photos'],
  [16, 10, 'Laptop and desktop screens'],
  [16, 9, 'HD and 4K video, TVs, YouTube'],
  [21, 9, 'Ultrawide monitors, cinema'],
  [4, 5, 'Portrait feed posts'],
  [2, 3, 'Portrait photos, pins'],
  [9, 16, 'Stories, Reels, Shorts'],
];

const GRADE_BANDS: [string, string, number][] = [
  ['A1', '91 – 100', 91],
  ['A2', '81 – 90', 81],
  ['B1', '71 – 80', 71],
  ['B2', '61 – 70', 61],
  ['C1', '51 – 60', 51],
  ['C2', '41 – 50', 41],
  ['D', '33 – 40', 33],
  ['E', 'Below 33', -Infinity],
];

const LETTER_POINTS: Record<string, number> = { O: 10, 'A+': 9, A: 8, 'B+': 7, B: 6, C: 5, P: 4, F: 0, AB: 0 };

const gradePoint = (s: string) => {
  const t = s.trim().toUpperCase();
  if (t in LETTER_POINTS) return LETTER_POINTS[t];
  return num(t);
};

const decimals = (x: number) => {
  const s = String(x);
  const i = s.indexOf('.');
  return i < 0 || s.includes('e') ? 0 : s.length - i - 1;
};

function simplify(w: number, h: number) {
  const k = 10 ** Math.min(4, Math.max(decimals(w), decimals(h)));
  const a = Math.round(w * k);
  const b = Math.round(h * k);
  const g = gcd(a, b) || 1;
  return [a / g, b / g];
}

function nearestRatio(r: number) {
  let best = 0;
  RATIOS.forEach(([w, h], i) => {
    if (Math.abs(Math.log(r) - Math.log(w / h)) < Math.abs(Math.log(r) - Math.log(RATIOS[best][0] / RATIOS[best][1]))) best = i;
  });
  return best;
}

const px = (x: number) => String(Math.round(x * 100) / 100);

const yearlyNote = 'Rows show the state at the end of each year.';

export const calculators: Calculator[] = [
  {
    id: 'percentage-calculator',
    name: 'Percentage Calculator',
    description: 'Find a percent of a number, what percent one number is of another, percent change, or add and take off a percent.',
    category: 'calculators',
    audiences: ['students', 'business'],
    keywords: ['percent', 'percentage of a number', 'what percent', 'percent change', 'percentage increase', 'percentage decrease', 'percent difference', 'add percent', 'subtract percent', 'x percent of y', 'percent off', 'growth rate'],
    fields: [
      { id: 'mode', label: 'Calculate', type: 'select', default: 'of', options: [opt('of', 'X% of Y'), opt('what', 'X is what % of Y'), opt('change', '% change'), opt('add', 'Add or take off %')] },
      { id: 'p', label: 'Percent', type: 'number', default: '20', suffix: '%', showIf: is('mode', 'of') },
      { id: 'y', label: 'Of', type: 'number', default: '150', showIf: is('mode', 'of') },
      { id: 'a', label: 'Value', type: 'number', default: '30', showIf: is('mode', 'what') },
      { id: 'b', label: 'Out of', type: 'number', default: '150', showIf: is('mode', 'what') },
      { id: 'from', label: 'From', type: 'number', default: '120', showIf: is('mode', 'change') },
      { id: 'to', label: 'To', type: 'number', default: '150', showIf: is('mode', 'change') },
      { id: 'dir', label: 'Direction', type: 'select', default: 'add', options: [opt('add', 'Add'), opt('sub', 'Take off')], showIf: is('mode', 'add') },
      { id: 'base', label: 'Value', type: 'number', default: '200', showIf: is('mode', 'add') },
      { id: 'q', label: 'Percent', type: 'number', default: '15', suffix: '%', showIf: is('mode', 'add') },
    ],
    compute: (v) => {
      if (v.mode === 'what') {
        const a = num(v.a);
        const b = num(v.b);
        if (!ok(a, b)) return wait('Enter both numbers.');
        if (b === 0) return wait('The “out of” number can’t be zero.');
        const r = (a / b) * 100;
        return {
          summary: `${fmt(a, 6)} is ${pct(r, 4)} of ${fmt(b, 6)}.`,
          results: [
            { label: 'Percent', value: pct(r, 4), primary: true },
            { label: 'Fraction', value: fmt(a / b, 6) },
            { label: 'Rest of the total', value: pct(100 - r, 4) },
          ],
        };
      }
      if (v.mode === 'change') {
        const a = num(v.from);
        const b = num(v.to);
        if (!ok(a, b)) return wait('Enter both numbers.');
        if (a === 0) return wait('A change from zero can’t be shown as a percent.');
        const r = ((b - a) / Math.abs(a)) * 100;
        const word = r > 0 ? 'Increase' : r < 0 ? 'Decrease' : 'No change';
        return {
          summary: `From ${fmt(a, 6)} to ${fmt(b, 6)} is ${r === 0 ? 'no change' : `${r > 0 ? 'an increase' : 'a decrease'} of ${pct(Math.abs(r), 4)}`}.`,
          results: [
            { label: word, value: pct(Math.abs(r), 4), primary: true },
            { label: 'Difference', value: fmt(b - a, 6) },
            { label: 'New ÷ old', value: `×${fmt(b / a, 6)}` },
          ],
        };
      }
      if (v.mode === 'add') {
        const base = num(v.base);
        const q = num(v.q);
        if (!ok(base, q)) return wait('Enter the value and the percent.');
        const part = (base * q) / 100;
        const res = v.dir === 'sub' ? base - part : base + part;
        return {
          summary: `${fmt(base, 6)} ${v.dir === 'sub' ? '−' : '+'} ${pct(q, 4)} = ${fmt(res, 6)}`,
          results: [
            { label: 'Result', value: fmt(res, 6), primary: true },
            { label: v.dir === 'sub' ? 'Amount taken off' : 'Amount added', value: fmt(part, 6) },
          ],
        };
      }
      const p = num(v.p);
      const y = num(v.y);
      if (!ok(p, y)) return wait('Enter the percent and the number.');
      const r = (p / 100) * y;
      return {
        summary: `${pct(p, 4)} of ${fmt(y, 6)} is ${fmt(r, 6)}.`,
        results: [
          { label: 'Result', value: fmt(r, 6), primary: true },
          { label: `${fmt(y, 6)} + ${pct(p, 4)}`, value: fmt(y + r, 6) },
          { label: `${fmt(y, 6)} − ${pct(p, 4)}`, value: fmt(y - r, 6) },
        ],
      };
    },
  },
  {
    id: 'compound-interest',
    name: 'Compound Interest Calculator',
    description: 'See how money grows with compound interest and optional monthly deposits, year by year.',
    category: 'calculators',
    audiences: ['business'],
    keywords: ['compound interest', 'interest calculator', 'savings calculator', 'investment calculator', 'future value', 'fd calculator', 'fixed deposit', 'recurring deposit', 'monthly contribution', 'effective annual rate', 'apy', 'compounding'],
    fields: [
      { id: 'principal', label: 'Starting amount', type: 'number', default: '10000', min: 0 },
      { id: 'rate', label: 'Interest rate', type: 'number', default: '7', suffix: '% a year', min: 0, step: 0.1 },
      { id: 'years', label: 'Time', type: 'number', default: '10', suffix: 'years', min: 0 },
      { id: 'freq', label: 'Compounded', type: 'select', default: '12', options: [opt('1', 'Yearly'), opt('2', 'Half-yearly'), opt('4', 'Quarterly'), opt('12', 'Monthly'), opt('365', 'Daily')] },
      { id: 'monthly', label: 'Monthly deposit', type: 'number', default: '', min: 0, placeholder: '0', hint: 'Optional. Added at the end of each month.' },
    ],
    compute: (v) => {
      const P = num(v.principal);
      const r = num(v.rate);
      const t = num(v.years);
      const n = num(v.freq) || 12;
      const C = optional(v.monthly);
      if (!ok(P, r, t)) return wait('Enter the starting amount, rate and time.');
      if (P < 0 || C < 0) return wait('Amounts can’t be negative.');
      if (r < 0) return wait('The rate can’t be negative.');
      const months = Math.round(t * 12);
      if (months < 1) return wait('Time must be at least one month.');
      if (months > 1200) return wait('Keep the time to 100 years or less.');
      const im = Math.pow(1 + r / 100 / n, n / 12) - 1;
      let bal = P;
      let deposits = P;
      let yearInterest = 0;
      const rows: string[][] = [];
      for (let m = 1; m <= months; m++) {
        const interest = bal * im;
        bal += interest + C;
        deposits += C;
        yearInterest += interest;
        if (m % 12 === 0 || m === months) {
          rows.push([m % 12 === 0 ? String(m / 12) : fmt(m / 12, 2), money(deposits), money(yearInterest), money(bal)]);
          yearInterest = 0;
        }
      }
      const interest = bal - deposits;
      const ear = (Math.pow(1 + r / 100 / n, n) - 1) * 100;
      return {
        results: [
          { label: 'Final balance', value: money(bal), primary: true },
          { label: 'Total deposits', value: money(deposits) },
          { label: 'Total interest', value: money(interest) },
          { label: 'Effective yearly rate', value: pct(ear, 3) },
        ],
        bars: [
          { label: 'Deposits', value: deposits, display: money(deposits) },
          { label: 'Interest', value: interest, display: money(interest) },
        ],
        table: { title: 'Year by year', head: ['Year', 'Total deposits', 'Interest that year', 'Balance'], rows },
        note: C > 0 ? `${yearlyNote} Monthly deposits use the monthly equivalent of the stated rate.` : yearlyNote,
      };
    },
  },
  {
    id: 'simple-interest',
    name: 'Simple Interest Calculator',
    description: 'Interest and total amount on a principal at a flat yearly rate.',
    category: 'calculators',
    audiences: ['students', 'business'],
    keywords: ['simple interest', 'si formula', 'p r t', 'prt 100', 'flat interest', 'interest on loan', 'interest amount', 'principal rate time'],
    fields: [
      { id: 'principal', label: 'Principal', type: 'number', default: '10000', min: 0 },
      { id: 'rate', label: 'Interest rate', type: 'number', default: '8', suffix: '% a year', min: 0, step: 0.1 },
      { id: 'time', label: 'Time', type: 'number', default: '3', min: 0 },
      { id: 'unit', label: 'Time in', type: 'select', default: 'years', options: [opt('years', 'Years'), opt('months', 'Months'), opt('days', 'Days')] },
    ],
    compute: (v) => {
      const P = num(v.principal);
      const r = num(v.rate);
      const time = num(v.time);
      if (!ok(P, r, time)) return wait('Enter the principal, rate and time.');
      if (P < 0 || r < 0 || time < 0) return wait('Use positive numbers.');
      const t = v.unit === 'months' ? time / 12 : v.unit === 'days' ? time / 365 : time;
      const I = (P * r * t) / 100;
      return {
        summary: `${money(P)} × ${pct(r, 4)} × ${fmt(t, 4)} years = ${money(I)}`,
        results: [
          { label: 'Interest', value: money(I), primary: true },
          { label: 'Total amount', value: money(P + I) },
          { label: 'Interest per year', value: money((P * r) / 100) },
          { label: 'Interest per month', value: money((P * r) / 1200) },
        ],
        bars: [
          { label: 'Principal', value: P, display: money(P) },
          { label: 'Interest', value: I, display: money(I) },
        ],
        note: v.unit === 'days' ? 'Days are counted as 1/365 of a year.' : undefined,
      };
    },
  },
  {
    id: 'loan-emi',
    name: 'Loan EMI Calculator',
    description: 'Monthly instalment, total interest and a yearly repayment schedule for any loan.',
    category: 'calculators',
    audiences: ['business'],
    keywords: ['emi', 'emi calculator', 'loan calculator', 'home loan emi', 'car loan emi', 'personal loan', 'mortgage calculator', 'monthly payment', 'amortization schedule', 'amortisation', 'loan interest', 'repayment'],
    fields: [
      { id: 'amount', label: 'Loan amount', type: 'number', default: '500000', min: 0 },
      { id: 'rate', label: 'Interest rate', type: 'number', default: '8.5', suffix: '% a year', min: 0, step: 0.05 },
      { id: 'tenure', label: 'Tenure', type: 'number', default: '20', min: 0 },
      { id: 'unit', label: 'Tenure in', type: 'select', default: 'years', options: [opt('years', 'Years'), opt('months', 'Months')] },
    ],
    compute: (v) => {
      const P = num(v.amount);
      const r = num(v.rate);
      const tenure = num(v.tenure);
      if (!ok(P, r, tenure)) return wait('Enter the loan amount, rate and tenure.');
      if (P <= 0) return wait('The loan amount must be more than zero.');
      if (r < 0) return wait('The rate can’t be negative.');
      const N = Math.round(v.unit === 'months' ? tenure : tenure * 12);
      if (N < 1) return wait('The tenure must be at least one month.');
      if (N > 1200) return wait('Keep the tenure to 100 years or less.');
      const i = r / 1200;
      const emi = i === 0 ? P / N : (P * i * Math.pow(1 + i, N)) / (Math.pow(1 + i, N) - 1);
      let bal = P;
      let yp = 0;
      let yi = 0;
      const rows: string[][] = [];
      for (let m = 1; m <= N; m++) {
        const interest = bal * i;
        const princ = m === N ? bal : emi - interest;
        bal -= princ;
        yp += princ;
        yi += interest;
        if (m % 12 === 0 || m === N) {
          rows.push([m % 12 === 0 ? String(m / 12) : fmt(m / 12, 2), money(yp), money(yi), money(Math.max(0, bal))]);
          yp = 0;
          yi = 0;
        }
      }
      const total = emi * N;
      return {
        results: [
          { label: 'Monthly EMI', value: money(emi), primary: true },
          { label: 'Total interest', value: money(total - P) },
          { label: 'Total payment', value: money(total) },
          { label: 'Payments', value: fmt(N, 0) },
        ],
        bars: [
          { label: 'Principal', value: P, display: money(P) },
          { label: 'Interest', value: total - P, display: money(total - P) },
        ],
        table: { title: 'Repayment by year', head: ['Year', 'Principal paid', 'Interest paid', 'Balance left'], rows },
        note: 'Assumes a fixed rate and interest worked out monthly on the reducing balance.',
      };
    },
  },
  {
    id: 'sip-calculator',
    name: 'SIP Calculator',
    description: 'Estimated value of a monthly SIP, with an optional yearly step-up.',
    category: 'calculators',
    audiences: ['business'],
    keywords: ['sip', 'sip calculator', 'mutual fund calculator', 'systematic investment plan', 'step up sip', 'top up sip', 'monthly investment', 'sip returns', 'investment growth', 'future value of sip'],
    fields: [
      { id: 'monthly', label: 'Monthly investment', type: 'number', default: '5000', min: 0 },
      { id: 'rate', label: 'Expected return', type: 'number', default: '12', suffix: '% a year', min: 0, step: 0.1 },
      { id: 'years', label: 'Time', type: 'number', default: '10', suffix: 'years', min: 0 },
      { id: 'stepup', label: 'Yearly step-up', type: 'number', default: '', suffix: '%', min: 0, placeholder: '0', hint: 'Optional. Raises the monthly amount once a year.' },
    ],
    compute: (v) => {
      const P = num(v.monthly);
      const r = num(v.rate);
      const t = num(v.years);
      const s = optional(v.stepup);
      if (!ok(P, r, t)) return wait('Enter the monthly amount, expected return and time.');
      if (P <= 0) return wait('The monthly amount must be more than zero.');
      if (r < 0 || s < 0) return wait('Use positive rates.');
      const n = Math.round(t * 12);
      if (n < 1) return wait('Time must be at least one month.');
      if (n > 1200) return wait('Keep the time to 100 years or less.');
      const i = r / 1200;
      let bal = 0;
      let invested = 0;
      const rows: string[][] = [];
      for (let m = 0; m < n; m++) {
        const amt = P * Math.pow(1 + s / 100, Math.floor(m / 12));
        invested += amt;
        bal = (bal + amt) * (1 + i);
        if ((m + 1) % 12 === 0 || m === n - 1) {
          rows.push([(m + 1) % 12 === 0 ? String((m + 1) / 12) : fmt((m + 1) / 12, 2), money(amt), money(invested), money(bal)]);
        }
      }
      const gains = bal - invested;
      return {
        results: [
          { label: 'Estimated value', value: money(bal), primary: true },
          { label: 'Amount invested', value: money(invested) },
          { label: 'Estimated gains', value: money(gains) },
          ...(s > 0 ? [{ label: 'Last monthly amount', value: money(P * Math.pow(1 + s / 100, Math.floor((n - 1) / 12))) }] : []),
        ],
        bars: [
          { label: 'Invested', value: invested, display: money(invested) },
          { label: 'Gains', value: gains, display: money(gains) },
        ],
        table: { title: 'Year by year', head: ['Year', 'Monthly amount', 'Invested so far', 'Value'], rows },
        note: 'Assumes each instalment goes in at the start of the month and grows at the yearly rate ÷ 12 each month. Real returns vary and are not guaranteed.',
      };
    },
  },
  {
    id: 'bmi-calculator',
    name: 'BMI Calculator',
    description: 'Body mass index from height and weight, with the WHO adult category and a healthy weight range.',
    category: 'calculators',
    audiences: ['students'],
    keywords: ['bmi', 'body mass index', 'bmi calculator', 'healthy weight', 'ideal weight', 'overweight', 'underweight', 'obesity', 'bmi kg cm', 'bmi feet inches pounds', 'weight for height'],
    fields: [
      { id: 'system', label: 'Units', type: 'select', default: 'metric', options: [opt('metric', 'cm and kg'), opt('imperial', 'ft, in and lb')] },
      { id: 'cm', label: 'Height', type: 'number', default: '170', suffix: 'cm', min: 0, showIf: is('system', 'metric') },
      { id: 'kg', label: 'Weight', type: 'number', default: '65', suffix: 'kg', min: 0, step: 0.1, showIf: is('system', 'metric') },
      { id: 'ft', label: 'Height', type: 'number', default: '5', suffix: 'ft', min: 0, showIf: is('system', 'imperial') },
      { id: 'in', label: 'and', type: 'number', default: '7', suffix: 'in', min: 0, step: 0.5, showIf: is('system', 'imperial') },
      { id: 'lb', label: 'Weight', type: 'number', default: '145', suffix: 'lb', min: 0, step: 0.5, showIf: is('system', 'imperial') },
    ],
    compute: (v) => {
      const imp = v.system === 'imperial';
      const h = imp ? (optional(v.ft) * 12 + optional(v.in)) * 0.0254 : num(v.cm) / 100;
      const w = imp ? num(v.lb) * 0.45359237 : num(v.kg);
      if (!ok(h, w) || h <= 0 || w <= 0) return wait('Enter your height and weight.');
      if (h < 0.5 || h > 2.8) return wait('Check the height. It looks out of range for an adult.');
      const bmi = w / (h * h);
      const idx = WHO_BMI.findIndex(([, , upper]) => bmi < upper);
      const unit = imp ? 'lb' : 'kg';
      const conv = (kg: number) => (imp ? kg / 0.45359237 : kg);
      const lo = 18.5 * h * h;
      const hi = 24.9 * h * h;
      const gap = w < lo ? `Gain ${fmt(conv(lo - w), 1)} ${unit}` : w > hi ? `Lose ${fmt(conv(w - hi), 1)} ${unit}` : 'In range';
      return {
        results: [
          { label: 'BMI', value: fmt(bmi, 1), primary: true },
          { label: 'Category', value: WHO_BMI[idx][0] },
          { label: 'Healthy weight for your height', value: `${fmt(conv(lo), 1)} – ${fmt(conv(hi), 1)} ${unit}` },
          { label: 'To reach that range', value: gap },
        ],
        table: { title: 'WHO categories for adults', head: ['Category', 'BMI'], rows: WHO_BMI.map(([a, b]) => [a, b]), highlight: idx },
        note: 'For adults aged 20 and over. BMI does not measure body fat and can mislead for athletes, pregnancy and older adults. Children and teens need age-and-sex charts instead.',
      };
    },
  },
  {
    id: 'age-calculator',
    name: 'Age Calculator',
    description: 'Exact age in years, months and days, total days lived and a countdown to the next birthday.',
    category: 'calculators',
    audiences: ['students', 'business'],
    keywords: ['age calculator', 'how old am i', 'date of birth calculator', 'age in days', 'age on date', 'birthday countdown', 'next birthday', 'day i was born', 'exact age', 'age in months'],
    fields: [
      { id: 'dob', label: 'Date of birth', type: 'date', default: '' },
      { id: 'on', label: 'Age on', type: 'date', default: 'today', remember: false, hint: 'Today unless you change it.' },
    ],
    compute: (v) => {
      const a = parseDate(v.dob);
      const b = parseDate(v.on);
      if (!a) return wait('Enter a date of birth.');
      if (!b) return wait('Enter the date to measure age on.');
      if (a > b) return wait('The date of birth is after the “age on” date.');
      const { months, days } = monthsAndDays(a, b);
      const total = daysBetween(a, b);
      const birthday = (y: number) => utc(y, a.getUTCMonth(), Math.min(a.getUTCDate(), daysInMonth(y, a.getUTCMonth())));
      let ny = b.getUTCFullYear();
      let next = birthday(ny);
      if (next < b) next = birthday(++ny);
      const until = daysBetween(b, next);
      return {
        summary: `Born on ${longDate(a)}. Turns ${ny - a.getUTCFullYear()} on ${longDate(next)}.`,
        results: [
          { label: 'Age', value: `${plural(Math.floor(months / 12), 'year')}, ${plural(months % 12, 'month')}, ${plural(days, 'day')}`, primary: true },
          { label: 'Next birthday', value: until === 0 ? 'Today' : `In ${plural(until, 'day')}` },
          { label: 'Born on a', value: weekdayName(a) },
          { label: 'Total months', value: fmt(months, 0) },
          { label: 'Total weeks', value: fmt(Math.floor(total / 7), 0) },
          { label: 'Total days', value: fmt(total, 0) },
        ],
      };
    },
  },
  {
    id: 'date-difference',
    name: 'Date Difference Calculator',
    description: 'Days, weeks, months and years between two dates, plus working days.',
    category: 'calculators',
    audiences: ['business', 'students'],
    keywords: ['days between dates', 'date difference', 'date duration', 'how many days', 'days until', 'days since', 'business days', 'working days', 'weekdays between dates', 'weeks between dates', 'months between dates', 'date calculator'],
    fields: [
      { id: 'start', label: 'Start date', type: 'date', default: 'today' },
      { id: 'end', label: 'End date', type: 'date', default: 'today+30' },
      { id: 'inclusive', label: 'Count the end date too', type: 'check', default: '' },
    ],
    compute: (v) => {
      let a = parseDate(v.start);
      let b = parseDate(v.end);
      if (!a || !b) return wait('Enter both dates.');
      const swapped = a > b;
      if (swapped) [a, b] = [b, a];
      const inc = v.inclusive === '1';
      const days = daysBetween(a, b) + (inc ? 1 : 0);
      const b2 = inc ? new Date(b.getTime() + DAY) : b;
      const { months, days: rest } = monthsAndDays(a, b2);
      const work = weekdays(a, b, inc);
      return {
        summary: `From ${longDate(a)} to ${longDate(b)}${inc ? ', counting both days' : ''}.`,
        results: [
          { label: 'Difference', value: plural(days, 'day'), primary: true },
          { label: 'Weeks', value: `${plural(Math.floor(days / 7), 'week')}, ${plural(days % 7, 'day')}` },
          { label: 'Months', value: `${plural(months, 'month')}, ${plural(rest, 'day')}` },
          { label: 'Years', value: `${plural(Math.floor(months / 12), 'year')}, ${plural(months % 12, 'month')}, ${plural(rest, 'day')}` },
          { label: 'Working days (Mon–Fri)', value: fmt(work, 0) },
          { label: 'Weekend days', value: fmt(days - work, 0) },
        ],
        note: `${swapped ? 'The end date was before the start date, so they were swapped. ' : ''}Working days skip Saturdays and Sundays but not public holidays.`,
      };
    },
  },
  {
    id: 'tip-calculator',
    name: 'Tip Calculator',
    description: 'Tip and total for a bill, split between any number of people.',
    category: 'calculators',
    audiences: ['students'],
    keywords: ['tip', 'tip calculator', 'gratuity', 'split bill', 'bill splitter', 'split the check', 'restaurant tip', 'how much to tip', 'per person'],
    fields: [
      { id: 'bill', label: 'Bill', type: 'number', default: '60', min: 0 },
      { id: 'tip', label: 'Tip', type: 'number', default: '15', suffix: '%', min: 0 },
      { id: 'people', label: 'People', type: 'number', default: '1', min: 1, step: 1 },
      { id: 'round', label: 'Round each share up to a whole amount', type: 'check', default: '' },
    ],
    compute: (v) => {
      const bill = num(v.bill);
      const p = num(v.tip);
      const people = Math.floor(num(v.people));
      if (!ok(bill, p)) return wait('Enter the bill and tip percent.');
      if (!Number.isFinite(people) || people < 1) return wait('Enter at least one person.');
      if (bill < 0 || p < 0) return wait('Use positive numbers.');
      let tip = (bill * p) / 100;
      let total = bill + tip;
      let each = total / people;
      const round = v.round === '1';
      if (round) {
        each = Math.ceil(Math.round(each * 1e6) / 1e6);
        total = each * people;
        tip = total - bill;
      }
      return {
        results: [
          { label: people > 1 ? 'Each person pays' : 'Total to pay', value: money(people > 1 ? each : total), primary: true },
          { label: 'Tip', value: money(tip) },
          { label: 'Total', value: money(total) },
          ...(people > 1 ? [{ label: 'Tip per person', value: money(tip / people) }] : []),
          ...(round && bill > 0 ? [{ label: 'Actual tip', value: pct((tip / bill) * 100, 1) }] : []),
        ],
      };
    },
  },
  {
    id: 'discount-calculator',
    name: 'Discount Calculator',
    description: 'Sale price after one or two discounts and tax, and how much you save.',
    category: 'calculators',
    audiences: ['business', 'students'],
    keywords: ['discount', 'discount calculator', 'sale price', 'percent off', '% off', 'price after discount', 'double discount', 'extra off', 'savings calculator', 'price with tax', 'markdown'],
    fields: [
      { id: 'price', label: 'Original price', type: 'number', default: '1000', min: 0 },
      { id: 'd1', label: 'Discount', type: 'number', default: '20', suffix: '%', min: 0, max: 100 },
      { id: 'd2', label: 'Extra discount', type: 'number', default: '', suffix: '%', min: 0, max: 100, placeholder: '0', hint: 'Optional. Taken off the already reduced price.' },
      { id: 'tax', label: 'Tax', type: 'number', default: '', suffix: '%', min: 0, placeholder: '0', hint: 'Optional. Added after the discounts.' },
    ],
    compute: (v) => {
      const price = num(v.price);
      const d1 = num(v.d1);
      const d2 = optional(v.d2);
      const tax = optional(v.tax);
      if (!ok(price, d1)) return wait('Enter the price and the discount.');
      if (price < 0 || d1 < 0 || d2 < 0 || tax < 0) return wait('Use positive numbers.');
      if (d1 > 100 || d2 > 100) return wait('A discount can’t be more than 100%.');
      const after = price * (1 - d1 / 100) * (1 - d2 / 100);
      const taxAmt = (after * tax) / 100;
      const saved = price - after;
      const eff = price > 0 ? (saved / price) * 100 : 0;
      return {
        summary: d2 > 0 ? `${pct(d1)} off and then ${pct(d2)} off is ${pct(eff)} off in total, not ${pct(d1 + d2)}.` : undefined,
        results: [
          { label: 'Final price', value: money(after + taxAmt), primary: true },
          { label: 'You save', value: money(saved) },
          { label: 'Total discount', value: pct(eff) },
          ...(tax > 0 ? [{ label: 'Price before tax', value: money(after) }, { label: 'Tax', value: money(taxAmt) }] : []),
        ],
        bars: price > 0 ? [
          { label: 'You pay', value: after, display: money(after) },
          { label: 'You save', value: saved, display: money(saved) },
        ] : undefined,
      };
    },
  },
  {
    id: 'aspect-ratio-calculator',
    name: 'Aspect Ratio Calculator',
    description: 'Find the aspect ratio of a size, or the missing width or height for a ratio.',
    category: 'calculators',
    audiences: ['designers', 'creators', 'developers'],
    keywords: ['aspect ratio', 'ratio calculator', '16:9', '4:3', '9:16', '1:1', '4:5', 'resize keep ratio', 'width height ratio', 'video dimensions', 'image dimensions', 'pixel ratio'],
    fields: [
      { id: 'mode', label: 'I want to', type: 'select', default: 'find', options: [opt('find', 'Find the ratio'), opt('resize', 'Fill in a missing side')] },
      { id: 'w', label: 'Width', type: 'number', default: '1920', min: 0, showIf: is('mode', 'find') },
      { id: 'h', label: 'Height', type: 'number', default: '1080', min: 0, showIf: is('mode', 'find') },
      {
        id: 'ratio',
        label: 'Ratio',
        type: 'select',
        default: '16:9',
        options: [...RATIOS.map(([a, b]) => opt(`${a}:${b}`, `${a}:${b}`)), opt('custom', 'Custom')],
        showIf: is('mode', 'resize'),
      },
      { id: 'rw', label: 'Ratio width', type: 'number', default: '3', min: 0, showIf: (v) => v.mode === 'resize' && v.ratio === 'custom' },
      { id: 'rh', label: 'Ratio height', type: 'number', default: '1', min: 0, showIf: (v) => v.mode === 'resize' && v.ratio === 'custom' },
      { id: 'side', label: 'I know the', type: 'select', default: 'w', options: [opt('w', 'Width'), opt('h', 'Height')], showIf: is('mode', 'resize') },
      { id: 'size', label: 'Size', type: 'number', default: '1080', min: 0, showIf: is('mode', 'resize'), suffix: (v) => (v.side === 'h' ? 'tall' : 'wide') },
    ],
    compute: (v) => {
      if (v.mode === 'resize') {
        const [rw, rh] = v.ratio === 'custom' ? [num(v.rw), num(v.rh)] : (v.ratio ?? '').split(':').map(Number);
        const size = num(v.size);
        if (!ok(rw, rh) || rw <= 0 || rh <= 0) return wait('Enter both parts of the ratio.');
        if (!ok(size) || size <= 0) return wait('Enter the size you know.');
        const byW = v.side !== 'h';
        const W = byW ? size : (size * rw) / rh;
        const H = byW ? (size * rh) / rw : size;
        return {
          results: [
            { label: 'Size', value: `${px(W)} × ${px(H)}`, primary: true },
            { label: byW ? 'Height' : 'Width', value: px(byW ? H : W) },
            { label: 'Rounded to whole pixels', value: `${Math.round(W)} × ${Math.round(H)}` },
          ],
          table: {
            title: 'Common ratios',
            head: ['Ratio', 'Used for', byW ? `At ${px(size)} wide` : `At ${px(size)} tall`],
            rows: RATIOS.map(([a, b, use]) => [`${a}:${b}`, use, byW ? `${px(size)} × ${Math.round((size * b) / a)}` : `${Math.round((size * a) / b)} × ${px(size)}`]),
            highlight: RATIOS.findIndex(([a, b]) => a * rh === b * rw),
          },
        };
      }
      const w = num(v.w);
      const h = num(v.h);
      if (!ok(w, h) || w <= 0 || h <= 0) return wait('Enter a width and a height.');
      const [a, b] = simplify(w, h);
      const near = nearestRatio(w / h);
      const [nw, nh] = RATIOS[near];
      const exact = a === nw && b === nh;
      const off = Math.abs((w / h) / (nw / nh) - 1) * 100;
      return {
        results: [
          { label: 'Aspect ratio', value: `${fmt(a, 0)}:${fmt(b, 0)}`, primary: true },
          { label: 'As decimal', value: `${fmt(w / h, 3)}:1` },
          { label: 'Shape', value: w > h ? 'Landscape' : w < h ? 'Portrait' : 'Square' },
          { label: 'Closest common ratio', value: exact ? `${nw}:${nh} (exact)` : `${nw}:${nh} (${fmt(off, 2)}% off)` },
        ],
        table: {
          title: 'Common ratios',
          head: ['Ratio', 'Used for', 'Decimal'],
          rows: RATIOS.map(([x, y, use]) => [`${x}:${y}`, use, fmt(x / y, 3)]),
          highlight: exact ? near : undefined,
        },
      };
    },
  },
  {
    id: 'average-calculator',
    name: 'Average Calculator',
    description: 'Mean, median, mode, range, sum and standard deviation of a list of numbers.',
    category: 'calculators',
    audiences: ['students', 'business', 'developers'],
    keywords: ['average', 'mean', 'median', 'mode', 'range', 'standard deviation', 'variance', 'statistics calculator', 'sum of numbers', 'arithmetic mean', 'sample standard deviation', 'population standard deviation'],
    fields: [
      { id: 'list', label: 'Numbers', type: 'text', default: '12, 15, 9, 21, 15, 8', lines: 6, hint: 'Separate with commas, spaces or new lines. Leave out thousands separators.' },
    ],
    compute: (v) => {
      const tokens = (v.list ?? '').split(/[\s,;]+/).filter(Boolean);
      const xs: number[] = [];
      const bad: string[] = [];
      tokens.forEach((t) => {
        const x = Number(t);
        if (Number.isFinite(x)) xs.push(x);
        else bad.push(t);
      });
      if (!xs.length) return wait('Type or paste some numbers.');
      const n = xs.length;
      const sorted = xs.slice().sort((p, q) => p - q);
      const sum = xs.reduce((s, x) => s + x, 0);
      const mean = sum / n;
      const median = n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
      const counts = new Map<number, number>();
      xs.forEach((x) => counts.set(x, (counts.get(x) ?? 0) + 1));
      const top = Math.max(...counts.values());
      const modes = [...counts].filter(([, c]) => c === top).map(([x]) => x).sort((p, q) => p - q);
      const ss = xs.reduce((s, x) => s + (x - mean) ** 2, 0);
      const min = sorted[0];
      const max = sorted[n - 1];
      return {
        results: [
          { label: 'Mean (average)', value: fmt(mean, 6), primary: true },
          { label: 'Median', value: fmt(median, 6) },
          { label: 'Mode', value: top === 1 ? 'None' : `${modes.slice(0, 5).map((x) => fmt(x, 6)).join(', ')}${modes.length > 5 ? '…' : ''}` },
          { label: 'Count', value: fmt(n, 0) },
          { label: 'Sum', value: fmt(sum, 6) },
          { label: 'Min', value: fmt(min, 6) },
          { label: 'Max', value: fmt(max, 6) },
          { label: 'Range', value: fmt(max - min, 6) },
          { label: 'Std dev (population)', value: fmt(Math.sqrt(ss / n), 6) },
          { label: 'Std dev (sample)', value: n > 1 ? fmt(Math.sqrt(ss / (n - 1)), 6) : 'Needs 2+ values' },
        ],
        note: bad.length ? `Skipped ${bad.length === 1 ? 'one entry that is' : `${bad.length} entries that are`} not a number: ${bad.slice(0, 5).join(', ')}${bad.length > 5 ? '…' : ''}` : top === 1 && n > 1 ? 'No mode: every value appears once.' : undefined,
      };
    },
  },
  {
    id: 'fuel-cost',
    name: 'Fuel Cost Calculator',
    description: 'Fuel needed and cost of a trip from distance, mileage and fuel price.',
    category: 'calculators',
    audiences: ['business'],
    keywords: ['fuel cost', 'trip cost', 'petrol cost', 'gas cost', 'diesel cost', 'mileage calculator', 'km per litre', 'l/100km', 'mpg', 'road trip cost', 'fuel consumption', 'cost per km'],
    fields: [
      { id: 'unit', label: 'Mileage in', type: 'select', default: 'kmpl', options: [opt('kmpl', 'km/L'), opt('l100', 'L/100 km'), opt('mpgus', 'MPG (US)'), opt('mpguk', 'MPG (UK)')] },
      { id: 'distance', label: 'Distance', type: 'number', default: '300', min: 0, suffix: (v) => (v.unit?.startsWith('mpg') ? 'miles' : 'km') },
      { id: 'eff', label: 'Mileage', type: 'number', default: '15', min: 0, step: 0.1, suffix: (v) => (v.unit === 'l100' ? 'L/100 km' : v.unit?.startsWith('mpg') ? 'mpg' : 'km/L') },
      { id: 'price', label: 'Fuel price', type: 'number', default: '100', min: 0, step: 0.01, suffix: (v) => (v.unit === 'mpgus' ? 'per US gal' : 'per litre') },
      { id: 'round', label: 'Round trip (there and back)', type: 'check', default: '' },
    ],
    compute: (v) => {
      const d0 = num(v.distance);
      const eff = num(v.eff);
      const price = num(v.price);
      if (!ok(d0, eff, price)) return wait('Enter the distance, mileage and fuel price.');
      if (d0 < 0 || eff <= 0 || price < 0) return wait('Use positive numbers. Mileage must be more than zero.');
      const d = v.round === '1' ? d0 * 2 : d0;
      let fuel: number;
      let fuelUnit = 'L';
      if (v.unit === 'l100') fuel = (d * eff) / 100;
      else if (v.unit === 'mpgus') {
        fuel = d / eff;
        fuelUnit = 'US gal';
      } else if (v.unit === 'mpguk') fuel = (d / eff) * 4.54609;
      else fuel = d / eff;
      const cost = fuel * price;
      const per = v.unit?.startsWith('mpg') ? 'mile' : 'km';
      return {
        results: [
          { label: 'Trip cost', value: money(cost), primary: true },
          { label: 'Fuel needed', value: `${fmt(fuel, 2)} ${fuelUnit}` },
          { label: `Cost per ${per}`, value: d > 0 ? money(cost / d) : '0' },
          { label: 'Distance', value: `${fmt(d, 2)} ${per === 'km' ? 'km' : 'miles'}` },
        ],
        note: v.unit === 'mpguk' ? 'UK MPG uses imperial gallons (4.546 L). Enter the price per litre, as shown at UK pumps.' : undefined,
      };
    },
  },
  {
    id: 'gst-calculator',
    name: 'GST Calculator',
    description: 'Add GST to a price or take it out of an inclusive price, with the CGST and SGST split.',
    category: 'business',
    audiences: ['business'],
    keywords: ['gst', 'gst calculator', 'gst inclusive', 'gst exclusive', 'remove gst', 'add gst', 'reverse gst', 'cgst sgst', 'igst', 'gst 18%', 'gst 5%', 'tax invoice', 'india gst', 'gst amount'],
    fields: [
      { id: 'mode', label: 'Amount is', type: 'select', default: 'add', options: [opt('add', 'Before GST (add GST)'), opt('remove', 'Including GST (take it out)')] },
      { id: 'amount', label: 'Amount', type: 'number', default: '1000', min: 0 },
      {
        id: 'rate',
        label: 'GST rate',
        type: 'select',
        default: '18',
        options: [opt('0.25', '0.25%'), opt('3', '3%'), opt('5', '5%'), opt('12', '12%'), opt('18', '18%'), opt('28', '28%'), opt('40', '40%'), opt('custom', 'Custom')],
        hint: 'Since September 2025 most goods and services are taxed at 5% or 18%, with 40% for some. Check the rate for your item.',
      },
      { id: 'custom', label: 'Custom rate', type: 'number', default: '', suffix: '%', min: 0, step: 0.01, showIf: is('rate', 'custom') },
    ],
    compute: (v) => {
      const amt = num(v.amount);
      const r = v.rate === 'custom' ? num(v.custom) : num(v.rate);
      if (!ok(amt)) return wait('Enter an amount.');
      if (!ok(r)) return wait('Enter the GST rate.');
      if (amt < 0 || r < 0) return wait('Use positive numbers.');
      const add = v.mode !== 'remove';
      const net = add ? amt : amt / (1 + r / 100);
      const gst = add ? (amt * r) / 100 : amt - net;
      const gross = net + gst;
      return {
        results: [
          { label: add ? 'Total with GST' : 'Amount before GST', value: money(add ? gross : net), primary: true },
          ...(add ? [{ label: 'Before GST', value: money(net) }] : []),
          { label: `GST at ${pct(r)}`, value: money(gst) },
          ...(add ? [] : [{ label: 'Total with GST', value: money(gross) }]),
          { label: `CGST at ${pct(r / 2, 3)}`, value: money(gst / 2) },
          { label: `SGST at ${pct(r / 2, 3)}`, value: money(gst / 2) },
        ],
        bars: [
          { label: 'Before GST', value: net, display: money(net) },
          { label: 'GST', value: gst, display: money(gst) },
        ],
        note: `CGST and SGST apply to sales within one state. For sales between states, IGST is charged instead at the full ${pct(r)} (${money(gst)}).`,
      };
    },
  },
  {
    id: 'profit-margin',
    name: 'Profit Margin Calculator',
    description: 'Profit, margin and markup from cost and price, or the price needed for a target margin or markup.',
    category: 'business',
    audiences: ['business'],
    keywords: ['profit margin', 'margin calculator', 'markup calculator', 'gross margin', 'selling price', 'cost price', 'margin vs markup', 'pricing calculator', 'profit percentage', 'price from margin'],
    fields: [
      { id: 'mode', label: 'Calculate', type: 'select', default: 'price', options: [opt('price', 'Margin from price'), opt('margin', 'Price for a margin'), opt('markup', 'Price for a markup')] },
      { id: 'cost', label: 'Cost', type: 'number', default: '60', min: 0 },
      { id: 'price', label: 'Selling price', type: 'number', default: '100', min: 0, showIf: is('mode', 'price') },
      { id: 'margin', label: 'Target margin', type: 'number', default: '40', suffix: '%', max: 99.99, showIf: is('mode', 'margin') },
      { id: 'markup', label: 'Markup', type: 'number', default: '50', suffix: '%', min: 0, showIf: is('mode', 'markup') },
    ],
    compute: (v) => {
      const c = num(v.cost);
      if (!ok(c)) return wait('Enter the cost.');
      if (c < 0) return wait('The cost can’t be negative.');
      let p: number;
      if (v.mode === 'margin') {
        const m = num(v.margin);
        if (!ok(m)) return wait('Enter the margin you want.');
        if (m >= 100) return wait('A margin has to be below 100%. At 100% the cost would be zero.');
        p = c / (1 - m / 100);
      } else if (v.mode === 'markup') {
        const k = num(v.markup);
        if (!ok(k)) return wait('Enter the markup.');
        p = c * (1 + k / 100);
      } else {
        p = num(v.price);
        if (!ok(p)) return wait('Enter the selling price.');
      }
      if (p <= 0) return wait('The selling price must be more than zero.');
      const profit = p - c;
      const margin = (profit / p) * 100;
      const markup = c > 0 ? pct((profit / c) * 100) : 'n/a';
      const primary: CalcResult = v.mode === 'price' ? { label: profit < 0 ? 'Margin (loss)' : 'Margin', value: pct(margin), primary: true } : { label: 'Selling price', value: money(p), primary: true };
      return {
        results: [
          primary,
          { label: profit < 0 ? 'Loss' : 'Profit', value: money(Math.abs(profit)) },
          ...(v.mode === 'price' ? [] : [{ label: 'Margin', value: pct(margin) }]),
          { label: 'Markup', value: markup },
        ],
        note: 'Margin is profit as a share of the selling price. Markup is profit as a share of the cost.',
      };
    },
  },
  {
    id: 'attendance-calculator',
    name: 'Attendance Calculator',
    description: 'Your attendance percentage, how many classes you can miss, or how many you need to attend to reach the target.',
    category: 'student',
    audiences: ['students'],
    keywords: ['attendance', 'attendance calculator', 'attendance percentage', '75 attendance', 'bunk calculator', 'how many classes can i skip', 'classes to attend', 'lectures', 'college attendance', 'shortage of attendance'],
    fields: [
      { id: 'held', label: 'Classes held', type: 'number', default: '40', min: 0, step: 1 },
      { id: 'attended', label: 'Classes attended', type: 'number', default: '32', min: 0, step: 1 },
      { id: 'target', label: 'Target', type: 'number', default: '75', suffix: '%', min: 1, max: 100 },
    ],
    compute: (v) => {
      const held = num(v.held);
      const att = num(v.attended);
      const target = num(v.target);
      if (!ok(held, att, target)) return wait('Enter classes held, classes attended and the target.');
      if (held <= 0) return wait('Enter how many classes have been held.');
      if (att < 0) return wait('Classes attended can’t be negative.');
      if (att > held) return wait('Classes attended can’t be more than classes held.');
      if (target <= 0 || target > 100) return wait('The target must be between 1 and 100%.');
      const t = target / 100;
      const cur = (att / held) * 100;
      const base: CalcResult[] = [
        { label: 'Attendance now', value: pct(cur), primary: true },
        { label: 'Attended', value: `${fmt(att, 0)} of ${fmt(held, 0)}` },
        { label: 'Missed', value: fmt(held - att, 0) },
      ];
      if (att / held >= t - 1e-12) {
        const k = Math.max(0, Math.floor((att - t * held) / t + 1e-9));
        return {
          summary: k > 0 ? `You can miss the next ${plural(k, 'class', 'classes')} and stay at or above ${pct(target)}.` : `You are at the line. Missing the next class would take you below ${pct(target)}.`,
          results: [...base, { label: 'Can miss', value: fmt(k, 0) }, ...(k > 0 ? [{ label: 'After missing them', value: pct((att / (held + k)) * 100) }] : [])],
        };
      }
      if (t >= 1) {
        return {
          summary: `You have missed a class, so ${pct(target)} can’t be reached again.`,
          results: [...base, { label: 'Classes needed', value: 'Not possible' }],
        };
      }
      const need = Math.ceil((t * held - att) / (1 - t) - 1e-9);
      return {
        summary: `Attend the next ${plural(need, 'class', 'classes')} in a row to reach ${pct(target)}.`,
        results: [...base, { label: 'Classes needed in a row', value: fmt(need, 0) }, { label: 'After attending them', value: pct(((att + need) / (held + need)) * 100) }],
      };
    },
  },
  {
    id: 'cgpa-to-percentage',
    name: 'CGPA to Percentage',
    description: 'Convert CGPA to a percentage with the ×9.5 rule, a simple ratio or your own multiplier.',
    category: 'student',
    audiences: ['students'],
    keywords: ['cgpa to percentage', 'cgpa converter', 'gpa to percentage', 'cgpa into percentage', 'cbse cgpa', '9.5 formula', 'sgpa to percentage', '10 point scale', '4 point gpa', 'grade point to percent'],
    fields: [
      { id: 'cgpa', label: 'CGPA', type: 'number', default: '8.2', min: 0, step: 0.01 },
      { id: 'scale', label: 'Out of', type: 'select', default: '10', options: [opt('10', '10'), opt('4', '4'), opt('5', '5')] },
      { id: 'formula', label: 'Formula', type: 'select', default: 'cbse', options: [opt('cbse', '× 9.5 (CBSE)'), opt('ratio', 'CGPA ÷ scale × 100'), opt('custom', 'Custom multiplier')] },
      { id: 'mult', label: 'Multiplier', type: 'number', default: '10', step: 0.1, showIf: is('formula', 'custom'), hint: 'Percentage = CGPA × this number.' },
    ],
    compute: (v) => {
      const g = num(v.cgpa);
      const scale = num(v.scale) || 10;
      if (!ok(g)) return wait('Enter your CGPA.');
      if (g < 0) return wait('CGPA can’t be negative.');
      if (g > scale) return wait(`A CGPA can’t be above ${fmt(scale)} on this scale.`);
      const cbse = g * (10 / scale) * 9.5;
      const ratio = (g / scale) * 100;
      const mult = num(v.mult);
      const custom = ok(mult) ? g * mult : NaN;
      const main = v.formula === 'ratio' ? ratio : v.formula === 'custom' ? custom : cbse;
      if (!ok(main)) return wait('Enter the multiplier.');
      return {
        results: [
          { label: 'Percentage', value: pct(main), primary: true },
          { label: '× 9.5 rule', value: pct(cbse) },
          { label: 'CGPA ÷ scale × 100', value: pct(ratio) },
          ...(v.formula === 'custom' ? [{ label: `× ${fmt(mult)}`, value: pct(custom) }] : []),
        ],
        note: `${v.formula === 'cbse' && scale !== 10 ? 'The ×9.5 rule is meant for a 10-point scale, so your CGPA was first scaled to 10. ' : ''}Universities and boards use different formulas. Your marksheet or institution’s rules decide the official figure.`,
      };
    },
  },
  {
    id: 'sgpa-calculator',
    name: 'SGPA and CGPA Calculator',
    description: 'SGPA from each subject’s credits and grade points, and CGPA across semesters.',
    category: 'student',
    audiences: ['students'],
    keywords: ['sgpa', 'sgpa calculator', 'cgpa calculator', 'gpa calculator', 'semester gpa', 'credit points', 'grade points', 'calculate cgpa from sgpa', 'credits', 'university gpa', 'vtu', 'anna university'],
    fields: [
      {
        id: 'subjects',
        label: 'This semester',
        type: 'rows',
        columns: [
          { id: 'name', label: 'Subject', type: 'text', placeholder: 'Optional' },
          { id: 'credits', label: 'Credits', type: 'number', placeholder: '4' },
          { id: 'gp', label: 'Grade point', type: 'text', placeholder: '9 or A+' },
        ],
        default: JSON.stringify([
          ['Maths', '4', '9'],
          ['Physics', '4', '8'],
          ['Chemistry', '3', '8'],
          ['English', '2', '10'],
          ['Lab', '1', '9'],
        ]),
        addLabel: 'Add subject',
        hint: 'Grade points are numbers, or letters on the common 10-point scale: O 10, A+ 9, A 8, B+ 7, B 6, C 5, P 4, F 0.',
      },
      {
        id: 'previous',
        label: 'Earlier semesters (optional)',
        type: 'rows',
        columns: [
          { id: 'sgpa', label: 'SGPA', type: 'number', placeholder: '8.5' },
          { id: 'credits', label: 'Credits', type: 'number', placeholder: '20' },
        ],
        default: '[]',
        addLabel: 'Add semester',
        hint: 'Add these to get your CGPA. Leave credits blank to weight each semester equally.',
      },
    ],
    compute: (v) => {
      const rows = parseRows(v.subjects);
      let credits = 0;
      let points = 0;
      let skipped = 0;
      rows.forEach((r) => {
        const c = num(r[1]);
        const gp = gradePoint(r[2] ?? '');
        if (ok(c, gp) && c > 0 && gp >= 0) {
          credits += c;
          points += c * gp;
        } else if (r.some((x) => x.trim())) skipped++;
      });
      if (credits <= 0) return wait('Add at least one subject with credits and a grade point.');
      const sgpa = points / credits;
      const prev = parseRows(v.previous)
        .map((r) => [num(r[0]), num(r[1])] as const)
        .filter(([s]) => Number.isFinite(s));
      const results: CalcResult[] = [
        { label: 'SGPA', value: fixed(sgpa, 2), primary: true },
        { label: 'Credits', value: fmt(credits) },
        { label: 'Credit points', value: fmt(points) },
      ];
      let note = skipped ? `Skipped ${plural(skipped, 'row')} without valid credits and a grade point. ` : '';
      if (prev.length) {
        const weighted = prev.every(([, c]) => Number.isFinite(c) && c > 0);
        const cgpa = weighted
          ? (prev.reduce((s, [g, c]) => s + g * c, 0) + points) / (prev.reduce((s, [, c]) => s + c, 0) + credits)
          : (prev.reduce((s, [g]) => s + g, 0) + sgpa) / (prev.length + 1);
        results.splice(1, 0, { label: `CGPA over ${prev.length + 1} semesters`, value: fixed(cgpa, 2) });
        note += weighted ? 'CGPA weights each semester by its credits.' : 'CGPA is a plain average of semesters because some credits are missing.';
      }
      return { summary: `SGPA = credit points ÷ credits = ${fmt(points)} ÷ ${fmt(credits)}`, results, note: note.trim() || undefined };
    },
  },
  {
    id: 'final-grade-needed',
    name: 'Final Grade Calculator',
    description: 'The score you need on the final exam to reach the overall grade you want.',
    category: 'student',
    audiences: ['students'],
    keywords: ['final grade calculator', 'what do i need on my final', 'final exam calculator', 'grade needed', 'required score', 'exam weight', 'weighted grade', 'pass mark', 'final exam score'],
    fields: [
      { id: 'current', label: 'Current grade', type: 'number', default: '78', suffix: '%', min: 0 },
      { id: 'weight', label: 'Final exam is worth', type: 'number', default: '30', suffix: '% of the grade', min: 0, max: 100 },
      { id: 'goal', label: 'Grade you want', type: 'number', default: '80', suffix: '%', min: 0 },
    ],
    compute: (v) => {
      const cur = num(v.current);
      const w = num(v.weight);
      const goal = num(v.goal);
      if (!ok(cur, w, goal)) return wait('Enter your current grade, the final’s weight and the grade you want.');
      if (w <= 0 || w > 100) return wait('The final’s weight must be between 0 and 100%.');
      const f = w / 100;
      const need = (goal - cur * (1 - f)) / f;
      const best = cur * (1 - f) + 100 * f;
      const worst = cur * (1 - f);
      const results: CalcResult[] = [
        { label: 'Score needed on the final', value: need > 100 ? 'Not reachable' : pct(Math.max(0, need)), primary: true },
        { label: 'With 100% on the final', value: pct(best) },
        { label: 'With 0% on the final', value: pct(worst) },
      ];
      const summary =
        need > 100
          ? `You would need ${pct(need)} on the final. The most you can reach is ${pct(best)}.`
          : need <= 0
            ? `You already have ${pct(goal)} secured, even with 0% on the final.`
            : `Score at least ${pct(need)} on the final to finish with ${pct(goal)}.`;
      return { summary, results, note: 'Assumes your current grade covers everything except the final.' };
    },
  },
  {
    id: 'marks-percentage',
    name: 'Marks Percentage Calculator',
    description: 'Percentage from total marks or subject by subject, with an example grade band.',
    category: 'student',
    audiences: ['students'],
    keywords: ['marks percentage', 'percentage of marks', 'marks to percentage', 'exam percentage', 'board exam percentage', 'total marks', 'out of 500', 'grade calculator', 'subject wise marks', 'result percentage'],
    fields: [
      { id: 'mode', label: 'Enter', type: 'select', default: 'total', options: [opt('total', 'Totals'), opt('subjects', 'Each subject')] },
      { id: 'obtained', label: 'Marks obtained', type: 'number', default: '412', min: 0, showIf: is('mode', 'total') },
      { id: 'total', label: 'Out of', type: 'number', default: '500', min: 0, showIf: is('mode', 'total') },
      {
        id: 'rows',
        label: 'Subjects',
        type: 'rows',
        showIf: is('mode', 'subjects'),
        columns: [
          { id: 'name', label: 'Subject', type: 'text', placeholder: 'Optional' },
          { id: 'marks', label: 'Marks', type: 'number', placeholder: '78' },
          { id: 'max', label: 'Out of', type: 'number', placeholder: '100' },
        ],
        default: JSON.stringify([
          ['English', '82', '100'],
          ['Maths', '91', '100'],
          ['Science', '76', '100'],
          ['Social science', '85', '100'],
          ['Hindi', '78', '100'],
        ]),
        addLabel: 'Add subject',
      },
    ],
    compute: (v) => {
      let got: number;
      let max: number;
      const tables: CalcTable[] = [];
      let skipped = 0;
      if (v.mode === 'subjects') {
        const rows = parseRows(v.rows);
        got = 0;
        max = 0;
        const list: string[][] = [];
        rows.forEach((r, i) => {
          const m = num(r[1]);
          const t = num(r[2]);
          if (ok(m, t) && t > 0 && m >= 0) {
            got += m;
            max += t;
            list.push([r[0]?.trim() || `Subject ${i + 1}`, `${fmt(m)} / ${fmt(t)}`, pct((m / t) * 100)]);
          } else if (r.some((x) => x.trim())) skipped++;
        });
        if (max <= 0) return wait('Add at least one subject with marks and the maximum.');
        tables.push({ title: 'By subject', head: ['Subject', 'Marks', 'Percent'], rows: list });
      } else {
        got = num(v.obtained);
        max = num(v.total);
        if (!ok(got, max)) return wait('Enter the marks obtained and the total.');
        if (max <= 0) return wait('The total must be more than zero.');
        if (got < 0) return wait('Marks can’t be negative.');
      }
      const p = (got / max) * 100;
      const band = GRADE_BANDS.findIndex(([, , lo]) => Math.round(p) >= lo);
      tables.push({
        title: 'Example grade bands (CBSE-style). Your board or school may use different ones.',
        head: ['Grade', 'Percent'],
        rows: GRADE_BANDS.map(([g, r]) => [g, r]),
        highlight: p <= 100 ? band : undefined,
      });
      return {
        results: [
          { label: 'Percentage', value: pct(p), primary: true },
          { label: 'Marks', value: `${fmt(got)} / ${fmt(max)}` },
          { label: 'Example grade', value: p <= 100 ? GRADE_BANDS[band][0] : 'n/a' },
        ],
        tables,
        note: p > 100 ? 'Marks obtained are more than the total. Check the numbers.' : skipped ? `Skipped ${plural(skipped, 'row')} without valid marks.` : undefined,
      };
    },
  },
];

export const getCalculator = (id: string) => calculators.find((c) => c.id === id);

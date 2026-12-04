import { decimalsOf, type Currency } from './biz-money';

const ONES = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function below100(n: number) {
  if (n < 20) return ONES[n];
  return TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : '');
}

function below1000(n: number) {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const parts: string[] = [];
  if (h) parts.push(`${ONES[h]} Hundred`);
  if (r) parts.push(below100(r));
  return parts.join(' ');
}

const SCALES = ['', 'Thousand', 'Million', 'Billion', 'Trillion', 'Quadrillion'];

export function internationalWords(n: number): string {
  if (n === 0) return 'Zero';
  const parts: string[] = [];
  let i = 0;
  while (n > 0) {
    const chunk = n % 1000;
    if (chunk) parts.unshift(SCALES[i] ? `${below1000(chunk)} ${SCALES[i]}` : below1000(chunk));
    n = Math.floor(n / 1000);
    i++;
  }
  return parts.join(' ');
}

export function indianWords(n: number): string {
  if (n === 0) return 'Zero';
  const parts: string[] = [];
  const crore = Math.floor(n / 10000000);
  let rest = n % 10000000;
  if (crore) parts.push(`${indianWords(crore)} Crore`);
  const lakh = Math.floor(rest / 100000);
  rest %= 100000;
  if (lakh) parts.push(`${below100(lakh)} Lakh`);
  const thousand = Math.floor(rest / 1000);
  rest %= 1000;
  if (thousand) parts.push(`${below100(thousand)} Thousand`);
  if (rest) parts.push(below1000(rest));
  return parts.join(' ');
}

const UNITS: Record<Currency, [string, string, string, string]> = {
  INR: ['Rupee', 'Rupees', 'Paisa', 'Paise'],
  USD: ['US Dollar', 'US Dollars', 'Cent', 'Cents'],
  EUR: ['Euro', 'Euros', 'Cent', 'Cents'],
  GBP: ['Pound', 'Pounds', 'Penny', 'Pence'],
  AUD: ['Australian Dollar', 'Australian Dollars', 'Cent', 'Cents'],
  CAD: ['Canadian Dollar', 'Canadian Dollars', 'Cent', 'Cents'],
  SGD: ['Singapore Dollar', 'Singapore Dollars', 'Cent', 'Cents'],
  AED: ['Dirham', 'Dirhams', 'Fils', 'Fils'],
  JPY: ['Yen', 'Yen', '', ''],
  NZD: ['New Zealand Dollar', 'New Zealand Dollars', 'Cent', 'Cents'],
  CHF: ['Swiss Franc', 'Swiss Francs', 'Rappen', 'Rappen'],
  HKD: ['Hong Kong Dollar', 'Hong Kong Dollars', 'Cent', 'Cents'],
  ZAR: ['Rand', 'Rand', 'Cent', 'Cents'],
};

export function amountInWords(minor: number, c: Currency) {
  const neg = minor < 0;
  const abs = Math.abs(minor);
  const d = decimalsOf(c);
  const unit = 10 ** d;
  const major = Math.floor(abs / unit);
  const cents = abs % unit;
  const [one, many, minorOne, minorMany] = UNITS[c];
  const words = c === 'INR' ? indianWords : internationalWords;
  let out: string;
  if (c === 'INR') {
    out = `${many} ${words(major)}`;
    if (cents) out += ` and ${words(cents)} ${cents === 1 ? minorOne : minorMany}`;
  } else {
    out = `${words(major)} ${major === 1 ? one : many}`;
    if (cents) out += ` and ${words(cents)} ${cents === 1 ? minorOne : minorMany}`;
  }
  return `${neg ? 'Minus ' : ''}${out} Only`;
}

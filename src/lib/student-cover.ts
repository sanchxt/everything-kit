import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib';

export type CoverLayout = 'classic' | 'modern' | 'formal';
export type CoverSize = 'a4' | 'letter';

export type CoverData = {
  institution: string;
  department: string;
  title: string;
  subtitle: string;
  course: string;
  byName: string;
  byId: string;
  byClass: string;
  toName: string;
  toRole: string;
  date: string;
  layout: CoverLayout;
  size: CoverSize;
};

export type CoverLogo = { bytes: Uint8Array; kind: 'png' | 'jpg' };

export const SIZES: Record<CoverSize, [number, number]> = { a4: [595.28, 841.89], letter: [612, 792] };

const BLACK = rgb(0, 0, 0);

const SWAPS: Record<string, string> = {
  '‐': '-', '‑': '-', '‒': '-', '−': '-', '―': '—', '′': "'", '″': '"', '‹': '<', '›': '>', '₹': 'Rs.', '≤': '<=', '≥': '>=', '→': '->', '←': '<-', '×': 'x', '÷': '/', '≈': '~', '✓': 'v', '•': '•', 'ı': 'i', 'ł': 'l', 'Ł': 'L', 'đ': 'd', 'Đ': 'D', 'ø': 'o',
};

export function makeSafe(font: PDFFont) {
  const ok = new Set(font.getCharacterSet());
  return (text: string) =>
    Array.from(text.replace(/[\r\n\t]+/g, ' '))
      .map((ch) => {
        const cp = ch.codePointAt(0)!;
        if (ok.has(cp)) return ch;
        const swap = SWAPS[ch];
        if (swap && Array.from(swap).every((c) => ok.has(c.codePointAt(0)!))) return swap;
        const base = ch.normalize('NFKD').replace(/[̀-ͯ]/g, '');
        if (base && base !== ch && Array.from(base).every((c) => ok.has(c.codePointAt(0)!))) return base;
        return /\s/.test(ch) ? ' ' : '?';
      })
      .join('');
}

type Font = { f: PDFFont; safe: (s: string) => string };

function wrap(font: Font, text: string, size: number, max: number, limit = 6) {
  const words = font.safe(text).replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const out: string[] = [];
  let line = '';
  const width = (s: string) => font.f.widthOfTextAtSize(s, size);
  for (let w of words) {
    while (width(w) > max && w.length > 1) {
      let cut = w.length - 1;
      while (cut > 1 && width(w.slice(0, cut)) > max) cut--;
      if (line) {
        out.push(line);
        line = '';
      }
      out.push(w.slice(0, cut));
      w = w.slice(cut);
    }
    const next = line ? `${line} ${w}` : w;
    if (width(next) <= max) line = next;
    else {
      out.push(line);
      line = w;
    }
  }
  if (line) out.push(line);
  if (out.length > limit) {
    const kept = out.slice(0, limit);
    let last = `${kept[limit - 1]}…`;
    while (width(last) > max && last.length > 2) last = `${last.slice(0, -2)}…`;
    kept[limit - 1] = last;
    return kept;
  }
  return out;
}

type Align = 'left' | 'center' | 'right';

class Pen {
  constructor(
    public page: PDFPage,
    public w: number,
    public h: number,
  ) {}
  text(font: Font, text: string, size: number, x: number, y: number, align: Align = 'left') {
    const s = font.safe(text);
    if (!s.trim()) return;
    const tw = font.f.widthOfTextAtSize(s, size);
    const left = align === 'center' ? x - tw / 2 : align === 'right' ? x - tw : x;
    this.page.drawText(s, { x: left, y, size, font: font.f, color: BLACK });
  }
  block(font: Font, text: string, size: number, x: number, top: number, max: number, align: Align = 'left', leading = 1.25, limit = 6) {
    if (!text.trim()) return top;
    const lines = wrap(font, text, size, max, limit);
    let y = top;
    for (const l of lines) {
      y -= size;
      this.text(font, l, size, x, y, align);
      y -= size * (leading - 1);
    }
    return y;
  }
  rule(x1: number, x2: number, y: number, thickness = 0.75) {
    this.page.drawLine({ start: { x: x1, y }, end: { x: x2, y }, thickness, color: BLACK });
  }
  rect(inset: number, thickness: number) {
    this.page.drawRectangle({ x: inset, y: inset, width: this.w - inset * 2, height: this.h - inset * 2, borderColor: BLACK, borderWidth: thickness });
  }
  image(img: PDFImage, x: number, top: number, maxW: number, maxH: number, align: Align) {
    const s = Math.min(maxW / img.width, maxH / img.height, 1.5);
    const w = img.width * s;
    const h = img.height * s;
    const left = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    this.page.drawImage(img, { x: left, y: top - h, width: w, height: h });
    return top - h;
  }
}

export function formatCoverDate(iso: string) {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso.trim();
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return `${+m[3]} ${months[+m[2] - 1]} ${m[1]}`;
}

const t = (s: string) => s.replace(/\s+/g, ' ').trim();

function byLines(d: CoverData) {
  return [t(d.byName), t(d.byId) && `Roll no. / ID: ${t(d.byId)}`, t(d.byClass) && `Class / Section: ${t(d.byClass)}`].filter(Boolean) as string[];
}

function toLines(d: CoverData) {
  return [t(d.toName), t(d.toRole)].filter(Boolean);
}

async function fonts(doc: PDFDocument, family: 'times' | 'helvetica') {
  const names =
    family === 'times'
      ? [StandardFonts.TimesRoman, StandardFonts.TimesRomanBold, StandardFonts.TimesRomanItalic]
      : [StandardFonts.Helvetica, StandardFonts.HelveticaBold, StandardFonts.HelveticaOblique];
  const [reg, bold, ital] = await Promise.all(names.map((n) => doc.embedFont(n)));
  const mk = (f: PDFFont): Font => ({ f, safe: makeSafe(f) });
  return { reg: mk(reg), bold: mk(bold), ital: mk(ital) };
}

function centred(pen: Pen, F: Awaited<ReturnType<typeof fonts>>, d: CoverData, logo: PDFImage | null, formal: boolean) {
  const { w, h } = pen;
  const cx = w / 2;
  const m = formal ? 84 : 72;
  const max = w - m * 2;
  let y = h - (formal ? 92 : 80);

  if (logo) y = pen.image(logo, cx, y, 110, 90, 'center') - 22;
  y = pen.block(F.bold, d.institution, formal ? 22 : 21, cx, y, max, 'center', 1.2, 3);
  if (t(d.department)) y = pen.block(F.reg, d.department, 14, cx, y - 8, max, 'center', 1.25, 2);

  const titleTop = Math.min(y - 70, h * 0.6);
  let ty = titleTop;
  if (formal) {
    pen.rule(cx - 90, cx + 90, ty + 26, 0.75);
  } else {
    pen.rule(cx - 60, cx + 60, ty + 26, 0.75);
  }
  ty = pen.block(F.bold, d.title || ' ', 28, cx, ty, max, 'center', 1.2, 4);
  if (t(d.subtitle)) ty = pen.block(F.ital, d.subtitle, 16, cx, ty - 10, max, 'center', 1.3, 3);
  if (t(d.course)) ty = pen.block(F.reg, `Course code: ${t(d.course)}`, 13, cx, ty - 14, max, 'center', 1.3, 2);
  if (formal) pen.rule(cx - 90, cx + 90, ty - 18, 0.75);

  const by = byLines(d);
  const to = toLines(d);
  const dateText = formatCoverDate(d.date);
  const bottom = formal ? 92 : 80;

  if (formal) {
    const rows = (by.length ? by.length + 1 : 0) + (to.length ? to.length + 1 : 0);
    let y2 = Math.min(ty - 60, bottom + 40 + rows * 17 + (by.length && to.length ? 18 : 0));
    if (by.length) {
      pen.text(F.bold, 'Submitted by', 13, cx, (y2 -= 13), 'center');
      for (const l of by) y2 = pen.block(F.reg, l, 13, cx, y2 - 4, max, 'center', 1, 1);
      y2 -= 18;
    }
    if (to.length) {
      pen.text(F.bold, 'Submitted to', 13, cx, (y2 -= 13), 'center');
      for (const l of to) y2 = pen.block(F.reg, l, 13, cx, y2 - 4, max, 'center', 1, 1);
    }
  } else {
    const colW = max / 2 - 12;
    const rows = Math.max(by.length, to.length) + 1;
    const top = Math.min(ty - 60, bottom + 50 + rows * 18);
    const column = (title: string, lines: string[], x: number, align: Align) => {
      if (!lines.length) return;
      let yy = top;
      pen.text(F.bold, title, 13, x, (yy -= 13), align);
      for (const l of lines) yy = pen.block(F.reg, l, 12.5, x, yy - 5, colW, align, 1, 1);
    };
    column('Submitted by', by, m, 'left');
    column('Submitted to', to, w - m, 'right');
  }
  if (dateText) pen.text(F.reg, `Date: ${dateText}`, 12.5, cx, bottom, 'center');
}

function modern(pen: Pen, F: Awaited<ReturnType<typeof fonts>>, d: CoverData, logo: PDFImage | null) {
  const { w, h } = pen;
  const m = 64;
  const max = w - m * 2;
  let y = h - 64;
  if (logo) {
    const bottom = pen.image(logo, m, y, 120, 56, 'left');
    y = bottom - 20;
  }
  y = pen.block(F.bold, d.institution, 15, m, y, max, 'left', 1.25, 3);
  if (t(d.department)) y = pen.block(F.reg, d.department, 12, m, y - 3, max, 'left', 1.3, 2);
  pen.rule(m, w - m, y - 16, 0.5);

  let ty = Math.min(y - 110, h * 0.62);
  pen.page.drawRectangle({ x: m, y: ty + 18, width: 44, height: 5, color: BLACK });
  ty = pen.block(F.bold, d.title || ' ', 32, m, ty, max, 'left', 1.15, 4);
  if (t(d.subtitle)) ty = pen.block(F.reg, d.subtitle, 16, m, ty - 10, max, 'left', 1.3, 3);
  if (t(d.course)) ty = pen.block(F.bold, t(d.course), 12, m, ty - 16, max, 'left', 1.3, 2);

  const by = byLines(d);
  const to = toLines(d);
  const dateText = formatCoverDate(d.date);
  const colW = max / 2 - 14;
  const rows = Math.max(by.length, to.length, 1);
  const top = Math.min(ty - 60, 64 + 70 + rows * 17);
  pen.rule(m, w - m, top + 14, 0.5);
  const column = (label: string, lines: string[], x: number) => {
    if (!lines.length) return;
    let yy = top;
    pen.text(F.bold, label.toUpperCase(), 8.5, x, (yy -= 9));
    for (const l of lines) yy = pen.block(F.reg, l, 11.5, x, yy - 6, colW, 'left', 1, 1);
  };
  column('Submitted by', by, m);
  column('Submitted to', to, m + max / 2 + 14);
  if (dateText) {
    pen.text(F.bold, 'DATE', 8.5, m, 64 + 20);
    pen.text(F.reg, dateText, 11.5, m, 64);
  }
}

export async function buildCover(d: CoverData, logo: CoverLogo | null) {
  const doc = await PDFDocument.create();
  const [w, h] = SIZES[d.size];
  const page = doc.addPage([w, h]);
  const title = t(d.title) || 'Cover page';
  doc.setTitle(title);
  doc.setCreator('everything-kit');
  doc.setProducer('everything-kit');
  if (t(d.byName)) doc.setAuthor(t(d.byName));
  const img = logo ? await (logo.kind === 'png' ? doc.embedPng(logo.bytes) : doc.embedJpg(logo.bytes)) : null;
  const pen = new Pen(page, w, h);
  if (d.layout === 'modern') modern(pen, await fonts(doc, 'helvetica'), d, img);
  else {
    if (d.layout === 'formal') {
      pen.rect(28, 2.2);
      pen.rect(35, 0.75);
    }
    centred(pen, await fonts(doc, 'times'), d, img, d.layout === 'formal');
  }
  return doc.save();
}

import { PDFDocument, rgb, type PDFImage, type PDFPage, type RGB } from 'pdf-lib';
import { embedFonts, type Face } from './pdf-font';

export type Paper = 'a4' | 'letter';
export const PAPER_SIZE: Record<Paper, [number, number]> = { a4: [595.28, 841.89], letter: [612, 792] };

export type Align = 'left' | 'right';
export interface Col {
  label: string;
  width: number;
  align?: Align;
}
export interface Table {
  cols: Col[];
  rows: string[][];
  foot?: string[][];
}
export interface Party {
  label: string;
  name: string;
  lines: string[];
}

export type Section =
  | { kind: 'parties'; items: Party[] }
  | { kind: 'table'; table: Table }
  | { kind: 'twin'; left: Table; right: Table }
  | { kind: 'totals'; rows: { label: string; value: string; strong?: boolean }[] }
  | { kind: 'pairs'; rows: [string, string][] }
  | { kind: 'amount'; label: string; value: string; note?: string }
  | { kind: 'text'; label: string; text: string }
  | { kind: 'sign'; image?: string; label: string; name?: string }
  | { kind: 'gap' };

export interface DocModel {
  title: string;
  accent: string;
  logo?: string;
  from: { name: string; lines: string[] };
  meta: [string, string][];
  sections: Section[];
  footer?: string;
  fileTitle?: string;
}

const INK = rgb(0.086, 0.082, 0.059);
const GREY = rgb(0.4, 0.4, 0.38);
const RULE = rgb(0.84, 0.84, 0.82);
const FILL = rgb(0.955, 0.952, 0.94);
const M = 48;

export function hexToRgb(hex: string): RGB {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return INK;
  const n = parseInt(m[1], 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

function dataUrlBytes(url: string) {
  const [head, body] = url.split(',');
  const bin = atob(body ?? '');
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { bytes, png: head.includes('image/png') };
}

async function embedImage(doc: PDFDocument, url?: string): Promise<PDFImage | undefined> {
  if (!url) return undefined;
  try {
    const { bytes, png } = dataUrlBytes(url);
    return png ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
  } catch {
    return undefined;
  }
}

function wrap(face: Face, text: string, size: number, width: number) {
  const out: string[] = [];
  for (const para of text.split(/\r?\n/)) {
    if (!para.trim()) {
      out.push('');
      continue;
    }
    let line = '';
    for (const word of para.split(/(\s+)/)) {
      if (!word) continue;
      const next = line + word;
      if (face.width(next.trimEnd(), size) <= width) {
        line = next;
        continue;
      }
      if (line.trim()) out.push(line.trimEnd());
      line = word.trimStart();
      while (line && face.width(line, size) > width) {
        let cut = line.length - 1;
        while (cut > 1 && face.width(line.slice(0, cut), size) > width) cut--;
        out.push(line.slice(0, cut));
        line = line.slice(cut);
      }
    }
    out.push(line.trimEnd());
  }
  while (out.length && out[out.length - 1] === '') out.pop();
  return out;
}

class Writer {
  doc: PDFDocument;
  pages: PDFPage[] = [];
  page!: PDFPage;
  y = 0;
  w: number;
  h: number;
  reg: Face;
  bold: Face;

  constructor(doc: PDFDocument, size: [number, number], reg: Face, bold: Face) {
    this.doc = doc;
    [this.w, this.h] = size;
    this.reg = reg;
    this.bold = bold;
    this.add();
  }

  get left() {
    return M;
  }
  get right() {
    return this.w - M;
  }
  get inner() {
    return this.w - M * 2;
  }

  add() {
    this.page = this.doc.addPage([this.w, this.h]);
    this.pages.push(this.page);
    this.y = this.h - M;
  }

  ensure(height: number) {
    if (this.y - height < M + 18) {
      this.add();
    }
  }

  text(t: string, x: number, size: number, opts: { face?: Face; color?: RGB; align?: Align | 'center'; y?: number } = {}) {
    const face = opts.face ?? this.reg;
    const wdt = face.width(t, size);
    const px = opts.align === 'right' ? x - wdt : opts.align === 'center' ? x - wdt / 2 : x;
    face.draw(this.page, t, { x: px, y: opts.y ?? this.y, size, color: opts.color ?? INK });
  }

  rule(y: number, x1 = this.left, x2 = this.right, color = RULE, thickness = 0.75) {
    this.page.drawLine({ start: { x: x1, y }, end: { x: x2, y }, thickness, color });
  }
}

const LH = 1.38;

function label(w: Writer, t: string, x: number, y: number, align: Align = 'left') {
  w.text(t.toUpperCase(), x, 7.5, { color: GREY, align, face: w.bold, y });
}

function header(w: Writer, m: DocModel, logo: PDFImage | undefined, accent: RGB) {
  const top = w.y;
  let ly = top;
  if (logo) {
    const s = Math.min(150 / logo.width, 54 / logo.height, 1);
    const lw = logo.width * s;
    const lh = logo.height * s;
    w.page.drawImage(logo, { x: w.left, y: ly - lh, width: lw, height: lh });
    ly -= lh + 14;
  }
  const colW = w.inner * 0.52;
  if (m.from.name) {
    for (const line of wrap(w.bold, m.from.name, 13, colW)) {
      w.text(line, w.left, 13, { face: w.bold, y: ly - 12 });
      ly -= 13 * 1.3;
    }
    ly -= 3;
  }
  for (const raw of m.from.lines) {
    for (const line of wrap(w.reg, raw, 9, colW)) {
      w.text(line, w.left, 9, { color: GREY, y: ly - 9 });
      ly -= 9 * LH;
    }
  }

  let ry = top;
  w.text(m.title, w.right, 22, { face: w.bold, color: accent, align: 'right', y: ry - 19 });
  ry -= 34;
  const metaW = Math.min(230, w.inner * 0.44);
  for (const [k, v] of m.meta) {
    if (!v) continue;
    const lines = wrap(w.reg, v, 9, metaW - 92);
    w.text(k, w.right - metaW, 8.5, { color: GREY, y: ry - 9 });
    lines.forEach((l, i) => w.text(l, w.right, 9, { align: 'right', y: ry - 9 - i * 9 * LH }));
    ry -= Math.max(1, lines.length) * 9 * LH + 3;
  }
  w.y = Math.min(ly, ry) - 12;
  w.rule(w.y, w.left, w.right, accent, 1.25);
  w.y -= 22;
}

function parties(w: Writer, items: Party[]) {
  const list = items.filter((p) => p.name || p.lines.some(Boolean));
  if (!list.length) return;
  const gap = 20;
  const colW = (w.inner - gap * (list.length - 1)) / list.length;
  const blocks = list.map((p) => ({
    p,
    name: p.name ? wrap(w.bold, p.name, 10.5, colW) : [],
    lines: p.lines.filter(Boolean).flatMap((l) => wrap(w.reg, l, 9, colW)),
  }));
  const height = Math.max(...blocks.map((b) => 14 + b.name.length * 10.5 * 1.3 + b.lines.length * 9 * LH));
  w.ensure(height);
  blocks.forEach((b, i) => {
    const x = w.left + i * (colW + gap);
    let y = w.y;
    label(w, b.p.label, x, y - 7);
    y -= 16;
    for (const n of b.name) {
      w.text(n, x, 10.5, { face: w.bold, y: y - 9 });
      y -= 10.5 * 1.3;
    }
    for (const l of b.lines) {
      w.text(l, x, 9, { color: GREY, y: y - 8 });
      y -= 9 * LH;
    }
  });
  w.y -= height + 18;
}

function colXs(x: number, width: number, cols: Col[]) {
  const total = cols.reduce((a, c) => a + c.width, 0);
  const xs: { x: number; w: number }[] = [];
  let cx = x;
  for (const c of cols) {
    const cw = (c.width / total) * width;
    xs.push({ x: cx, w: cw });
    cx += cw;
  }
  return xs;
}

const PAD = 6;

function tableRowHeight(w: Writer, cells: string[][]) {
  return Math.max(1, ...cells.map((c) => c.length)) * 9.5 * LH + PAD * 2 - 3;
}

function drawCells(w: Writer, cols: Col[], xs: { x: number; w: number }[], cells: string[][], bold = false, size = 9.5) {
  cells.forEach((lines, i) => {
    const align = cols[i].align ?? 'left';
    const cx = align === 'right' ? xs[i].x + xs[i].w - PAD : xs[i].x + PAD;
    lines.forEach((l, k) => w.text(l, cx, size, { align, face: bold ? w.bold : w.reg, y: w.y - PAD - 7.5 - k * size * LH }));
  });
}

function fixHead(w: Writer, x: number, width: number, cols: Col[], xs: { x: number; w: number }[]) {
  const h = 22;
  w.page.drawRectangle({ x, y: w.y - h, width, height: h, color: FILL });
  cols.forEach((c, i) => {
    const align = c.align ?? 'left';
    label(w, c.label, align === 'right' ? xs[i].x + xs[i].w - PAD : xs[i].x + PAD, w.y - 14, align);
  });
  w.y -= h;
}

function table(w: Writer, t: Table) {
  const x = w.left;
  const width = w.inner;
  const xs = colXs(x, width, t.cols);
  const head = () => fixHead(w, x, width, t.cols, xs);
  w.ensure(22 + 30);
  head();
  for (const row of t.rows) {
    const cells = row.map((v, i) => wrap(w.reg, v, 9.5, xs[i].w - PAD * 2));
    const h = tableRowHeight(w, cells);
    if (w.y - h < M + 18) {
      w.add();
      head();
    }
    drawCells(w, t.cols, xs, cells);
    w.y -= h;
    w.rule(w.y);
  }
  for (const row of t.foot ?? []) {
    const cells = row.map((v, i) => wrap(w.bold, v, 9.5, xs[i].w - PAD * 2));
    const h = tableRowHeight(w, cells);
    w.ensure(h);
    drawCells(w, t.cols, xs, cells, true);
    w.y -= h;
    w.rule(w.y);
  }
  w.y -= 14;
}

function twin(w: Writer, a: Table, b: Table) {
  const gap = 18;
  const half = (w.inner - gap) / 2;
  const sides = [
    { t: a, x: w.left },
    { t: b, x: w.left + half + gap },
  ].map((s) => ({ ...s, xs: colXs(s.x, half, s.t.cols) }));
  const n = Math.max(a.rows.length, b.rows.length);
  const cellsOf = (s: (typeof sides)[number], row: string[] | undefined, face: Face) =>
    s.t.cols.map((_, i) => (row ? wrap(face, row[i] ?? '', 9.5, s.xs[i].w - PAD * 2) : []));
  const head = () => {
    const y = w.y;
    for (const s of sides) {
      w.y = y;
      fixHead(w, s.x, half, s.t.cols, s.xs);
    }
  };
  w.ensure(52);
  head();
  const emit = (rows: (string[] | undefined)[], bold: boolean) => {
    const cells = sides.map((s, i) => cellsOf(s, rows[i], bold ? w.bold : w.reg));
    const h = Math.max(...cells.map((c) => tableRowHeight(w, c)));
    if (w.y - h < M + 18) {
      w.add();
      head();
    }
    sides.forEach((s, i) => {
      drawCells(w, s.t.cols, s.xs, cells[i], bold);
    });
    w.y -= h;
    sides.forEach((s) => w.rule(w.y, s.x, s.x + half));
  };
  for (let i = 0; i < n; i++) emit([a.rows[i], b.rows[i]], false);
  const fn = Math.max(a.foot?.length ?? 0, b.foot?.length ?? 0);
  for (let i = 0; i < fn; i++) emit([a.foot?.[i], b.foot?.[i]], true);
  w.y -= 14;
}

function totals(w: Writer, rows: { label: string; value: string; strong?: boolean }[], accent: RGB) {
  const bw = Math.min(260, w.inner * 0.5);
  const x = w.right - bw;
  const height = rows.reduce((a, r) => a + (r.strong ? 26 : 18), 0);
  w.ensure(height);
  for (const r of rows) {
    if (r.strong) {
      w.rule(w.y + 2, x, w.right, INK, 0.9);
      w.y -= 6;
      w.text(r.label, x + PAD, 11, { face: w.bold, y: w.y - 11 });
      w.text(r.value, w.right - PAD, 11, { face: w.bold, align: 'right', y: w.y - 11, color: accent });
      w.y -= 20;
    } else {
      w.text(r.label, x + PAD, 9.5, { color: GREY, y: w.y - 10 });
      w.text(r.value, w.right - PAD, 9.5, { align: 'right', y: w.y - 10 });
      w.y -= 18;
    }
  }
  w.y -= 12;
}

function pairs(w: Writer, rows: [string, string][]) {
  const list = rows.filter(([, v]) => v);
  if (!list.length) return;
  const gap = 20;
  const colW = (w.inner - gap) / 2;
  for (let i = 0; i < list.length; i += 2) {
    const pair = list.slice(i, i + 2).map(([k, v]) => ({ k, lines: wrap(w.reg, v, 10, colW) }));
    const h = 14 + Math.max(...pair.map((p) => p.lines.length)) * 10 * LH + 8;
    w.ensure(h);
    pair.forEach((p, j) => {
      const x = w.left + j * (colW + gap);
      label(w, p.k, x, w.y - 8);
      p.lines.forEach((l, k) => w.text(l, x, 10, { y: w.y - 22 - k * 10 * LH }));
    });
    w.y -= h;
  }
  w.y -= 6;
}

function amount(w: Writer, s: { label: string; value: string; note?: string }, accent: RGB) {
  const noteLines = s.note ? wrap(w.reg, s.note, 9.5, w.inner - 32) : [];
  const h = 62 + noteLines.length * 9.5 * LH;
  w.ensure(h);
  w.page.drawRectangle({ x: w.left, y: w.y - h, width: w.inner, height: h, color: FILL });
  w.page.drawRectangle({ x: w.left, y: w.y - h, width: 3, height: h, color: accent });
  label(w, s.label, w.left + 16, w.y - 18);
  w.text(s.value, w.left + 16, 22, { face: w.bold, y: w.y - 44 });
  noteLines.forEach((l, i) => w.text(l, w.left + 16, 9.5, { color: GREY, y: w.y - 60 - i * 9.5 * LH }));
  w.y -= h + 20;
}

function textBlock(w: Writer, s: { label: string; text: string }) {
  if (!s.text.trim()) return;
  const lines = wrap(w.reg, s.text, 9, w.inner);
  w.ensure(16 + Math.min(lines.length, 3) * 9 * LH);
  label(w, s.label, w.left, w.y - 8);
  w.y -= 16;
  for (const l of lines) {
    w.ensure(9 * LH);
    w.text(l, w.left, 9, { y: w.y - 9 });
    w.y -= 9 * LH;
  }
  w.y -= 14;
}

async function sign(w: Writer, s: { image?: string; label: string; name?: string }) {
  const img = await embedImage(w.doc, s.image);
  const bw = 180;
  const x = w.right - bw;
  const ih = img ? Math.min(52, img.height * Math.min(bw / img.width, 1)) : 36;
  w.ensure(ih + 40);
  w.y -= 8;
  if (img) {
    const sc = Math.min(bw / img.width, 52 / img.height);
    const iw = img.width * sc;
    w.page.drawImage(img, { x: w.right - iw, y: w.y - img.height * sc, width: iw, height: img.height * sc });
  }
  w.y -= ih + 6;
  w.rule(w.y, x, w.right, INK, 0.6);
  w.y -= 12;
  if (s.name) {
    w.text(s.name, w.right, 9.5, { align: 'right', face: w.bold, y: w.y - 2 });
    w.y -= 13;
  }
  w.text(s.label, w.right, 8.5, { align: 'right', color: GREY, y: w.y - 2 });
  w.y -= 20;
}

export async function buildPdf(m: DocModel, paper: Paper) {
  const doc = await PDFDocument.create();
  doc.setTitle(m.fileTitle ?? m.title);
  doc.setCreator('everything-kit');
  doc.setProducer('everything-kit');
  if (m.from.name) doc.setAuthor(m.from.name);
  const { regular, bold } = await embedFonts(doc);
  const accent = hexToRgb(m.accent);
  const w = new Writer(doc, PAPER_SIZE[paper], regular, bold);
  const logo = await embedImage(doc, m.logo);
  header(w, m, logo, accent);
  for (const s of m.sections) {
    if (s.kind === 'parties') parties(w, s.items);
    else if (s.kind === 'table') table(w, s.table);
    else if (s.kind === 'twin') twin(w, s.left, s.right);
    else if (s.kind === 'totals') totals(w, s.rows, accent);
    else if (s.kind === 'pairs') pairs(w, s.rows);
    else if (s.kind === 'amount') amount(w, s, accent);
    else if (s.kind === 'text') textBlock(w, s);
    else if (s.kind === 'sign') await sign(w, s);
    else if (s.kind === 'gap') w.y -= 10;
  }
  const n = w.pages.length;
  w.pages.forEach((p, i) => {
    w.page = p;
    if (m.footer) w.text(m.footer, w.w / 2, 7.5, { align: 'center', color: GREY, y: M - 14 });
    if (n > 1) w.text(`Page ${i + 1} of ${n}`, w.right, 7.5, { align: 'right', color: GREY, y: M - 14 });
  });
  return doc.save();
}

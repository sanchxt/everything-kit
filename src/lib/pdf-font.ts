import fontkit from '@pdf-lib/fontkit';
import { rgb, type PDFDocument, type PDFFont, type PDFPage, type RGB } from 'pdf-lib';
import latinUrl from '@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url';
import extUrl from '@fontsource-variable/geist/files/geist-latin-ext-wght-normal.woff2?url';

type KitFont = ReturnType<typeof fontkit.create> & Record<string, any>;

let sources: Promise<Uint8Array[]> | null = null;
const prepared = new Map<string, KitFont>();

function loadSources() {
  sources ??= Promise.all([latinUrl, extUrl].map((u) => fetch(u).then((r) => r.arrayBuffer()).then((b) => new Uint8Array(b))));
  return sources;
}

type Pt = { x: number; y: number; on: boolean };

function encodeOutline(commands: { command: string; args: number[] }[]) {
  const contours: Pt[][] = [];
  let cur: Pt[] = [];
  const close = () => {
    const first = cur[0];
    const last = cur[cur.length - 1];
    if (cur.length > 1 && first.on && last.on && first.x === last.x && first.y === last.y) cur.pop();
    if (cur.length) contours.push(cur);
    cur = [];
  };
  for (const { command, args } of commands) {
    const a = args.map(Math.round);
    if (command === 'moveTo') {
      close();
      cur.push({ x: a[0], y: a[1], on: true });
    } else if (command === 'lineTo') cur.push({ x: a[0], y: a[1], on: true });
    else if (command === 'quadraticCurveTo') cur.push({ x: a[0], y: a[1], on: false }, { x: a[2], y: a[3], on: true });
    else if (command === 'bezierCurveTo') cur.push({ x: a[4], y: a[5], on: true });
    else if (command === 'closePath') close();
  }
  close();
  const pts = contours.flat();
  if (!pts.length) return new Uint8Array(0);
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const size = 10 + contours.length * 2 + 2 + pts.length * 5;
  const out = new DataView(new ArrayBuffer(size + ((4 - (size % 4)) % 4)));
  let o = 0;
  const i16 = (v: number) => (out.setInt16(o, v), (o += 2));
  i16(contours.length);
  i16(Math.min(...xs));
  i16(Math.min(...ys));
  i16(Math.max(...xs));
  i16(Math.max(...ys));
  let end = -1;
  for (const c of contours) i16((end += c.length));
  i16(0);
  for (const p of pts) out.setUint8(o++, p.on ? 1 : 0);
  let last = 0;
  for (const p of pts) i16(p.x - last), (last = p.x);
  last = 0;
  for (const p of pts) i16(p.y - last), (last = p.y);
  return new Uint8Array(out.buffer);
}

function flatGlyph(this: any, gid: number) {
  const glyph = this.font.getGlyph(gid);
  const empty = this.font._getTableStream('glyf').readBuffer(0);
  const buffer = empty.constructor.from(encodeOutline(glyph.path.commands));
  this.glyf.push(buffer);
  this.loca.offsets.push(this.offset);
  this.hmtx.metrics.push({ advance: glyph.advanceWidth, bearing: glyph._getMetrics().leftBearing });
  this.offset += buffer.length;
  return this.glyf.length - 1;
}

function varied(glyphs: any[], processor: any) {
  const Point = glyphs.find((g) => g.points?.length).points[0].constructor;
  const phantom = () => Array.from({ length: 4 }, () => new Point(false, true, 0, 0));
  return glyphs.map((g, gid) => {
    if (g.numberOfContours > 0 && g.points) {
      const points = g.points.map((p: any) => p.copy());
      processor.transformPoints(gid, [...points, ...phantom()]);
      return { ...g, points };
    }
    if (g.numberOfContours < 0 && g.components) {
      const points = g.components.map((c: any) => new Point(true, true, c.dx, c.dy));
      processor.transformPoints(gid, [...points, ...phantom()]);
      const components = g.components.map((c: any, i: number) => Object.assign(Object.create(Object.getPrototypeOf(c)), c, { dx: points[i].x, dy: points[i].y }));
      return { ...g, components };
    }
    return g;
  });
}

function prepare(bytes: Uint8Array, key: string, weight: number) {
  const id = `${key}:${weight}`;
  let font = prepared.get(id);
  if (!font) {
    font = fontkit.create(bytes) as KitFont;
    if (weight !== 400) {
      const plain = fontkit.create(bytes) as KitFont;
      plain.getGlyph(0);
      font.variationCoords = [weight];
      font._transformedGlyphs = varied(plain._transformedGlyphs, font._variationProcessor);
    }
    const get = font.getGlyph.bind(font);
    font.getGlyph = (gid: number, chars?: number[]) => {
      const g = get(gid, chars);
      if (chars?.length && !g.codePoints?.length) g.codePoints = chars;
      return g;
    };
    const make = font.createSubset.bind(font);
    font.createSubset = () => {
      const subset = make();
      Object.assign(subset, { _addGlyph: flatGlyph });
      return subset;
    };
    prepared.set(id, font);
  }
  return font;
}

export interface Face {
  fonts: PDFFont[];
  width: (text: string, size: number) => number;
  draw: (page: PDFPage, text: string, opts: { x: number; y: number; size: number; color?: RGB }) => void;
}

const SPACES = /[    ]/g;

function makeFace(fonts: PDFFont[], kits: KitFont[]): Face {
  const pick = (cp: number) => kits.findIndex((k) => k.hasGlyphForCodePoint(cp));
  const runs = (text: string) => {
    const out: { font: number; text: string }[] = [];
    for (const ch of text.replace(SPACES, ' ')) {
      let f = pick(ch.codePointAt(0)!);
      let c = ch;
      if (f < 0) {
        f = 0;
        c = '?';
      }
      const last = out[out.length - 1];
      if (last && last.font === f) last.text += c;
      else out.push({ font: f, text: c });
    }
    return out;
  };
  const width = (text: string, size: number) => runs(text).reduce((w, r) => w + fonts[r.font].widthOfTextAtSize(r.text, size), 0);
  const draw: Face['draw'] = (page, text, { x, y, size, color = rgb(0, 0, 0) }) => {
    let cx = x;
    for (const r of runs(text)) {
      page.drawText(r.text, { x: cx, y, size, font: fonts[r.font], color });
      cx += fonts[r.font].widthOfTextAtSize(r.text, size);
    }
  };
  return { fonts, width, draw };
}

async function embedWeight(doc: PDFDocument, data: Uint8Array[], weight: number) {
  const kits = data.map((b, i) => prepare(b, String(i), weight));
  const fonts: PDFFont[] = [];
  for (const [i, bytes] of data.entries()) {
    doc.registerFontkit({ create: () => kits[i] } as unknown as typeof fontkit);
    fonts.push(await doc.embedFont(bytes, { subset: true }));
  }
  return makeFace(fonts, kits);
}

export async function embedFonts(doc: PDFDocument) {
  const data = await loadSources();
  const regular = await embedWeight(doc, data, 400);
  const bold = await embedWeight(doc, data, 620);
  return { regular, bold };
}

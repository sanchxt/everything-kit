export type MetaRow = { label: string; value: string };
export type MetaGroup = { name: string; rows: MetaRow[] };
export type Gps = { lat: number; lon: number; alt?: number };
export type ImageKind = 'jpeg' | 'png' | 'webp' | 'other';
export type MetaReport = { kind: ImageKind; blocks: string[]; groups: MetaGroup[]; gps?: Gps; orientation?: number };
export type StripOptions = { keepIcc: boolean; keepOrientation: boolean };

type Val = number | number[] | string | Uint8Array;
type Ifd = Map<number, Val>;

const typeSize: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8 };
const latin1 = new TextDecoder('latin1');
const utf8 = new TextDecoder('utf-8');
const ascii = (b: Uint8Array, a: number, n: number) => latin1.decode(b.subarray(a, a + n));

export function detectKind(b: Uint8Array): ImageKind {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b[0] === 0x89 && ascii(b, 1, 3) === 'PNG') return 'png';
  if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') return 'webp';
  return 'other';
}

function parseTiff(b: Uint8Array) {
  if (b.length < 8) return null;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const order = v.getUint16(0);
  const le = order === 0x4949;
  if (!le && order !== 0x4d4d) return null;
  if (v.getUint16(2, le) !== 42) return null;
  const len = b.length;

  const value = (type: number, count: number, at: number): Val => {
    if (type === 2) return latin1.decode(b.subarray(at, at + count)).replace(/\0[\s\S]*$/, '').trim();
    if (type === 7) return b.subarray(at, at + count);
    const n = Math.min(count, 64);
    const out: number[] = [];
    for (let i = 0; i < n; i++) {
      const o = at + i * typeSize[type];
      switch (type) {
        case 1: out.push(b[o]); break;
        case 6: out.push(v.getInt8(o)); break;
        case 3: out.push(v.getUint16(o, le)); break;
        case 8: out.push(v.getInt16(o, le)); break;
        case 4: out.push(v.getUint32(o, le)); break;
        case 9: out.push(v.getInt32(o, le)); break;
        case 5: { const d = v.getUint32(o + 4, le); out.push(d ? v.getUint32(o, le) / d : 0); break; }
        case 10: { const d = v.getInt32(o + 4, le); out.push(d ? v.getInt32(o, le) / d : 0); break; }
        case 11: out.push(v.getFloat32(o, le)); break;
        case 12: out.push(v.getFloat64(o, le)); break;
      }
    }
    if (type === 1 && count > 1) return b.subarray(at, at + count);
    return out.length === 1 ? out[0] : out;
  };

  const readIfd = (off: number): { tags: Ifd; next: number } => {
    const tags: Ifd = new Map();
    if (off < 8 || off + 2 > len) return { tags, next: 0 };
    const n = v.getUint16(off, le);
    for (let i = 0; i < n; i++) {
      const e = off + 2 + i * 12;
      if (e + 12 > len) break;
      const tag = v.getUint16(e, le);
      const type = v.getUint16(e + 2, le);
      const count = v.getUint32(e + 4, le);
      const size = typeSize[type];
      if (!size || tag === 0x927c) continue;
      const total = size * count;
      const at = total <= 4 ? e + 8 : v.getUint32(e + 8, le);
      if (at + total > len) continue;
      tags.set(tag, value(type, count, at));
    }
    const nx = off + 2 + n * 12;
    return { tags, next: nx + 4 <= len ? v.getUint32(nx, le) : 0 };
  };

  const ifd0 = readIfd(v.getUint32(4, le));
  const ptr = (t: number) => (typeof ifd0.tags.get(t) === 'number' ? (ifd0.tags.get(t) as number) : 0);
  const exif = readIfd(ptr(0x8769)).tags;
  const gps = readIfd(ptr(0x8825)).tags;
  const thumb = ifd0.next ? readIfd(ifd0.next).tags : new Map();
  return { ifd0: ifd0.tags, exif, gps, hasThumb: thumb.has(0x0201) || thumb.size > 0 };
}

const orientationText: Record<number, string> = {
  1: 'Normal',
  2: 'Mirrored',
  3: 'Rotated 180°',
  4: 'Mirrored vertically',
  5: 'Mirrored, rotated 90° counter-clockwise',
  6: 'Rotated 90° clockwise',
  7: 'Mirrored, rotated 90° clockwise',
  8: 'Rotated 90° counter-clockwise',
};

const num = (v: Val | undefined) => (typeof v === 'number' ? v : Array.isArray(v) ? v[0] : undefined);
const str = (v: Val | undefined) => {
  if (v === undefined) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number') return String(+v.toFixed(4));
  if (Array.isArray(v)) return v.map((x) => +x.toFixed(4)).join(', ');
  return '';
};
const ucs2 = (v: Val | undefined) => {
  if (!(v instanceof Uint8Array)) return str(v);
  let s = '';
  for (let i = 0; i + 1 < v.length; i += 2) s += String.fromCharCode(v[i] | (v[i + 1] << 8));
  return s.replace(/\0+$/, '').trim();
};
const userComment = (v: Val | undefined) => {
  if (!(v instanceof Uint8Array) || v.length <= 8) return str(v);
  const head = ascii(v, 0, 8);
  const body = v.subarray(8);
  if (head.startsWith('UNICODE')) {
    let s = '';
    for (let i = 0; i + 1 < body.length; i += 2) s += String.fromCharCode((body[i] << 8) | body[i + 1]);
    return s.replace(/\0+$/, '').trim();
  }
  return utf8.decode(body).replace(/\0+$/, '').trim();
};

function exposureText(t: number) {
  if (!t) return '';
  return t >= 1 ? `${+t.toFixed(1)} s` : `1/${Math.round(1 / t)} s`;
}

function dms(v: Val | undefined, ref: Val | undefined, neg: string) {
  const a = Array.isArray(v) ? v : typeof v === 'number' ? [v] : null;
  if (!a) return undefined;
  const deg = (a[0] ?? 0) + (a[1] ?? 0) / 60 + (a[2] ?? 0) / 3600;
  if (!Number.isFinite(deg)) return undefined;
  return typeof ref === 'string' && ref.toUpperCase().startsWith(neg) ? -deg : deg;
}

const programs = ['Not set', 'Manual', 'Auto', 'Aperture priority', 'Shutter priority', 'Creative', 'Action', 'Portrait', 'Landscape'];
const metering: Record<number, string> = { 1: 'Average', 2: 'Centre-weighted', 3: 'Spot', 4: 'Multi-spot', 5: 'Pattern', 6: 'Partial' };

function describeTiff(t: NonNullable<ReturnType<typeof parseTiff>>, report: MetaReport) {
  const { ifd0, exif, gps } = t;
  const add = (group: string, label: string, value: string) => {
    if (!value) return;
    let g = report.groups.find((x) => x.name === group);
    if (!g) report.groups.push((g = { name: group, rows: [] }));
    if (!g.rows.some((r) => r.label === label)) g.rows.push({ label, value });
  };

  add('Camera', 'Make', str(ifd0.get(0x010f)));
  add('Camera', 'Model', str(ifd0.get(0x0110)));
  add('Camera', 'Lens make', str(exif.get(0xa433)));
  add('Camera', 'Lens', str(exif.get(0xa434)));
  add('Camera', 'Camera serial number', str(exif.get(0xa431)));
  add('Camera', 'Lens serial number', str(exif.get(0xa435)));
  add('Camera', 'Software', str(ifd0.get(0x0131)));

  const exp = num(exif.get(0x829a));
  if (exp) add('Shot', 'Exposure', exposureText(exp));
  const f = num(exif.get(0x829d));
  if (f) add('Shot', 'Aperture', `f/${+f.toFixed(1)}`);
  add('Shot', 'ISO', str(num(exif.get(0x8827))));
  const fl = num(exif.get(0x920a));
  if (fl) add('Shot', 'Focal length', `${+fl.toFixed(1)} mm`);
  const fl35 = num(exif.get(0xa405));
  if (fl35) add('Shot', 'Focal length (35 mm)', `${fl35} mm`);
  const bias = num(exif.get(0x9204));
  if (bias !== undefined) add('Shot', 'Exposure bias', `${bias > 0 ? '+' : ''}${+bias.toFixed(2)} EV`);
  const prog = num(exif.get(0x8822));
  if (prog !== undefined && programs[prog]) add('Shot', 'Exposure program', programs[prog]);
  const met = num(exif.get(0x9207));
  if (met !== undefined && metering[met]) add('Shot', 'Metering', metering[met]);
  const flash = num(exif.get(0x9209));
  if (flash !== undefined) add('Shot', 'Flash', flash & 1 ? 'Fired' : 'Did not fire');
  const wb = num(exif.get(0xa403));
  if (wb !== undefined) add('Shot', 'White balance', wb ? 'Manual' : 'Auto');
  const pw = num(exif.get(0xa002));
  const ph = num(exif.get(0xa003));
  if (pw && ph) add('Shot', 'Dimensions', `${pw} × ${ph}`);
  const orientation = num(ifd0.get(0x0112));
  if (orientation) {
    report.orientation = orientation;
    add('Shot', 'Orientation', orientationText[orientation] ?? String(orientation));
  }

  add('Dates', 'Taken', str(exif.get(0x9003)));
  add('Dates', 'Digitised', str(exif.get(0x9004)));
  add('Dates', 'Modified', str(ifd0.get(0x0132)));
  add('Dates', 'Time zone', str(exif.get(0x9011)) || str(exif.get(0x9010)));

  add('People and text', 'Artist', str(ifd0.get(0x013b)));
  add('People and text', 'Author', ucs2(ifd0.get(0x9c9d)));
  add('People and text', 'Owner', str(exif.get(0xa430)));
  add('People and text', 'Copyright', str(ifd0.get(0x8298)));
  add('People and text', 'Description', str(ifd0.get(0x010e)));
  add('People and text', 'Title', ucs2(ifd0.get(0x9c9b)));
  add('People and text', 'Comment', ucs2(ifd0.get(0x9c9c)) || userComment(exif.get(0x9286)));
  add('People and text', 'Keywords', ucs2(ifd0.get(0x9c9e)));
  add('People and text', 'Image ID', str(exif.get(0xa420)));

  const lat = dms(gps.get(2), gps.get(1), 'S');
  const lon = dms(gps.get(4), gps.get(3), 'W');
  if (lat !== undefined && lon !== undefined && (lat || lon)) {
    const altRaw = num(gps.get(6));
    const alt = altRaw === undefined ? undefined : num(gps.get(5)) === 1 ? -altRaw : altRaw;
    report.gps = { lat, lon, alt };
    add('Location', 'Latitude', lat.toFixed(6));
    add('Location', 'Longitude', lon.toFixed(6));
    if (alt !== undefined) add('Location', 'Altitude', `${Math.round(alt)} m`);
  }
  const dir = num(gps.get(0x11));
  if (dir !== undefined) add('Location', 'Direction', `${Math.round(dir)}°`);
  const date = str(gps.get(0x1d));
  const time = Array.isArray(gps.get(7)) ? (gps.get(7) as number[]).map((x) => String(Math.floor(x)).padStart(2, '0')).join(':') : '';
  if (date || time) add('Location', 'GPS time (UTC)', `${date} ${time}`.trim());
  if (gps.size && !report.groups.some((g) => g.name === 'Location')) add('Location', 'GPS block', `${gps.size} fields, no coordinates`);
}

type Part = { m: number; start: number; end: number };

function walkJpeg(b: Uint8Array): { parts: Part[]; trailing: number } | null {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  const parts: Part[] = [{ m: 0xd8, start: 0, end: 2 }];
  const n = b.length;
  let p = 2;
  while (p < n) {
    if (b[p] !== 0xff) return null;
    let q = p;
    while (q < n && b[q + 1] === 0xff) q++;
    p = q;
    const m = b[p + 1];
    if (m === 0xd9) {
      parts.push({ m, start: p, end: p + 2 });
      return { parts, trailing: p + 2 };
    }
    if ((m >= 0xd0 && m <= 0xd7) || m === 0x01) {
      parts.push({ m, start: p, end: p + 2 });
      p += 2;
      continue;
    }
    if (p + 4 > n) return null;
    const len = (b[p + 2] << 8) | b[p + 3];
    const end = p + 2 + len;
    if (len < 2 || end > n) return null;
    parts.push({ m, start: p, end });
    p = end;
    if (m === 0xda) {
      let s = p;
      while (s < n - 1) {
        if (b[s] === 0xff) {
          const x = b[s + 1];
          if (x === 0x00 || (x >= 0xd0 && x <= 0xd7)) {
            s += 2;
            continue;
          }
          if (x === 0xff) {
            s++;
            continue;
          }
          break;
        }
        s++;
      }
      if (s >= n - 1) s = n;
      parts.push({ m: -1, start: p, end: s });
      p = s;
    }
  }
  return { parts, trailing: n };
}

const startsWith = (b: Uint8Array, at: number, text: string) => ascii(b, at, text.length) === text;

function appName(b: Uint8Array, part: Part) {
  const at = part.start + 4;
  const m = part.m;
  if (m === 0xe1) {
    if (startsWith(b, at, 'Exif\0')) return 'EXIF';
    if (startsWith(b, at, 'http://ns.adobe.com/xap/1.0/')) return 'XMP';
    if (startsWith(b, at, 'http://ns.adobe.com/xmp/extension/')) return 'Extended XMP';
    return 'APP1 data';
  }
  if (m === 0xe2) {
    if (startsWith(b, at, 'ICC_PROFILE')) return 'ICC colour profile';
    if (startsWith(b, at, 'MPF')) return 'Multi-picture data';
    return 'APP2 data';
  }
  if (m === 0xed) return 'IPTC / Photoshop data';
  if (m === 0xee && startsWith(b, at, 'Adobe')) return 'Adobe colour info';
  if (m === 0xfe) return 'Comment';
  if (m === 0xe0) return startsWith(b, at, 'JFIF') ? 'JFIF header' : startsWith(b, at, 'JFXX') ? 'JFIF thumbnail' : 'APP0 data';
  return `APP${m - 0xe0} data`;
}

const isDropped = (b: Uint8Array, part: Part, o: StripOptions) => {
  const m = part.m;
  if (m === 0xfe) return true;
  if (m === 0xe0) return startsWith(b, part.start + 4, 'JFXX');
  if (m < 0xe1 || m > 0xef) return false;
  if (m === 0xee && startsWith(b, part.start + 4, 'Adobe')) return false;
  if (m === 0xe2 && o.keepIcc && startsWith(b, part.start + 4, 'ICC_PROFILE')) return false;
  return true;
};

function readJpeg(b: Uint8Array, report: MetaReport) {
  const walk = walkJpeg(b);
  if (!walk) return;
  for (const part of walk.parts) {
    if (part.m < 0xe0 && part.m !== 0xfe) continue;
    const name = appName(b, part);
    if (name === 'JFIF header' || name === 'Adobe colour info') continue;
    if (!report.blocks.includes(name)) report.blocks.push(name);
    if (name === 'EXIF') {
      const t = parseTiff(b.subarray(part.start + 10, part.end));
      if (t) {
        describeTiff(t, report);
        if (t.hasThumb && !report.blocks.includes('EXIF thumbnail')) report.blocks.push('EXIF thumbnail');
      }
    }
    if (name === 'Comment') {
      const text = latin1.decode(b.subarray(part.start + 4, part.end)).replace(/\0+$/, '').trim();
      if (text) addRow(report, 'People and text', 'JPEG comment', text.slice(0, 300));
    }
  }
  if (walk.trailing < b.length - 2) report.blocks.push(`Data after the image (${b.length - walk.trailing} bytes)`);
}

function addRow(report: MetaReport, group: string, label: string, value: string) {
  let g = report.groups.find((x) => x.name === group);
  if (!g) report.groups.push((g = { name: group, rows: [] }));
  g.rows.push({ label, value });
}

function orientationApp1(o: number) {
  const seg = new Uint8Array(36);
  const v = new DataView(seg.buffer);
  seg.set([0xff, 0xe1]);
  v.setUint16(2, 34);
  seg.set([0x45, 0x78, 0x69, 0x66, 0, 0], 4);
  seg.set([0x4d, 0x4d, 0, 42, 0, 0, 0, 8], 10);
  v.setUint16(18, 1);
  v.setUint16(20, 0x0112);
  v.setUint16(22, 3);
  v.setUint32(24, 1);
  v.setUint16(28, o);
  v.setUint32(32, 0);
  return seg;
}

function stripJpeg(b: Uint8Array, o: StripOptions): Uint8Array | null {
  const walk = walkJpeg(b);
  if (!walk) return null;
  const report: MetaReport = { kind: 'jpeg', blocks: [], groups: [] };
  if (o.keepOrientation) readJpeg(b, report);
  const keep: Uint8Array[] = [];
  let inserted = false;
  for (const part of walk.parts) {
    if (isDropped(b, part, o)) continue;
    keep.push(b.subarray(part.start, part.end));
    if (!inserted && part.m === 0xd8 && report.orientation && report.orientation > 1 && report.orientation <= 8) {
      const next = walk.parts[1];
      if (!(next && next.m === 0xe0 && startsWith(b, next.start + 4, 'JFIF'))) {
        keep.push(orientationApp1(report.orientation));
        inserted = true;
      }
    } else if (!inserted && part.m === 0xe0 && report.orientation && report.orientation > 1 && report.orientation <= 8) {
      keep.push(orientationApp1(report.orientation));
      inserted = true;
    }
  }
  return concat(keep);
}

function concat(chunks: Uint8Array[]) {
  const out = new Uint8Array(chunks.reduce((s, c) => s + c.length, 0));
  let p = 0;
  for (const c of chunks) {
    out.set(c, p);
    p += c.length;
  }
  return out;
}

type Chunk = { type: string; start: number; end: number; data: Uint8Array };

function pngChunks(b: Uint8Array): Chunk[] | null {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const out: Chunk[] = [];
  let p = 8;
  while (p + 12 <= b.length) {
    const len = v.getUint32(p);
    const end = p + 12 + len;
    if (end > b.length) return null;
    const type = ascii(b, p + 4, 4);
    out.push({ type, start: p, end, data: b.subarray(p + 8, p + 8 + len) });
    p = end;
    if (type === 'IEND') break;
  }
  return out;
}

const pngMeta = new Set(['tEXt', 'zTXt', 'iTXt', 'eXIf', 'tIME']);
const pngNames: Record<string, string> = { tEXt: 'Text', zTXt: 'Compressed text', iTXt: 'International text', eXIf: 'EXIF', tIME: 'Last-modified time', iCCP: 'ICC colour profile' };

function readPng(b: Uint8Array, report: MetaReport) {
  const chunks = pngChunks(b);
  if (!chunks) return;
  for (const c of chunks) {
    if (!pngMeta.has(c.type) && c.type !== 'iCCP') continue;
    const name = pngNames[c.type];
    if (!report.blocks.includes(name)) report.blocks.push(name);
    const nul = c.data.indexOf(0);
    const key = nul > 0 ? latin1.decode(c.data.subarray(0, nul)) : '';
    if (c.type === 'tEXt' && key) addRow(report, 'Text fields', key, latin1.decode(c.data.subarray(nul + 1)).slice(0, 300));
    if (c.type === 'zTXt' && key) addRow(report, 'Text fields', key, '(compressed text)');
    if (c.type === 'iTXt' && key) {
      const flag = c.data[nul + 1];
      let p = nul + 3;
      for (let k = 0; k < 2; k++) {
        const z = c.data.indexOf(0, p);
        p = z < 0 ? c.data.length : z + 1;
      }
      addRow(report, 'Text fields', key, flag ? '(compressed text)' : utf8.decode(c.data.subarray(p)).slice(0, 300));
    }
    if (c.type === 'tIME' && c.data.length >= 7) {
      const v = new DataView(c.data.buffer, c.data.byteOffset);
      const pad = (x: number) => String(x).padStart(2, '0');
      addRow(report, 'Dates', 'Modified', `${v.getUint16(0)}-${pad(c.data[2])}-${pad(c.data[3])} ${pad(c.data[4])}:${pad(c.data[5])}:${pad(c.data[6])}`);
    }
    if (c.type === 'eXIf') {
      const t = parseTiff(c.data);
      if (t) describeTiff(t, report);
    }
  }
}

function stripPng(b: Uint8Array, o: StripOptions): Uint8Array | null {
  const chunks = pngChunks(b);
  if (!chunks) return null;
  const keep: Uint8Array[] = [b.subarray(0, 8)];
  for (const c of chunks) {
    if (pngMeta.has(c.type)) continue;
    if (c.type === 'iCCP' && !o.keepIcc) continue;
    keep.push(b.subarray(c.start, c.end));
  }
  return concat(keep);
}

function webpChunks(b: Uint8Array): Chunk[] | null {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const out: Chunk[] = [];
  let p = 12;
  while (p + 8 <= b.length) {
    const size = v.getUint32(p + 4, true);
    const end = p + 8 + size + (size & 1);
    if (p + 8 + size > b.length) return null;
    out.push({ type: ascii(b, p, 4), start: p, end: Math.min(end, b.length), data: b.subarray(p + 8, p + 8 + size) });
    p = end;
  }
  return out;
}

function readWebp(b: Uint8Array, report: MetaReport) {
  const chunks = webpChunks(b);
  if (!chunks) return;
  for (const c of chunks) {
    if (c.type === 'EXIF') {
      if (!report.blocks.includes('EXIF')) report.blocks.push('EXIF');
      const data = startsWith(c.data, 0, 'Exif\0\0') ? c.data.subarray(6) : c.data;
      const t = parseTiff(data);
      if (t) describeTiff(t, report);
    }
    if (c.type === 'XMP ' && !report.blocks.includes('XMP')) report.blocks.push('XMP');
    if (c.type === 'ICCP' && !report.blocks.includes('ICC colour profile')) report.blocks.push('ICC colour profile');
  }
}

function stripWebp(b: Uint8Array, o: StripOptions): Uint8Array | null {
  const chunks = webpChunks(b);
  if (!chunks) return null;
  const drop = new Set(['EXIF', 'XMP ']);
  if (!o.keepIcc) drop.add('ICCP');
  const keep: Uint8Array[] = [b.slice(0, 12)];
  for (const c of chunks) {
    if (drop.has(c.type)) continue;
    if (c.type === 'VP8X') {
      const copy = b.slice(c.start, c.end);
      copy[8] &= ~(0x08 | 0x04 | (o.keepIcc ? 0 : 0x20));
      keep.push(copy);
    } else keep.push(b.subarray(c.start, c.end));
  }
  const out = concat(keep);
  new DataView(out.buffer).setUint32(4, out.length - 8, true);
  return out;
}

export function readMeta(b: Uint8Array): MetaReport {
  const report: MetaReport = { kind: detectKind(b), blocks: [], groups: [] };
  try {
    if (report.kind === 'jpeg') readJpeg(b, report);
    else if (report.kind === 'png') readPng(b, report);
    else if (report.kind === 'webp') readWebp(b, report);
  } catch {
    if (!report.blocks.length) report.blocks.push('Unreadable metadata');
  }
  const order = ['Location', 'Camera', 'Shot', 'Dates', 'People and text', 'Text fields'];
  report.groups.sort((a, c) => order.indexOf(a.name) - order.indexOf(c.name));
  return report;
}

export function stripMeta(b: Uint8Array, o: StripOptions): Uint8Array | null {
  try {
    const kind = detectKind(b);
    if (kind === 'jpeg') return stripJpeg(b, o);
    if (kind === 'png') return stripPng(b, o);
    if (kind === 'webp') return stripWebp(b, o);
  } catch {
    return null;
  }
  return null;
}

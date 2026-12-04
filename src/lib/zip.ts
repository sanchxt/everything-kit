export interface ZipEntry {
  name: string;
  dir: boolean;
  encrypted: boolean;
  method: number;
  compressedSize: number;
  size: number;
  modified: Date | null;
}

type Reader = (offset: number, length: number) => Promise<Uint8Array>;

export const bytesReader = (bytes: Uint8Array): Reader => async (o, l) => bytes.subarray(o, o + l);
export const blobReader = (blob: Blob): Reader => async (o, l) => new Uint8Array(await blob.slice(o, o + l).arrayBuffer());

const cp437 =
  'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■ ';

function decodeName(bytes: Uint8Array, utf8: boolean) {
  if (utf8 || bytes.every((b) => b < 0x80)) return new TextDecoder().decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return Array.from(bytes, (b) => (b < 0x80 ? String.fromCharCode(b) : cp437[b - 0x80])).join('');
  }
}

function dosDate(date: number, time: number) {
  if (!date) return null;
  const d = new Date(1980 + (date >> 9), ((date >> 5) & 15) - 1, date & 31, time >> 11, (time >> 5) & 63, (time & 31) * 2);
  return isNaN(d.getTime()) ? null : d;
}

export async function readZipDirectory(read: Reader, total: number): Promise<ZipEntry[]> {
  const tailLen = Math.min(total, 65557);
  const tail = await read(total - tailLen, tailLen);
  const tv = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
  let eocd = -1;
  for (let i = tail.length - 22; i >= 0; i--) {
    if (tv.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('not-zip');
  const count = tv.getUint16(eocd + 10, true);
  let cdSize = tv.getUint32(eocd + 12, true);
  let cdOffset = tv.getUint32(eocd + 16, true);
  if ((count === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) && eocd >= 20 && tv.getUint32(eocd - 20, true) === 0x07064b50) {
    const recOffset = Number(tv.getBigUint64(eocd - 12, true));
    const rec = await read(recOffset, 56);
    const rv = new DataView(rec.buffer, rec.byteOffset, rec.byteLength);
    if (rv.getUint32(0, true) === 0x06064b50) {
      cdSize = Number(rv.getBigUint64(40, true));
      cdOffset = Number(rv.getBigUint64(48, true));
    }
  }
  if (cdOffset + cdSize > total) throw new Error('not-zip');
  if (cdSize > 256 * 1024 * 1024) throw new Error('too-big');
  const cd = await read(cdOffset, cdSize);
  const v = new DataView(cd.buffer, cd.byteOffset, cd.byteLength);
  const out: ZipEntry[] = [];
  let p = 0;
  while (p + 46 <= cd.length && v.getUint32(p, true) === 0x02014b50) {
    const flags = v.getUint16(p + 8, true);
    const method = v.getUint16(p + 10, true);
    const time = v.getUint16(p + 12, true);
    const date = v.getUint16(p + 14, true);
    let compressedSize = v.getUint32(p + 20, true);
    let size = v.getUint32(p + 24, true);
    const nameLen = v.getUint16(p + 28, true);
    const extraLen = v.getUint16(p + 30, true);
    const commentLen = v.getUint16(p + 32, true);
    const name = decodeName(cd.subarray(p + 46, p + 46 + nameLen), (flags & 0x800) !== 0);
    let e = p + 46 + nameLen;
    const extraEnd = e + extraLen;
    while (e + 4 <= extraEnd) {
      const id = v.getUint16(e, true);
      const len = v.getUint16(e + 2, true);
      if (id === 0x0001) {
        let q = e + 4;
        if (size === 0xffffffff && q + 8 <= e + 4 + len) {
          size = Number(v.getBigUint64(q, true));
          q += 8;
        }
        if (compressedSize === 0xffffffff && q + 8 <= e + 4 + len) compressedSize = Number(v.getBigUint64(q, true));
      }
      e += 4 + len;
    }
    out.push({
      name,
      dir: name.endsWith('/'),
      encrypted: (flags & 1) !== 0,
      method,
      compressedSize,
      size,
      modified: dosDate(date, time),
    });
    p = extraEnd + commentLen;
  }
  return out;
}

export const storedExts = new Set([
  'zip', '7z', 'rar', 'gz', 'tgz', 'bz2', 'xz', 'zst', 'jpg', 'jpeg', 'png', 'gif', 'webp', 'avif', 'heic', 'mp3', 'm4a', 'aac', 'ogg', 'opus', 'flac',
  'mp4', 'm4v', 'mov', 'mkv', 'webm', 'avi', 'docx', 'xlsx', 'pptx', 'epub', 'jar', 'apk', 'woff', 'woff2', 'pdf',
]);

export function safeMtime(ms: number) {
  const min = new Date(1980, 0, 2).getTime();
  return new Date(Math.max(min, ms || Date.now()));
}

export interface Detected {
  label: string;
  mime: string;
  exts: string[];
  kind: 'binary' | 'text' | 'empty' | 'unknown';
  details: string[];
}

export const HEAD_BYTES = 40 * 1024;

const ascii = (b: Uint8Array, at: number, len: number) => String.fromCharCode(...b.subarray(at, at + len));
const has = (b: Uint8Array, at: number, sig: number[]) => sig.every((v, i) => b[at + i] === v);
const str = (b: Uint8Array, at: number, s: string) => b.length >= at + s.length && ascii(b, at, s.length) === s;
const u16le = (b: Uint8Array, at: number) => b[at] | (b[at + 1] << 8);
const u32le = (b: Uint8Array, at: number) => (b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24)) >>> 0;
const u32be = (b: Uint8Array, at: number) => ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0;

const make = (label: string, mime: string, exts: string[], details: string[] = []): Detected => ({ label, mime, exts, kind: 'binary', details });

function ftyp(b: Uint8Array): Detected | null {
  if (b[0] !== 0 || !str(b, 4, 'ftyp')) return null;
  const size = u32be(b, 0);
  const brands = [ascii(b, 8, 4)];
  for (let p = 16; p + 4 <= Math.min(size, b.length, 64); p += 4) brands.push(ascii(b, p, 4));
  const major = brands[0].trim();
  const detail = [`Brand: ${brands.map((s) => s.trim()).filter(Boolean).join(', ')}`];
  const any = (...list: string[]) => brands.some((x) => list.includes(x));
  if (major === 'avif' || major === 'avis') return make('AVIF image', 'image/avif', ['avif'], detail);
  if (any('heic', 'heix', 'heim', 'heis', 'hevc', 'hevx')) return make('HEIC image', 'image/heic', ['heic', 'heif'], detail);
  if (any('mif1', 'msf1')) return make(any('avif') ? 'AVIF image' : 'HEIF image', any('avif') ? 'image/avif' : 'image/heif', any('avif') ? ['avif'] : ['heif', 'heic'], detail);
  if (major === 'qt') return make('QuickTime movie', 'video/quicktime', ['mov', 'qt'], detail);
  if (major === 'M4A' || major === 'M4B') return make('MPEG-4 audio', 'audio/mp4', ['m4a', 'm4b', 'mp4'], detail);
  if (major === 'M4V' || major === 'M4VH') return make('MPEG-4 video', 'video/x-m4v', ['m4v', 'mp4'], detail);
  if (major.startsWith('3g2')) return make('3GPP2 video', 'video/3gpp2', ['3g2'], detail);
  if (major.startsWith('3gp')) return make('3GPP video', 'video/3gpp', ['3gp'], detail);
  if (major === 'crx') return make('Canon raw image', 'image/x-canon-cr3', ['cr3'], detail);
  if (major === 'jp2' || major === 'jpx') return make('JPEG 2000 image', 'image/jp2', ['jp2', 'jpx'], detail);
  if (major === 'jxl') return make('JPEG XL image', 'image/jxl', ['jxl'], detail);
  return make('MP4 video', 'video/mp4', ['mp4', 'm4v', 'm4a', 'mov'], detail);
}

function riff(b: Uint8Array): Detected | null {
  if (!str(b, 0, 'RIFF')) return null;
  const form = ascii(b, 8, 4);
  if (form === 'WEBP') return make('WebP image', 'image/webp', ['webp'], [`Variant: ${ascii(b, 12, 4).trim()}`]);
  if (form === 'WAVE') return make('WAV audio', 'audio/wav', ['wav']);
  if (form === 'AVI ') return make('AVI video', 'video/x-msvideo', ['avi']);
  if (form === 'ACON') return make('Animated cursor', 'application/x-navi-animation', ['ani']);
  return make(`RIFF container (${form.trim()})`, 'application/octet-stream', []);
}

function exe(b: Uint8Array): Detected {
  const pe = u32le(b, 0x3c);
  if (pe > 0 && pe + 24 < b.length && str(b, pe, 'PE\0\0')) {
    const machine = u16le(b, pe + 4);
    const chars = u16le(b, pe + 22);
    const magic = u16le(b, pe + 24);
    const arch: Record<number, string> = { 0x14c: 'x86', 0x8664: 'x64', 0xaa64: 'ARM64', 0x1c4: 'ARM' };
    const details = [`Architecture: ${arch[machine] ?? `0x${machine.toString(16)}`}`, magic === 0x20b ? '64-bit' : '32-bit'];
    if (chars & 0x2000) return make('Windows DLL', 'application/vnd.microsoft.portable-executable', ['dll', 'sys', 'ocx', 'cpl'], details);
    return make('Windows executable', 'application/vnd.microsoft.portable-executable', ['exe', 'scr', 'com', 'msi', 'efi'], details);
  }
  return make('DOS executable', 'application/x-msdownload', ['exe', 'com']);
}

function elf(b: Uint8Array): Detected {
  const bits = b[4] === 2 ? '64-bit' : '32-bit';
  const endian = b[5] === 2 ? 'big-endian' : 'little-endian';
  const type = u16le(b, 16);
  const types: Record<number, string> = { 1: 'Relocatable object', 2: 'Executable', 3: 'Shared object or PIE executable', 4: 'Core dump' };
  return make('ELF binary (Linux, Unix)', 'application/x-elf', ['', 'so', 'o', 'elf', 'bin', 'out'], [bits, endian, types[type] ?? 'Other']);
}

function ogg(b: Uint8Array): Detected {
  const head = ascii(b, 0, Math.min(b.length, 128));
  if (head.includes('OpusHead')) return make('Opus audio (Ogg)', 'audio/ogg', ['opus', 'ogg', 'oga']);
  if (head.includes('vorbis')) return make('Vorbis audio (Ogg)', 'audio/ogg', ['ogg', 'oga']);
  if (head.includes('theora')) return make('Theora video (Ogg)', 'video/ogg', ['ogv', 'ogg']);
  if (head.includes('FLAC')) return make('FLAC audio (Ogg)', 'audio/ogg', ['oga', 'ogg']);
  return make('Ogg container', 'application/ogg', ['ogg', 'ogx']);
}

function zipFirstEntry(b: Uint8Array): Detected | null {
  if (!str(b, 30, 'mimetype')) return null;
  const nameLen = u16le(b, 26);
  const size = u32le(b, 18);
  if (nameLen !== 8 || size > 200) return null;
  const mime = ascii(b, 38, size);
  const map: Record<string, [string, string[]]> = {
    'application/epub+zip': ['EPUB e-book', ['epub']],
    'application/vnd.oasis.opendocument.text': ['OpenDocument text', ['odt']],
    'application/vnd.oasis.opendocument.spreadsheet': ['OpenDocument spreadsheet', ['ods']],
    'application/vnd.oasis.opendocument.presentation': ['OpenDocument presentation', ['odp']],
    'application/vnd.oasis.opendocument.graphics': ['OpenDocument drawing', ['odg']],
    'application/vnd.adobe.xd': ['Adobe XD document', ['xd']],
  };
  const hit = map[mime];
  return hit ? make(hit[0], mime, hit[1]) : null;
}

export function refineZip(b: Uint8Array, names: string[] | null): Detected {
  const first = zipFirstEntry(b);
  if (first) return first;
  const count = names ? [`${names.filter((n) => !n.endsWith('/')).length} files inside`] : [];
  if (names) {
    const set = new Set(names);
    const some = (prefix: string) => names.some((n) => n.startsWith(prefix));
    if (set.has('[Content_Types].xml')) {
      if (some('word/')) return make('Word document', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', ['docx', 'docm', 'dotx'], count);
      if (some('xl/')) return make('Excel workbook', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ['xlsx', 'xlsm', 'xltx'], count);
      if (some('ppt/')) return make('PowerPoint presentation', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', ['pptx', 'pptm', 'potx'], count);
      if (some('visio/')) return make('Visio drawing', 'application/vnd.ms-visio.drawing', ['vsdx'], count);
      return make('Office Open XML package', 'application/zip', ['zip', 'nupkg', 'appx', 'msix', 'vsix'], count);
    }
    if (set.has('AndroidManifest.xml') && some('classes')) return make('Android app (APK)', 'application/vnd.android.package-archive', ['apk', 'aab'], count);
    if (set.has('META-INF/MANIFEST.MF')) return make('Java archive (JAR)', 'application/java-archive', ['jar', 'war', 'ear', 'aar'], count);
    if (set.has('mimetype') && set.has('META-INF/container.xml')) return make('EPUB e-book', 'application/epub+zip', ['epub'], count);
    if (set.has('manifest.json') && some('_locales/') || (set.has('manifest.json') && names.some((n) => n.endsWith('.js')))) return make('ZIP archive (looks like a browser extension)', 'application/zip', ['zip', 'xpi', 'crx'], count);
    if (set.has('doc.kml')) return make('Google Earth KMZ', 'application/vnd.google-earth.kmz', ['kmz'], count);
    if (set.has('Payload/') || some('Payload/') && names.some((n) => n.endsWith('.app/'))) return make('iOS app (IPA)', 'application/octet-stream', ['ipa'], count);
  }
  return make('ZIP archive', 'application/zip', ['zip'], count);
}

function textual(b: Uint8Array): Detected | null {
  let offset = 0;
  let enc = 'UTF-8';
  let label = '';
  if (has(b, 0, [0xef, 0xbb, 0xbf])) {
    offset = 3;
    label = 'UTF-8 with BOM';
  } else if (has(b, 0, [0xff, 0xfe, 0, 0])) {
    return { label: 'Text (UTF-32 LE)', mime: 'text/plain', exts: [], kind: 'text', details: ['Byte order mark: UTF-32 little-endian'] };
  } else if (has(b, 0, [0, 0, 0xfe, 0xff])) {
    return { label: 'Text (UTF-32 BE)', mime: 'text/plain', exts: [], kind: 'text', details: ['Byte order mark: UTF-32 big-endian'] };
  } else if (has(b, 0, [0xff, 0xfe])) {
    offset = 2;
    enc = 'utf-16le';
    label = 'UTF-16 LE';
  } else if (has(b, 0, [0xfe, 0xff])) {
    offset = 2;
    enc = 'utf-16be';
    label = 'UTF-16 BE';
  }
  const slice = b.subarray(offset, Math.min(b.length, 8192));
  let text: string;
  try {
    const cut = enc === 'UTF-8' && b.length > 8192 ? slice.subarray(0, Math.max(0, slice.length - 3)) : slice;
    text = new TextDecoder(enc, { fatal: enc === 'UTF-8' }).decode(cut);
  } catch {
    let bad = 0;
    for (const c of slice) if (c < 9 || (c > 13 && c < 32)) bad++;
    if (bad > 0) return null;
    text = new TextDecoder('windows-1252').decode(slice);
    label = 'Windows-1252 or Latin-1';
  }
  let control = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c === 0 || (c < 9) || (c > 13 && c < 32 && c !== 27)) control++;
  }
  if (control > Math.max(1, text.length * 0.01)) return null;
  const details = label ? [`Encoding: ${label}`] : ['Encoding: UTF-8 (or plain ASCII)'];
  const t = text.trimStart();
  const lower = t.slice(0, 512).toLowerCase();
  const out = (l: string, mime: string, exts: string[]): Detected => ({ label: l, mime, exts, kind: 'text', details });
  if (t.startsWith('%!PS')) return out('PostScript', 'application/postscript', ['ps', 'eps']);
  if (t.startsWith('{\\rtf')) return out('Rich Text Format', 'application/rtf', ['rtf']);
  if (t.startsWith('-----BEGIN ')) {
    const what = t.slice(11, t.indexOf('-----', 11)).trim();
    return out(`PEM ${what.toLowerCase() || 'block'}`, 'application/x-pem-file', ['pem', 'crt', 'cer', 'key', 'csr', 'pub']);
  }
  if (t.startsWith('ssh-') || t.startsWith('ecdsa-sha2-')) return out('SSH public key', 'text/plain', ['pub']);
  if (t.startsWith('#!')) {
    const line = t.slice(0, t.indexOf('\n') >>> 0).trim();
    const exts = /python/.test(line) ? ['py'] : /node|deno|bun/.test(line) ? ['js', 'mjs', 'ts'] : /perl/.test(line) ? ['pl'] : /ruby/.test(line) ? ['rb'] : ['sh', 'bash', 'zsh', ''];
    return { ...out('Script', 'text/x-script', exts), details: [...details, `Interpreter: ${line.slice(2, 80)}`] };
  }
  if (lower.startsWith('<?xml') || lower.startsWith('<svg')) {
    if (lower.includes('<svg') || t.slice(0, 4096).includes('<svg')) return out('SVG image', 'image/svg+xml', ['svg']);
    if (lower.includes('<rss')) return out('RSS feed', 'application/rss+xml', ['rss', 'xml']);
    if (lower.includes('<feed')) return out('Atom feed', 'application/atom+xml', ['atom', 'xml']);
    if (lower.includes('<gpx')) return out('GPX track', 'application/gpx+xml', ['gpx']);
    if (lower.includes('<kml')) return out('KML', 'application/vnd.google-earth.kml+xml', ['kml']);
    if (lower.includes('<plist')) return out('Property list (XML)', 'application/x-plist', ['plist']);
    if (lower.includes('<html')) return out('XHTML document', 'application/xhtml+xml', ['xhtml', 'html', 'htm']);
    return out('XML document', 'application/xml', ['xml', 'xsd', 'xsl', 'xslt', 'config', 'csproj', 'resx', 'svg', 'plist', 'xaml']);
  }
  if (lower.startsWith('<!doctype html') || /^<(html|head|body)[\s>]/.test(lower)) return out('HTML document', 'text/html', ['html', 'htm', 'xhtml']);
  if (/^[[{]/.test(t)) {
    try {
      JSON.parse(text);
      return out('JSON', 'application/json', ['json', 'geojson', 'webmanifest', 'map', 'har', 'ipynb']);
    } catch {
      if (b.length > 8192 && /^[[{]\s*["{[\]0-9tfn-]/.test(t)) return out('JSON (probably)', 'application/json', ['json', 'geojson', 'webmanifest', 'map', 'ipynb']);
    }
    if (t.startsWith('{') && /^\{\s*"[^"]*"\s*:/.test(t)) return out('JSON lines', 'application/x-ndjson', ['jsonl', 'ndjson', 'json']);
  }
  if (t.startsWith('BEGIN:VCARD')) return out('vCard contact', 'text/vcard', ['vcf', 'vcard']);
  if (t.startsWith('BEGIN:VCALENDAR')) return out('iCalendar', 'text/calendar', ['ics', 'ical']);
  if (t.startsWith('WEBVTT')) return out('WebVTT subtitles', 'text/vtt', ['vtt']);
  return out('Plain text', 'text/plain', []);
}

export function detect(b: Uint8Array): Detected {
  if (!b.length) return { label: 'Empty file', mime: '', exts: [], kind: 'empty', details: [] };
  if (str(b, 0, '%PDF-')) return make('PDF document', 'application/pdf', ['pdf', 'ai'], [`Version ${ascii(b, 5, 3)}`]);
  if (has(b, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    const details = str(b, 12, 'IHDR') ? [`${u32be(b, 16)} × ${u32be(b, 20)} px`] : [];
    const apng = ascii(b, 0, Math.min(b.length, 4096)).includes('acTL');
    return make(apng ? 'Animated PNG' : 'PNG image', apng ? 'image/apng' : 'image/png', ['png', 'apng'], details);
  }
  if (has(b, 0, [0xff, 0xd8, 0xff])) return make('JPEG image', 'image/jpeg', ['jpg', 'jpeg', 'jpe', 'jfif'], str(b, 6, 'Exif') ? ['Has EXIF data'] : []);
  if (str(b, 0, 'GIF87a') || str(b, 0, 'GIF89a')) return make('GIF image', 'image/gif', ['gif'], [ascii(b, 0, 6), `${u16le(b, 6)} × ${u16le(b, 8)} px`]);
  const r = riff(b);
  if (r) return r;
  const f = ftyp(b);
  if (f) return f;
  if (str(b, 0, 'BM') && b.length > 26 && u32le(b, 14) >= 12 && u32le(b, 14) <= 124) return make('BMP image', 'image/bmp', ['bmp', 'dib'], [`${u32le(b, 18)} × ${Math.abs(u32le(b, 22) | 0)} px`]);
  if (has(b, 0, [0, 0, 1, 0]) && b[4] > 0 && b[5] === 0) return make('Windows icon', 'image/x-icon', ['ico'], [`${b[4]} image${b[4] === 1 ? '' : 's'}`]);
  if (has(b, 0, [0, 0, 2, 0]) && b[4] > 0 && b[5] === 0) return make('Windows cursor', 'image/x-icon', ['cur']);
  if (str(b, 0, 'II*\0') || str(b, 0, 'MM\0*')) return make('TIFF image', 'image/tiff', ['tif', 'tiff', 'dng', 'nef', 'cr2', 'arw', 'orf', 'rw2'], ['Raw camera files also use this layout']);
  if (str(b, 0, 'II+\0') || str(b, 0, 'MM\0+')) return make('BigTIFF image', 'image/tiff', ['tif', 'tiff']);
  if (has(b, 0, [0xff, 0x0a]) || has(b, 0, [0, 0, 0, 0x0c, 0x4a, 0x58, 0x4c, 0x20])) return make('JPEG XL image', 'image/jxl', ['jxl']);
  if (has(b, 0, [0, 0, 0, 0x0c, 0x6a, 0x50, 0x20, 0x20])) return make('JPEG 2000 image', 'image/jp2', ['jp2', 'jpx', 'j2k']);
  if (str(b, 0, '8BPS')) return make('Photoshop document', 'image/vnd.adobe.photoshop', ['psd', 'psb']);
  if (str(b, 0, 'gimp xcf')) return make('GIMP image', 'image/x-xcf', ['xcf']);
  if (str(b, 0, 'qoif')) return make('QOI image', 'image/qoi', ['qoi']);
  if (str(b, 0, 'PK\x03\x04') || str(b, 0, 'PK\x05\x06') || str(b, 0, 'PK\x07\x08')) return refineZip(b, null);
  if (has(b, 0, [0x1f, 0x8b])) return make('GZIP archive', 'application/gzip', ['gz', 'tgz', 'gzip', 'svgz'], b[3] & 8 ? [`Original name stored`] : []);
  if (str(b, 0, 'BZh') && b[3] >= 0x31 && b[3] <= 0x39) return make('BZIP2 archive', 'application/x-bzip2', ['bz2', 'tbz2', 'tbz']);
  if (has(b, 0, [0xfd, 0x37, 0x7a, 0x58, 0x5a, 0])) return make('XZ archive', 'application/x-xz', ['xz', 'txz']);
  if (has(b, 0, [0x28, 0xb5, 0x2f, 0xfd])) return make('Zstandard archive', 'application/zstd', ['zst', 'tzst']);
  if (has(b, 0, [0x04, 0x22, 0x4d, 0x18])) return make('LZ4 archive', 'application/x-lz4', ['lz4']);
  if (has(b, 0, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])) return make('7-Zip archive', 'application/x-7z-compressed', ['7z']);
  if (str(b, 0, 'Rar!\x1a\x07\x01\0')) return make('RAR archive (v5)', 'application/vnd.rar', ['rar']);
  if (str(b, 0, 'Rar!\x1a\x07\0')) return make('RAR archive (v4)', 'application/vnd.rar', ['rar']);
  if (str(b, 257, 'ustar')) return make('TAR archive', 'application/x-tar', ['tar']);
  if (str(b, 0, 'MSCF')) return make('Windows cabinet', 'application/vnd.ms-cab-compressed', ['cab']);
  if (str(b, 0, '!<arch>\n')) return str(b, 8, 'debian-binary') ? make('Debian package', 'application/vnd.debian.binary-package', ['deb']) : make('Unix ar archive', 'application/x-archive', ['a', 'lib', 'ar']);
  if (has(b, 0, [0xed, 0xab, 0xee, 0xdb])) return make('RPM package', 'application/x-rpm', ['rpm']);
  if (str(b, 0x8001, 'CD001')) return make('ISO disc image', 'application/x-iso9660-image', ['iso']);
  if (str(b, 0, 'Cr24')) return make('Chrome extension', 'application/x-chrome-extension', ['crx']);
  if (has(b, 0, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) return make('Legacy Office document (OLE)', 'application/x-ole-storage', ['doc', 'xls', 'ppt', 'msg', 'msi', 'vsd', 'pub'], ['Older Word, Excel, PowerPoint, Outlook or installer file']);
  if (str(b, 0, 'ID3')) return make('MP3 audio', 'audio/mpeg', ['mp3'], [`ID3v2.${b[3]} tag`]);
  if (b[0] === 0xff && (b[1] & 0xf6) === 0xf0) return make('AAC audio (ADTS)', 'audio/aac', ['aac']);
  if (b[0] === 0xff && (b[1] & 0xe0) === 0xe0 && ((b[1] >> 1) & 3) === 1 && ((b[1] >> 3) & 3) !== 1) return make('MP3 audio', 'audio/mpeg', ['mp3']);
  if (str(b, 0, 'fLaC')) return make('FLAC audio', 'audio/flac', ['flac']);
  if (str(b, 0, 'OggS')) return ogg(b);
  if (str(b, 0, 'FORM') && (str(b, 8, 'AIFF') || str(b, 8, 'AIFC'))) return make('AIFF audio', 'audio/aiff', ['aif', 'aiff', 'aifc']);
  if (str(b, 0, 'MThd')) return make('MIDI', 'audio/midi', ['mid', 'midi']);
  if (str(b, 0, '#!AMR')) return make('AMR audio', 'audio/amr', ['amr']);
  if (has(b, 0, [0x1a, 0x45, 0xdf, 0xa3])) {
    const webm = ascii(b, 0, Math.min(b.length, 64)).includes('webm');
    return webm ? make('WebM video', 'video/webm', ['webm', 'weba']) : make('Matroska video', 'video/x-matroska', ['mkv', 'mka', 'mks', 'mk3d']);
  }
  if (b[0] === 0 && (str(b, 4, 'moov') || str(b, 4, 'mdat') || str(b, 4, 'wide') || str(b, 4, 'free'))) return make('QuickTime or MP4 video', 'video/quicktime', ['mov', 'mp4', 'qt']);
  if (str(b, 0, 'FLV\x01')) return make('Flash video', 'video/x-flv', ['flv']);
  if (has(b, 0, [0, 0, 1, 0xba])) return make('MPEG video', 'video/mpeg', ['mpg', 'mpeg', 'vob']);
  if (b[0] === 0x47 && b.length > 376 && b[188] === 0x47 && b[376] === 0x47) return make('MPEG transport stream', 'video/mp2t', ['ts', 'm2ts', 'mts']);
  if (has(b, 0, [0x30, 0x26, 0xb2, 0x75, 0x8e, 0x66, 0xcf, 0x11])) return make('Windows Media (ASF)', 'video/x-ms-asf', ['wmv', 'wma', 'asf']);
  if (str(b, 0, 'SQLite format 3\0')) return make('SQLite database', 'application/vnd.sqlite3', ['sqlite', 'sqlite3', 'db', 'db3']);
  if (has(b, 0, [0, 0x61, 0x73, 0x6d])) return make('WebAssembly module', 'application/wasm', ['wasm'], [`Version ${u32le(b, 4)}`]);
  if (has(b, 0, [0x7f, 0x45, 0x4c, 0x46])) return elf(b);
  if (str(b, 0, 'MZ')) return exe(b);
  if (has(b, 0, [0xfe, 0xed, 0xfa, 0xce]) || has(b, 0, [0xce, 0xfa, 0xed, 0xfe])) return make('Mach-O binary (macOS, iOS)', 'application/x-mach-binary', ['', 'dylib', 'bundle', 'o'], ['32-bit']);
  if (has(b, 0, [0xfe, 0xed, 0xfa, 0xcf]) || has(b, 0, [0xcf, 0xfa, 0xed, 0xfe])) return make('Mach-O binary (macOS, iOS)', 'application/x-mach-binary', ['', 'dylib', 'bundle', 'o'], ['64-bit']);
  if (has(b, 0, [0xca, 0xfe, 0xba, 0xbe])) {
    const n = u32be(b, 4);
    if (n > 0 && n < 30) return make('Mach-O universal binary', 'application/x-mach-binary', ['', 'dylib', 'bundle'], [`${n} architectures`]);
    return make('Java class file', 'application/java-vm', ['class'], [`Class version ${(b[6] << 8) | b[7]}`]);
  }
  if (str(b, 0, 'dex\n')) return make('Android DEX bytecode', 'application/x-dex', ['dex']);
  if (str(b, 0, 'wOFF')) return make('WOFF font', 'font/woff', ['woff']);
  if (str(b, 0, 'wOF2')) return make('WOFF2 font', 'font/woff2', ['woff2']);
  if (has(b, 0, [0, 1, 0, 0]) && b.length > 12 && ((b[4] << 8) | b[5]) < 64) return make('TrueType font', 'font/ttf', ['ttf', 'tte', 'dfont']);
  if (str(b, 0, 'true') && b[4] === 0) return make('TrueType font', 'font/ttf', ['ttf']);
  if (str(b, 0, 'OTTO')) return make('OpenType font', 'font/otf', ['otf']);
  if (str(b, 0, 'ttcf')) return make('TrueType collection', 'font/collection', ['ttc', 'otc']);
  if (str(b, 0, 'bplist0')) return make('Binary property list', 'application/x-bplist', ['plist']);
  if (str(b, 0, 'SIMPLE  =')) return make('FITS image', 'image/fits', ['fits', 'fit', 'fts']);
  if (str(b, 0, 'ITSF')) return make('Compiled HTML help', 'application/vnd.ms-htmlhelp', ['chm']);
  if (str(b, 0, 'AT&TFORM')) return make('DjVu document', 'image/vnd.djvu', ['djvu', 'djv']);
  if (str(b, 0, 'LZIP')) return make('LZIP archive', 'application/x-lzip', ['lz']);
  if (str(b, 0, 'xar!')) return make('XAR archive (macOS package)', 'application/x-xar', ['xar', 'pkg']);
  if (str(b, 0, 'koly') || str(b, 0, 'EncrcdsaPart')) return make('macOS disk image', 'application/x-apple-diskimage', ['dmg']);
  if (str(b, 0, 'glTF')) return make('glTF binary model', 'model/gltf-binary', ['glb']);
  if (str(b, 0, 'ply\n')) return make('PLY 3D model', 'model/ply', ['ply']);
  if (str(b, 0, 'Kaydara FBX Binary')) return make('FBX 3D model', 'application/octet-stream', ['fbx']);
  if (str(b, 0, 'BLENDER')) return make('Blender file', 'application/x-blender', ['blend']);
  const text = textual(b);
  if (text) return text;
  return { label: 'Unknown binary data', mime: 'application/octet-stream', exts: [], kind: 'unknown', details: [] };
}

export function knownBinaryExt(ext: string) {
  return [
    'pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'heic', 'bmp', 'ico', 'tif', 'tiff', 'zip', 'docx', 'xlsx', 'pptx', 'epub', 'jar', 'apk', 'gz', '7z', 'rar', 'tar',
    'mp3', 'mp4', 'mov', 'mkv', 'webm', 'wav', 'ogg', 'flac', 'sqlite', 'db', 'wasm', 'exe', 'dll', 'woff', 'woff2', 'ttf', 'otf', 'doc', 'xls', 'ppt', 'iso', 'dmg', 'psd',
  ].includes(ext);
}

export function entropy(bytes: Uint8Array) {
  if (!bytes.length) return 0;
  const counts = new Uint32Array(256);
  for (let i = 0; i < bytes.length; i++) counts[bytes[i]]++;
  let h = 0;
  for (const c of counts) {
    if (!c) continue;
    const p = c / bytes.length;
    h -= p * Math.log2(p);
  }
  return h;
}

export function hexDump(bytes: Uint8Array, start = 0) {
  const lines: string[] = [];
  for (let off = 0; off < bytes.length; off += 16) {
    const row = bytes.subarray(off, off + 16);
    const hex: string[] = [];
    for (let i = 0; i < 16; i++) {
      hex.push(i < row.length ? row[i].toString(16).padStart(2, '0') : '  ');
      if (i === 7) hex.push('');
    }
    const text = Array.from(row, (c) => (c >= 0x20 && c < 0x7f ? String.fromCharCode(c) : '.')).join('');
    lines.push(`${(start + off).toString(16).padStart(8, '0')}  ${hex.join(' ')}  ${text}`);
  }
  return lines.join('\n');
}

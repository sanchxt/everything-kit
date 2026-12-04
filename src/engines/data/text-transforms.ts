import type { AudienceId, CategoryId } from '../../registry/types';

export interface TextTransform {
  id: string;
  name: string;
  description: string;
  category: CategoryId;
  audiences: AudienceId[];
  keywords?: string[];
  placeholder?: string;
  run: (input: string) => string;
}

const lines = (s: string) => s.split(/\r?\n/);

function mapAlphabet(upper: number, lower: number, digit?: number) {
  return (s: string) =>
    Array.from(s)
      .map((ch) => {
        const c = ch.codePointAt(0)!;
        if (c >= 65 && c <= 90) return String.fromCodePoint(upper + c - 65);
        if (c >= 97 && c <= 122) return String.fromCodePoint(lower + c - 97);
        if (digit && c >= 48 && c <= 57) return String.fromCodePoint(digit + c - 48);
        return ch;
      })
      .join('');
}

const combine = (mark: string) => (s: string) =>
  Array.from(s)
    .map((ch) => (ch === '\n' || ch === '\r' ? ch : ch + mark))
    .join('');

const SMALL_CAPS = 'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀsᴛᴜᴠᴡxʏᴢ';

function bubble(s: string) {
  return Array.from(s)
    .map((ch) => {
      const c = ch.codePointAt(0)!;
      if (c >= 65 && c <= 90) return String.fromCodePoint(0x24b6 + c - 65);
      if (c >= 97 && c <= 122) return String.fromCodePoint(0x24d0 + c - 97);
      if (c === 48) return '⓪';
      if (c >= 49 && c <= 57) return String.fromCodePoint(0x2460 + c - 49);
      return ch;
    })
    .join('');
}

const titleCase = (s: string) => s.toLowerCase().replace(/(^|[\s\-("'])([a-zà-ÿ])/g, (_, a, b) => a + b.toUpperCase());
const sentenceCase = (s: string) => s.toLowerCase().replace(/(^\s*|[.!?]\s+)([a-zà-ÿ])/g, (_, a, b) => a + b.toUpperCase());
const words = (s: string) => s.match(/[A-Za-z0-9]+/g) ?? [];

const utf8ToBase64 = (s: string) => {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin);
};
const base64ToUtf8 = (s: string) => {
  let bin: string;
  try {
    bin = atob(s.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/'));
  } catch {
    throw new Error('That is not valid Base64.');
  }
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
};

const MORSE: Record<string, string> = {
  a: '.-', b: '-...', c: '-.-.', d: '-..', e: '.', f: '..-.', g: '--.', h: '....', i: '..', j: '.---', k: '-.-', l: '.-..', m: '--',
  n: '-.', o: '---', p: '.--.', q: '--.-', r: '.-.', s: '...', t: '-', u: '..-', v: '...-', w: '.--', x: '-..-', y: '-.--', z: '--..',
  '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-', '5': '.....', '6': '-....', '7': '--...', '8': '---..', '9': '----.',
  '.': '.-.-.-', ',': '--..--', '?': '..--..', '!': '-.-.--', '/': '-..-.', '@': '.--.-.', '-': '-....-',
};
const MORSE_REVERSE = Object.fromEntries(Object.entries(MORSE).map(([k, v]) => [v, k]));

const t = (
  id: string,
  name: string,
  description: string,
  category: CategoryId,
  audiences: AudienceId[],
  run: (s: string) => string,
  extra: Partial<TextTransform> = {},
): TextTransform => ({ id, name, description, category, audiences, run, ...extra });

export const textTransforms: TextTransform[] = [
  t('uppercase', 'Uppercase Converter', 'Turn text into ALL CAPS.', 'text', ['students'], (s) => s.toUpperCase(), { keywords: ['caps', 'capital letters'] }),
  t('lowercase', 'Lowercase Converter', 'Turn text into all lower case.', 'text', ['students'], (s) => s.toLowerCase()),
  t('title-case', 'Title Case Converter', 'Capitalise The First Letter Of Every Word.', 'text', ['students', 'creators'], titleCase, { keywords: ['capitalize', 'headline'] }),
  t('sentence-case', 'Sentence Case Converter', 'Capitalise the first letter of each sentence.', 'text', ['students'], sentenceCase),
  t('camel-case', 'camelCase Converter', 'Turn words into camelCase.', 'developer', ['developers'], (s) =>
    lines(s).map((l) => words(l).map((w, i) => (i ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w.toLowerCase())).join('')).join('\n')),
  t('snake-case', 'snake_case Converter', 'Turn words into snake_case.', 'developer', ['developers'], (s) =>
    lines(s).map((l) => words(l.replace(/([a-z0-9])([A-Z])/g, '$1 $2')).join('_').toLowerCase()).join('\n')),
  t('kebab-case', 'kebab-case Converter', 'Turn words into kebab-case.', 'developer', ['developers'], (s) =>
    lines(s).map((l) => words(l.replace(/([a-z0-9])([A-Z])/g, '$1 $2')).join('-').toLowerCase()).join('\n')),
  t('slugify', 'Slug Generator', 'Turn a title into a clean URL slug.', 'developer', ['developers', 'creators'], (s) =>
    lines(s).map((l) => l.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')).join('\n'),
    { keywords: ['url slug', 'permalink'] }),

  t('remove-duplicate-lines', 'Remove Duplicate Lines', 'Keep the first of every repeated line.', 'text', ['students', 'developers'], (s) => [...new Set(lines(s))].join('\n'), { keywords: ['dedupe', 'unique lines'] }),
  t('sort-lines', 'Sort Lines A to Z', 'Sort lines alphabetically, with numbers in natural order.', 'text', ['students', 'developers'], (s) =>
    lines(s).sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })).join('\n'), { keywords: ['alphabetical order', 'alphabetize'] }),
  t('sort-lines-reverse', 'Sort Lines Z to A', 'Sort lines in reverse alphabetical order.', 'text', [], (s) =>
    lines(s).sort((a, b) => b.localeCompare(a, undefined, { numeric: true, sensitivity: 'base' })).join('\n')),
  t('sort-lines-by-length', 'Sort Lines by Length', 'Shortest line first.', 'text', [], (s) => lines(s).sort((a, b) => a.length - b.length).join('\n')),
  t('reverse-lines', 'Reverse Line Order', 'Flip the order of lines, last to first.', 'text', [], (s) => lines(s).reverse().join('\n')),
  t('shuffle-lines', 'Shuffle Lines', 'Put lines in a random order.', 'text', ['students'], (s) => {
    const a = lines(s);
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a.join('\n');
  }, { keywords: ['randomize list', 'random order'] }),
  t('remove-blank-lines', 'Remove Blank Lines', 'Delete empty lines.', 'text', ['students', 'developers'], (s) => lines(s).filter((l) => l.trim() !== '').join('\n')),
  t('remove-line-breaks', 'Remove Line Breaks', 'Join everything into one paragraph.', 'text', ['students'], (s) => lines(s).map((l) => l.trim()).filter(Boolean).join(' '), { keywords: ['pdf copy paste', 'unwrap text'] }),
  t('trim-whitespace', 'Trim Whitespace', 'Strip spaces at line ends and collapse repeated spaces.', 'text', ['developers'], (s) => lines(s).map((l) => l.trim().replace(/[ \t]{2,}/g, ' ')).join('\n'), { keywords: ['extra spaces'] }),
  t('number-lines', 'Add Line Numbers', 'Put a number in front of every line.', 'text', [], (s) => lines(s).map((l, i) => `${i + 1}. ${l}`).join('\n')),

  t('extract-urls', 'Extract URLs', 'Pull every link out of a block of text.', 'text', ['developers'], (s) => (s.match(/https?:\/\/[^\s<>"')\]]+/g) ?? []).map((u) => u.replace(/[.,;:!?]+$/, '')).join('\n'), { keywords: ['find links'] }),
  t('extract-emails', 'Extract Email Addresses', 'Pull every email address out of a block of text.', 'text', ['business'], (s) => [...new Set(s.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) ?? [])].join('\n')),
  t('extract-numbers', 'Extract Numbers', 'Pull every number out of a block of text.', 'text', [], (s) => (s.match(/-?\d{1,3}(?:,\d{3})+(?:\.\d+)?|-?\d+(?:\.\d+)?/g) ?? []).join('\n')),
  t('reverse-text', 'Reverse Text', 'Write text backwards.', 'text', [], (s) => lines(s).map((l) => Array.from(l).reverse().join('')).join('\n'), { keywords: ['backwards', 'mirror text'] }),

  t('bold-text', 'Bold Text Generator', 'Bold text you can paste into posts, bios and captions.', 'social', ['creators'], mapAlphabet(0x1d5d4, 0x1d5ee, 0x1d7ec), { keywords: ['bold font', 'instagram', 'linkedin', 'twitter'] }),
  t('italic-text', 'Italic Text Generator', 'Italic text you can paste into posts, bios and captions.', 'social', ['creators'], mapAlphabet(0x1d608, 0x1d622), { keywords: ['italic font', 'instagram', 'linkedin'] }),
  t('bold-italic-text', 'Bold Italic Text Generator', 'Bold italic text for posts and bios.', 'social', ['creators'], mapAlphabet(0x1d63c, 0x1d656)),
  t('monospace-text', 'Monospace Text Generator', 'Typewriter-style text for posts and bios.', 'social', ['creators'], mapAlphabet(0x1d670, 0x1d68a, 0x1d7f6), { keywords: ['typewriter font'] }),
  t('strikethrough-text', 'Strikethrough Text Generator', 'Cross out text anywhere you can paste.', 'social', ['creators'], combine('̶'), { keywords: ['crossed out', 'strike'] }),
  t('underline-text', 'Underline Text Generator', 'Underlined text anywhere you can paste.', 'social', ['creators'], combine('̲')),
  t('small-caps-text', 'Small Caps Text Generator', 'Sᴍᴀʟʟ ᴄᴀᴘs text for bios and usernames.', 'social', ['creators'], (s) =>
    Array.from(s).map((ch) => (ch >= 'a' && ch <= 'z' ? SMALL_CAPS[ch.charCodeAt(0) - 97] : ch)).join(''), { keywords: ['tiny caps'] }),
  t('bubble-text', 'Bubble Text Generator', 'Ⓒⓘⓡⓒⓛⓔⓓ letters for bios and usernames.', 'social', ['creators'], bubble, { keywords: ['circle text'] }),
  t('line-break-formatter', 'Caption Line Break Formatter', 'Keep blank lines in Instagram and LinkedIn captions.', 'social', ['creators'], (s) => lines(s).map((l) => (l.trim() === '' ? '⠀' : l)).join('\n'), { keywords: ['instagram spacing', 'caption spacing'] }),

  t('base64-encode', 'Base64 Encoder', 'Encode text as Base64.', 'developer', ['developers'], utf8ToBase64, { keywords: ['btoa'] }),
  t('base64-decode', 'Base64 Decoder', 'Decode Base64 back into text.', 'developer', ['developers'], base64ToUtf8, { keywords: ['atob'], placeholder: 'SGVsbG8gd29ybGQ=' }),
  t('url-encode', 'URL Encoder', 'Percent-encode text for use in a URL.', 'developer', ['developers'], (s) => encodeURIComponent(s), { keywords: ['percent encoding', 'encodeURIComponent'] }),
  t('url-decode', 'URL Decoder', 'Turn percent-encoded text back into plain text.', 'developer', ['developers'], (s) => {
    try {
      return decodeURIComponent(s.replace(/\+/g, ' '));
    } catch {
      throw new Error('That text has a broken % sequence.');
    }
  }, { placeholder: 'hello%20world%3F' }),
  t('html-encode', 'HTML Entity Encoder', 'Escape <, >, & and quotes for HTML.', 'developer', ['developers'], (s) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'), { keywords: ['escape html'] }),
  t('html-decode', 'HTML Entity Decoder', 'Turn &amp;lt; and friends back into characters.', 'developer', ['developers'], (s) => {
    const el = document.createElement('textarea');
    el.innerHTML = s;
    return el.value;
  }, { keywords: ['unescape html'], placeholder: '&lt;p&gt;Tom &amp; Jerry&lt;/p&gt;' }),
  t('text-to-binary', 'Text to Binary', 'Turn text into 8-bit binary.', 'developer', ['students', 'developers'], (s) =>
    Array.from(new TextEncoder().encode(s)).map((b) => b.toString(2).padStart(8, '0')).join(' ')),
  t('binary-to-text', 'Binary to Text', 'Turn 8-bit binary back into text.', 'developer', ['students', 'developers'], (s) => {
    const bits = s.replace(/[^01]/g, '');
    if (bits.length % 8 !== 0) throw new Error('Binary must come in groups of 8 bits.');
    return new TextDecoder().decode(Uint8Array.from(bits.match(/.{8}/g) ?? [], (b) => parseInt(b, 2)));
  }, { placeholder: '01001000 01101001' }),
  t('text-to-hex', 'Text to Hex', 'Turn text into hexadecimal bytes.', 'developer', ['developers'], (s) =>
    Array.from(new TextEncoder().encode(s)).map((b) => b.toString(16).padStart(2, '0')).join(' ')),
  t('rot13', 'ROT13 Encoder', 'Shift every letter 13 places. Run it again to decode.', 'developer', ['developers'], (s) =>
    s.replace(/[a-z]/gi, (c) => {
      const base = c <= 'Z' ? 65 : 97;
      return String.fromCharCode(((c.charCodeAt(0) - base + 13) % 26) + base);
    }), { keywords: ['caesar cipher'] }),
  t('text-to-morse', 'Text to Morse Code', 'Turn text into dots and dashes.', 'text', ['students'], (s) =>
    s.toLowerCase().split(/\s+/).filter(Boolean).map((w) => Array.from(w).map((c) => MORSE[c] ?? '').filter(Boolean).join(' ')).join(' / ')),
  t('morse-to-text', 'Morse Code to Text', 'Turn dots and dashes back into text.', 'text', ['students'], (s) =>
    s.trim().split(/\s*\/\s*|\s{3,}/).map((w) => w.trim().split(/\s+/).map((c) => MORSE_REVERSE[c] ?? '?').join('')).join(' '), { placeholder: '.... . .-.. .-.. --- / .-- --- .-. .-.. -..' }),
];

export const getTextTransform = (id: string) => textTransforms.find((x) => x.id === id);

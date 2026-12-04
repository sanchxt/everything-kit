export type Style = 'apa' | 'mla' | 'chicago' | 'harvard';
export type SourceType = 'book' | 'website' | 'journal' | 'chapter' | 'video';

export type Contributor = { kind: 'person' | 'org'; first: string; middle: string; last: string; org: string };

export type Source = {
  id: string;
  type: SourceType;
  authors: Contributor[];
  editors: Contributor[];
  title: string;
  container: string;
  publisher: string;
  place: string;
  edition: string;
  year: string;
  month: string;
  day: string;
  volume: string;
  issue: string;
  pages: string;
  doi: string;
  url: string;
  accessed: string;
  duration: string;
  keepCase: boolean;
};

export type Run = { t: string; i?: boolean };

export const STYLES: { value: Style; label: string }[] = [
  { value: 'apa', label: 'APA 7' },
  { value: 'mla', label: 'MLA 9' },
  { value: 'chicago', label: 'Chicago 17' },
  { value: 'harvard', label: 'Harvard' },
];

export const SOURCE_TYPES: { value: SourceType; label: string }[] = [
  { value: 'book', label: 'Book' },
  { value: 'journal', label: 'Journal article' },
  { value: 'website', label: 'Web page' },
  { value: 'chapter', label: 'Chapter in edited book' },
  { value: 'video', label: 'Online video' },
];

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MLA_MONTHS = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'];

export const person = (first = '', middle = '', last = ''): Contributor => ({ kind: 'person', first, middle, last, org: '' });
export const org = (name: string): Contributor => ({ kind: 'org', first: '', middle: '', last: '', org: name });

export function emptySource(type: SourceType = 'book'): Source {
  return {
    id: Math.random().toString(36).slice(2, 10),
    type,
    authors: [person()],
    editors: [person()],
    title: '',
    container: type === 'video' ? 'YouTube' : '',
    publisher: '',
    place: '',
    edition: '',
    year: '',
    month: '',
    day: '',
    volume: '',
    issue: '',
    pages: '',
    doi: '',
    url: '',
    accessed: '',
    duration: '',
    keepCase: false,
  };
}

const clean = (s: string | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();

const filled = (c: Contributor) => (c.kind === 'org' ? !!clean(c.org) : !!(clean(c.last) || clean(c.first)));

const dotInitials = (s: string) => clean(s).replace(/(^|[\s-])([A-Za-z])(?=$|[\s-])/g, '$1$2.');

function parts(c: Contributor) {
  const first = dotInitials(c.first);
  const middle = dotInitials(c.middle);
  const last = clean(c.last);
  return last ? { first, middle, last } : { first: '', middle: '', last: first };
}

function initials(given: string, spaced: boolean) {
  return given
    .split(' ')
    .filter(Boolean)
    .map((w) =>
      w
        .split('-')
        .filter(Boolean)
        .map((p) => (/^[A-Za-z]\.$/.test(p) ? p.toUpperCase() : `${p.charAt(0).toUpperCase()}.`))
        .join('-'),
    )
    .join(spaced ? ' ' : '');
}

function inverted(c: Contributor, mode: 'full' | 'initials' | 'tight') {
  if (c.kind === 'org') return clean(c.org);
  const { first, middle, last } = parts(c);
  const given = [first, middle].filter(Boolean).join(' ');
  if (!given) return last;
  if (mode === 'full') return `${last}, ${given}`;
  return `${last}, ${initials(given, mode === 'initials')}`;
}

function natural(c: Contributor, mode: 'full' | 'initials') {
  if (c.kind === 'org') return clean(c.org);
  const { first, middle, last } = parts(c);
  const given = [first, middle].filter(Boolean).join(' ');
  if (!given) return last;
  return `${mode === 'full' ? given : initials(given, true)} ${last}`;
}

function apaAuthors(list: Contributor[]) {
  const n = list.map((c) => inverted(c, 'initials'));
  if (n.length <= 1) return n[0] ?? '';
  if (n.length === 2) return `${n[0]}, & ${n[1]}`;
  if (n.length <= 20) return `${n.slice(0, -1).join(', ')}, & ${n[n.length - 1]}`;
  return `${n.slice(0, 19).join(', ')}, . . . ${n[n.length - 1]}`;
}

function apaEditors(list: Contributor[]) {
  const n = list.map((c) => natural(c, 'initials'));
  if (!n.length) return '';
  const names = n.length === 1 ? n[0] : n.length === 2 ? `${n[0]} & ${n[1]}` : `${n.slice(0, -1).join(', ')}, & ${n[n.length - 1]}`;
  return `${names} (${n.length === 1 ? 'Ed.' : 'Eds.'})`;
}

function mlaAuthors(list: Contributor[]) {
  if (!list.length) return '';
  const first = inverted(list[0], 'full');
  if (list.length === 1) return first;
  if (list.length === 2) return `${first}, and ${natural(list[1], 'full')}`;
  return `${first}, et al.`;
}

function mlaEditors(list: Contributor[]) {
  const n = list.map((c) => natural(c, 'full'));
  if (!n.length) return '';
  if (n.length === 1) return n[0];
  if (n.length === 2) return `${n[0]} and ${n[1]}`;
  return `${n[0]} et al.`;
}

function chicagoAuthors(list: Contributor[]) {
  if (!list.length) return '';
  const shown = list.length > 10 ? list.slice(0, 7) : list;
  const n = shown.map((c, i) => (i === 0 ? inverted(c, 'full') : natural(c, 'full')));
  if (list.length > 10) return `${n.join(', ')}, et al.`;
  if (n.length === 1) return n[0];
  if (n.length === 2) return `${n[0]}, and ${n[1]}`;
  return `${n.slice(0, -1).join(', ')}, and ${n[n.length - 1]}`;
}

function andList(n: string[], serial: boolean) {
  if (n.length <= 1) return n[0] ?? '';
  if (n.length === 2) return `${n[0]} and ${n[1]}`;
  return `${n.slice(0, -1).join(', ')}${serial ? ',' : ''} and ${n[n.length - 1]}`;
}

const harvardAuthors = (list: Contributor[]) => andList(list.map((c) => inverted(c, 'tight')), false);

function harvardEditors(list: Contributor[]) {
  if (!list.length) return '';
  return `${andList(list.map((c) => inverted(c, 'tight')), false)} (${list.length === 1 ? 'ed.' : 'eds'})`;
}

const MLA_SMALL = new Set(
  'a an the and but for nor or so yet as at by in of on to up via from into onto with over per off out than upon about after against among around before behind below beneath beside between beyond during except inside like near past since through toward towards under underneath until within without down along across amid'.split(' '),
);
const CHICAGO_SMALL = new Set([...MLA_SMALL].filter((w) => w !== 'so' && w !== 'yet'));

const keepAsTyped = (w: string) => /[A-Z]/.test(w.slice(1)) || /\d/.test(w);
const capFirst = (w: string) => w.replace(/[A-Za-zÀ-ɏ]/, (ch) => ch.toUpperCase());
const letters = (w: string) => w.replace(/^[^A-Za-zÀ-ɏ0-9]+|[^A-Za-zÀ-ɏ0-9]+$/g, '');
const startsClause = (prev: string) => /[:?!.—]$/.test(prev) || prev === '—' || prev === '–';

export function titleCase(text: string, small: Set<string> = MLA_SMALL) {
  const words = clean(text).split(' ');
  return words
    .map((w, i) => {
      const edge = i === 0 || i === words.length - 1 || startsClause(words[i - 1]);
      return w
        .split('-')
        .map((p, j) => {
          const bare = letters(p);
          if (!bare || keepAsTyped(bare)) return p;
          if (small.has(bare.toLowerCase()) && !(edge && j === 0)) return p.toLowerCase();
          return capFirst(p);
        })
        .join('-');
    })
    .join(' ');
}

export function sentenceCase(text: string) {
  const words = clean(text).split(' ');
  return words
    .map((w, i) => {
      const lowered = w
        .split('-')
        .map((p) => {
          const bare = letters(p);
          return bare === 'I' || keepAsTyped(bare) ? p : p.toLowerCase();
        })
        .join('-');
      return i === 0 || startsClause(words[i - 1]) ? capFirst(lowered) : lowered;
    })
    .join(' ');
}

function ordinal(n: number) {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${s}`;
}

function edition(raw: string, word: 'ed.' | 'edn') {
  const e = clean(raw).replace(/\.$/, '');
  if (!e) return '';
  const num = e.match(/^(\d+)(st|nd|rd|th)?$/i);
  if (num) return +num[1] <= 1 ? '' : `${ordinal(+num[1])} ${word}`;
  if (/\bedn?\b|edition/i.test(e)) return e.replace(/\s*edition$/i, ` ${word}`);
  return `${e} ${word}`;
}

export function doiUrl(raw: string) {
  const d = clean(raw).replace(/^(https?:\/\/)?(dx\.)?doi\.org\//i, '').replace(/^doi:\s*/i, '');
  return d ? `https://doi.org/${d}` : '';
}

function pageParts(raw: string) {
  const p = clean(raw).replace(/^pp?\.\s*/i, '');
  const m = p.match(/^(\w+)\s*[-–—]+\s*(\w+)$/);
  return m ? { a: m[1], b: m[2] } : p ? { a: p, b: '' } : null;
}

function shortenSecond(a: string, b: string, minDigits: number) {
  if (!/^\d+$/.test(a) || !/^\d+$/.test(b) || a.length !== b.length || +b <= +a) return b;
  for (let n = minDigits; n < b.length; n++) {
    if (a.slice(0, b.length - n) === b.slice(0, b.length - n)) return b.slice(b.length - n);
  }
  return b;
}

function pages(raw: string, style: Style) {
  const p = pageParts(raw);
  if (!p) return { text: '', many: false };
  if (!p.b) return { text: p.a, many: false };
  let b = p.b;
  if (style === 'mla' && /^\d+$/.test(p.a) && +p.a >= 100) b = shortenSecond(p.a, p.b, 2);
  if (style === 'chicago' && /^\d+$/.test(p.a) && +p.a >= 100 && +p.a % 100 !== 0) b = shortenSecond(p.a, p.b, +p.a % 100 < 10 ? 1 : 2);
  return { text: `${p.a}–${b}`, many: true };
}

function ymd(iso: string) {
  const m = clean(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? { y: m[1], m: +m[2], d: +m[3] } : null;
}

const monthIndex = (m: string) => {
  const n = +m;
  return n >= 1 && n <= 12 ? n : 0;
};

function longDate(y: string, m: number, d: number, order: 'mdy' | 'dmy') {
  if (!m) return y;
  const mon = MONTHS[m - 1];
  if (!d) return `${mon} ${y}`;
  return order === 'mdy' ? `${mon} ${d}, ${y}` : `${d} ${mon} ${y}`;
}

function mlaDate(y: string, m: number, d: number) {
  if (!m) return y;
  return d ? `${d} ${MLA_MONTHS[m - 1]} ${y}` : `${MLA_MONTHS[m - 1]} ${y}`;
}

function accessedText(s: Source, style: Style) {
  const a = ymd(s.accessed);
  if (!a) return '';
  if (style === 'mla') return mlaDate(a.y, a.m, a.d);
  return longDate(a.y, a.m, a.d, style === 'harvard' ? 'dmy' : 'mdy');
}

function mlaPublisher(p: string) {
  return p
    .replace(/^University of (.+) Press$/i, 'U of $1 P')
    .replace(/\bUniversity Press\b/i, 'UP');
}

class Builder {
  runs: Run[] = [];
  t(s: string) {
    if (s) this.push({ t: s });
    return this;
  }
  i(s: string) {
    if (s) this.push({ t: s, i: true });
    return this;
  }
  end(p = '.') {
    const all = this.text().trimEnd();
    if (all && !/[.?!]$/.test(all)) this.push({ t: p });
    return this;
  }
  text() {
    return this.runs.map((r) => r.t).join('');
  }
  private push(r: Run) {
    const last = this.runs[this.runs.length - 1];
    if (last && !!last.i === !!r.i) last.t += r.t;
    else this.runs.push({ ...r });
  }
}

const closeQuote = (title: string, open: string, close: string, punct = '.') => `${open}${title}${/[.?!]$/.test(title) ? '' : punct}${close}`;

function common(s: Source) {
  const authors = s.authors.filter(filled);
  const editors = s.type === 'chapter' ? s.editors.filter(filled) : [];
  const doi = doiUrl(s.doi);
  const url = clean(s.url);
  const m = monthIndex(s.month);
  const d = m ? Math.max(0, Math.min(31, parseInt(s.day, 10) || 0)) : 0;
  return { authors, editors, doi, url, link: doi || url, y: clean(s.year), m, d, title: clean(s.title), container: clean(s.container), publisher: clean(s.publisher), place: clean(s.place), volume: clean(s.volume), issue: clean(s.issue) };
}

const sameAsAuthor = (name: string, authors: Contributor[]) => authors.length === 1 && authors[0].kind === 'org' && clean(authors[0].org).toLowerCase() === name.toLowerCase();

function apa(s: Source): Run[] {
  const c = common(s);
  const b = new Builder();
  const title = s.keepCase ? c.title : sentenceCase(c.title);
  const dated = s.type === 'website' || s.type === 'video';
  const date = !c.y ? 'n.d.' : dated && c.m ? `${c.y}, ${MONTHS[c.m - 1]}${c.d ? ` ${c.d}` : ''}` : c.y;
  const italicTitle = s.type !== 'journal' && s.type !== 'chapter';
  const ed = edition(s.edition, 'ed.');

  const putTitle = () => {
    if (!title) return;
    if (italicTitle) b.i(title);
    else b.t(title);
    if (s.type === 'book' && ed) b.t(` (${ed})`);
    if (s.type === 'video') b.t(' [Video]');
    b.end();
  };

  if (c.authors.length) {
    b.t(apaAuthors(c.authors)).end().t(` (${date}). `);
    putTitle();
  } else {
    putTitle();
    b.t(` (${date}).`);
  }

  if (s.type === 'book') {
    if (c.publisher && !sameAsAuthor(c.publisher, c.authors)) b.t(` ${c.publisher}`).end();
  } else if (s.type === 'journal') {
    if (c.container) {
      b.t(' ').i(c.container);
      if (c.volume) b.t(', ').i(c.volume);
      if (c.issue) b.t(`(${c.issue})`);
      const pg = pages(s.pages, 'apa');
      if (pg.text) b.t(`, ${pg.text}`);
      b.end();
    }
  } else if (s.type === 'chapter') {
    b.t(' In ');
    const eds = apaEditors(c.editors);
    if (eds) b.t(`${eds}, `);
    b.i(c.container ? (s.keepCase ? c.container : sentenceCase(c.container)) : 'Untitled book');
    const pg = pages(s.pages, 'apa');
    const inner = [ed, pg.text ? `${pg.many ? 'pp.' : 'p.'} ${pg.text}` : ''].filter(Boolean).join(', ');
    if (inner) b.t(` (${inner})`);
    b.end();
    if (c.publisher) b.t(` ${c.publisher}`).end();
  } else if (s.type === 'website') {
    if (c.container && !sameAsAuthor(c.container, c.authors)) b.t(` ${c.container}`).end();
  } else if (s.type === 'video') {
    b.t(` ${c.container || 'YouTube'}`).end();
  }

  if (c.link) {
    const acc = accessedText(s, 'apa');
    if (!c.y && !c.doi && acc && (s.type === 'website' || s.type === 'video')) b.t(` Retrieved ${acc}, from ${c.link}`);
    else b.t(` ${c.link}`);
  }
  return b.runs;
}

function mla(s: Source): Run[] {
  const c = common(s);
  const b = new Builder();
  const title = s.keepCase ? c.title : titleCase(c.title, MLA_SMALL);
  const container = s.keepCase || s.type === 'video' ? c.container : titleCase(c.container, MLA_SMALL);
  const date = c.y ? mlaDate(c.y, c.m, c.d) : '';
  const ed = edition(s.edition, 'ed.');
  const link = c.doi || c.url.replace(/^https?:\/\//i, '');
  const items: (string | Run)[] = [];

  const authors = mlaAuthors(c.authors);
  if (authors) b.t(authors).end().t(' ');

  if (s.type === 'book') {
    if (title) b.i(title).end();
    if (ed) items.push(ed);
    if (c.publisher) items.push(mlaPublisher(c.publisher));
    if (date) items.push(date);
  } else {
    if (title) b.t(closeQuote(title, '“', '”'));
    if (s.type === 'journal') {
      if (container) items.push({ t: container, i: true });
      if (c.volume) items.push(`vol. ${c.volume}`);
      if (c.issue) items.push(`no. ${c.issue}`);
      if (date) items.push(date);
    } else if (s.type === 'chapter') {
      if (container) items.push({ t: container, i: true });
      const eds = mlaEditors(c.editors);
      if (eds) items.push(`edited by ${eds}`);
      if (ed) items.push(ed);
      if (c.publisher) items.push(mlaPublisher(c.publisher));
      if (date) items.push(date);
    } else {
      items.push({ t: container || (s.type === 'video' ? 'YouTube' : ''), i: true });
      if (date) items.push(date);
    }
    const pg = pages(s.pages, 'mla');
    if ((s.type === 'journal' || s.type === 'chapter') && pg.text) items.push(`${pg.many ? 'pp.' : 'p.'} ${pg.text}`);
  }
  if (link) items.push(link);

  const shown = items.filter((x) => (typeof x === 'string' ? x : x.t));
  shown.forEach((x, i) => {
    if (i > 0) b.t(', ');
    else if (b.text() && !b.text().endsWith(' ')) b.t(' ');
    if (typeof x === 'string') b.t(x);
    else b.i(x.t);
  });
  if (shown.length) b.end();

  const acc = accessedText(s, 'mla');
  if (acc && !c.y && (s.type === 'website' || s.type === 'video')) b.t(` Accessed ${acc}.`);
  return b.runs;
}

function chicago(s: Source): Run[] {
  const c = common(s);
  const b = new Builder();
  const title = s.keepCase ? c.title : titleCase(c.title, CHICAGO_SMALL);
  const container = s.keepCase || s.type === 'video' || s.type === 'website' ? c.container : titleCase(c.container, CHICAGO_SMALL);
  const ed = edition(s.edition, 'ed.');
  const pubLine = () => {
    const pub = [c.place && c.publisher ? `${c.place}: ${c.publisher}` : c.publisher || c.place, c.y || 'n.d.'].filter(Boolean).join(', ');
    b.t(` ${pub}`).end();
  };

  const authors = chicagoAuthors(c.authors);
  if (authors) b.t(authors).end().t(' ');

  if (s.type === 'book') {
    if (title) b.i(title).end();
    if (ed) b.t(` ${ed}`).end();
    pubLine();
  } else if (s.type === 'journal') {
    if (title) b.t(closeQuote(title, '“', '”'));
    if (container) b.t(' ').i(container);
    if (c.volume) b.t(` ${c.volume}`);
    if (c.issue) b.t(`, no. ${c.issue}`);
    b.t(` (${c.y ? longDate(c.y, c.m, 0, 'mdy') : 'n.d.'})`);
    const pg = pages(s.pages, 'chicago');
    if (pg.text) b.t(`: ${pg.text}`);
    b.end();
  } else if (s.type === 'chapter') {
    if (title) b.t(closeQuote(title, '“', '”'));
    b.t(' In ').i(container || 'Untitled Book');
    const eds = andList(c.editors.map((e) => natural(e, 'full')), true);
    if (eds) b.t(`, edited by ${eds}`);
    if (ed) b.t(`, ${ed}`);
    const pg = pages(s.pages, 'chicago');
    if (pg.text) b.t(`, ${pg.text}`);
    b.end();
    pubLine();
  } else {
    if (title) b.t(closeQuote(title, '“', '”'));
    if (s.type === 'video') {
      b.t(` ${container || 'YouTube'} video`);
      if (clean(s.duration)) b.t(`, ${clean(s.duration)}`);
      b.end();
    } else if (container && !sameAsAuthor(container, c.authors)) b.t(` ${container}`).end();
    if (c.y) b.t(` ${longDate(c.y, c.m, c.d, 'mdy')}.`);
    else {
      const acc = accessedText(s, 'chicago');
      if (acc) b.t(` Accessed ${acc}.`);
    }
  }
  if (c.link) b.t(` ${c.link}`).end();
  return b.runs;
}

function harvard(s: Source): Run[] {
  const c = common(s);
  const b = new Builder();
  const title = s.keepCase ? c.title : sentenceCase(c.title);
  const year = `(${c.y || 'n.d.'})`;
  const ed = edition(s.edition, 'edn');
  const italicTitle = s.type !== 'journal' && s.type !== 'chapter';
  const pubLine = () => (c.place && c.publisher ? `${c.place}: ${c.publisher}` : c.publisher || c.place);

  const putTitle = () => {
    if (!title) return;
    if (italicTitle) b.i(title);
    else b.t(`‘${title}’`);
  };

  const authors = harvardAuthors(c.authors);
  if (authors) {
    b.t(`${authors} ${year} `);
    putTitle();
  } else {
    putTitle();
    b.t(` ${year}`);
  }

  if (s.type === 'book') {
    b.end();
    if (ed) b.t(` ${ed}`).end();
    if (pubLine()) b.t(` ${pubLine()}`).end();
  } else if (s.type === 'journal') {
    if (c.container) {
      b.t(', ').i(c.container);
      const vol = `${c.volume}${c.issue ? `(${c.issue})` : ''}`;
      if (vol) b.t(`, ${vol}`);
    }
    const pg = pages(s.pages, 'harvard');
    if (pg.text) b.t(`, ${pg.many ? 'pp.' : 'p.'} ${pg.text}`);
    b.end();
  } else if (s.type === 'chapter') {
    b.t(', in ');
    const eds = harvardEditors(c.editors);
    if (eds) b.t(`${eds} `);
    b.i(c.container ? (s.keepCase ? c.container : sentenceCase(c.container)) : 'Untitled book').end();
    if (ed) b.t(` ${ed}`).end();
    const pg = pages(s.pages, 'harvard');
    const tail = [pubLine(), pg.text ? `${pg.many ? 'pp.' : 'p.'} ${pg.text}` : ''].filter(Boolean).join(', ');
    if (tail) b.t(` ${tail}`).end();
  } else {
    b.end();
  }

  if (c.doi) b.t(` Available at: ${c.doi}`).end();
  else if (c.url) {
    const acc = accessedText(s, 'harvard');
    b.t(` Available at: ${c.url}${acc ? ` (Accessed: ${acc})` : ''}`).end();
  }
  return b.runs;
}

export function cite(s: Source, style: Style): Run[] {
  const out = style === 'apa' ? apa(s) : style === 'mla' ? mla(s) : style === 'chicago' ? chicago(s) : harvard(s);
  return out.map((r) => ({ ...r, t: r.t.replace(/ {2,}/g, ' ') })).filter((r) => r.t).map((r, i) => (i === 0 ? { ...r, t: r.t.trimStart() } : r));
}

export const plain = (runs: Run[]) => runs.map((r) => r.t).join('').trim();

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const html = (runs: Run[]) => runs.map((r) => (r.i ? `<i>${esc(r.t)}</i>` : esc(r.t))).join('');

export function sortKey(runs: Run[]) {
  return plain(runs)
    .replace(/^[“"‘'*\s]+/, '')
    .replace(/^(the|a|an)\s+/i, '')
    .toLowerCase();
}

export function hasContent(s: Source) {
  return !!(clean(s.title) || s.authors.some(filled));
}

export function sanitizeSource(raw: unknown): Source | null {
  if (!raw || typeof raw !== 'object') return null;
  const base = emptySource();
  const r = raw as Record<string, unknown>;
  const str = (k: keyof Source) => (typeof r[k] === 'string' ? (r[k] as string) : (base[k] as string));
  const people = (v: unknown) =>
    Array.isArray(v)
      ? v
          .filter((x) => x && typeof x === 'object')
          .map((x) => {
            const o = x as Record<string, unknown>;
            const g = (k: string) => (typeof o[k] === 'string' ? (o[k] as string) : '');
            return { kind: o.kind === 'org' ? 'org' : 'person', first: g('first'), middle: g('middle'), last: g('last'), org: g('org') } as Contributor;
          })
      : [];
  const type = SOURCE_TYPES.some((t) => t.value === r.type) ? (r.type as SourceType) : 'book';
  return {
    ...base,
    id: str('id'),
    type,
    authors: people(r.authors),
    editors: people(r.editors),
    title: str('title'),
    container: str('container'),
    publisher: str('publisher'),
    place: str('place'),
    edition: str('edition'),
    year: str('year'),
    month: str('month'),
    day: str('day'),
    volume: str('volume'),
    issue: str('issue'),
    pages: str('pages'),
    doi: str('doi'),
    url: str('url'),
    accessed: str('accessed'),
    duration: str('duration'),
    keepCase: r.keepCase === true,
  };
}

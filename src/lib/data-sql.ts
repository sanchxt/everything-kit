export interface MinifyOptions {
  backslashEscapes: boolean;
  hashComments: boolean;
  bracketIdents: boolean;
  dollarQuotes: boolean;
}

const word = /[\w$@#]/;

export function minifySql(src: string, o: MinifyOptions) {
  let out = '';
  let pendingSpace = false;
  let i = 0;
  const n = src.length;
  const emit = (s: string) => {
    if (pendingSpace && out && !/[\s(,;]$/.test(out) && !/^[),;]/.test(s)) out += ' ';
    pendingSpace = false;
    out += s;
  };
  const quoted = (close: string, escapes: boolean) => {
    const start = i;
    i++;
    while (i < n) {
      const c = src[i];
      if (escapes && c === '\\') {
        i += 2;
        continue;
      }
      if (c === close) {
        if (src[i + 1] === close) {
          i += 2;
          continue;
        }
        i++;
        break;
      }
      i++;
    }
    emit(src.slice(start, i));
  };
  while (i < n) {
    const c = src[i];
    const next = src[i + 1];
    if (/\s/.test(c)) {
      pendingSpace = true;
      i++;
    } else if (c === '-' && next === '-') {
      while (i < n && src[i] !== '\n') i++;
      pendingSpace = true;
    } else if (c === '#' && o.hashComments && !word.test(src[i - 1] ?? '')) {
      while (i < n && src[i] !== '\n') i++;
      pendingSpace = true;
    } else if (c === '/' && next === '*') {
      const end = src.indexOf('*/', i + 2);
      const stop = end < 0 ? n : end + 2;
      const body = src.slice(i, stop);
      if (body[2] === '!' || body[2] === '+') emit(body);
      else pendingSpace = true;
      i = stop;
    } else if (c === "'") quoted("'", o.backslashEscapes);
    else if (c === '"') quoted('"', false);
    else if (c === '`') quoted('`', false);
    else if (c === '[' && o.bracketIdents) quoted(']', false);
    else if (c === '$' && o.dollarQuotes && /^\$[A-Za-z_]*\$/.test(src.slice(i, i + 64)) && !word.test(src[i - 1] ?? '')) {
      const tag = /^\$[A-Za-z_]*\$/.exec(src.slice(i, i + 64))![0];
      const end = src.indexOf(tag, i + tag.length);
      const stop = end < 0 ? n : end + tag.length;
      emit(src.slice(i, stop));
      i = stop;
    } else if (c === ';') {
      pendingSpace = false;
      out = out.replace(/ $/, '') + ';\n';
      i++;
    } else {
      let j = i + 1;
      if (word.test(c)) while (j < n && word.test(src[j])) j++;
      emit(src.slice(i, j));
      i = j;
    }
  }
  return out
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .join('\n');
}

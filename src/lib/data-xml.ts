type Kind = 'el' | 'text' | 'comment' | 'cdata' | 'pi' | 'doctype';

interface XNode {
  kind: Kind;
  start: number;
  end: number;
  open?: string;
  close?: string;
  innerStart?: number;
  innerEnd?: number;
  self?: boolean;
  children?: XNode[];
}

function scanTag(src: string, i: number) {
  let q = '';
  for (let j = i; j < src.length; j++) {
    const c = src[j];
    if (q) {
      if (c === q) q = '';
    } else if (c === '"' || c === "'") q = c;
    else if (c === '>') return j + 1;
  }
  return src.length;
}

function scanDoctype(src: string, i: number) {
  let q = '';
  let depth = 0;
  for (let j = i; j < src.length; j++) {
    const c = src[j];
    if (q) {
      if (c === q) q = '';
    } else if (c === '"' || c === "'") q = c;
    else if (c === '[') depth++;
    else if (c === ']') depth--;
    else if (c === '>' && depth <= 0) return j + 1;
  }
  return src.length;
}

const until = (src: string, i: number, end: string) => {
  const k = src.indexOf(end, i);
  return k < 0 ? src.length : k + end.length;
};

export function parseXmlTree(src: string): XNode[] {
  const root: XNode = { kind: 'el', start: 0, end: src.length, children: [] };
  const stack: XNode[] = [root];
  const top = () => stack[stack.length - 1];
  let i = 0;
  while (i < src.length) {
    if (src[i] !== '<') {
      const k = src.indexOf('<', i);
      const end = k < 0 ? src.length : k;
      top().children!.push({ kind: 'text', start: i, end });
      i = end;
      continue;
    }
    let end: number;
    let kind: Kind;
    if (src.startsWith('<!--', i)) {
      end = until(src, i + 4, '-->');
      kind = 'comment';
    } else if (src.startsWith('<![CDATA[', i)) {
      end = until(src, i + 9, ']]>');
      kind = 'cdata';
    } else if (src.startsWith('<?', i)) {
      end = until(src, i + 2, '?>');
      kind = 'pi';
    } else if (src.startsWith('<!', i)) {
      end = scanDoctype(src, i);
      kind = 'doctype';
    } else if (src[i + 1] === '/') {
      end = scanTag(src, i);
      const el = stack.length > 1 ? stack.pop()! : null;
      if (el) {
        el.close = src.slice(i, end);
        el.innerEnd = i;
        el.end = end;
      }
      i = end;
      continue;
    } else {
      end = scanTag(src, i);
      const open = src.slice(i, end);
      const self = /\/\s*>$/.test(open);
      const el: XNode = { kind: 'el', start: i, end, open, self, children: [], innerStart: end, innerEnd: end, close: '' };
      top().children!.push(el);
      if (!self) stack.push(el);
      i = end;
      continue;
    }
    top().children!.push({ kind, start: i, end });
    i = end;
  }
  return root.children!;
}

export interface XmlPrintOptions {
  indent: string;
  minify: boolean;
  dropComments: boolean;
}

export function printXml(src: string, o: XmlPrintOptions) {
  const nl = o.minify ? '' : '\n';
  const unit = o.minify ? '' : o.indent;
  const raw = (n: XNode) => src.slice(n.start, n.end);
  const blank = (n: XNode) => n.kind === 'text' && !raw(n).trim();
  const keep = (n: XNode) => !blank(n) && !(o.dropComments && n.kind === 'comment');
  const print = (n: XNode, depth: number): string => {
    const ind = unit.repeat(depth);
    if (n.kind !== 'el') return ind + (n.kind === 'text' ? raw(n).trim() : raw(n));
    if (n.self) return ind + n.open;
    if (/\sxml:space\s*=\s*["']preserve["']/.test(n.open!)) return ind + raw(n);
    const kids = n.children!.filter(keep);
    if (!kids.length) return ind + n.open + n.close;
    const textual = n.children!.some((k) => (k.kind === 'text' && !blank(k)) || k.kind === 'cdata');
    const structural = n.children!.some((k) => k.kind === 'el' || k.kind === 'pi' || (k.kind === 'comment' && !o.dropComments));
    if (textual && !structural) return ind + n.open + n.children!.filter((k) => k.kind !== 'comment').map(raw).join('') + n.close;
    if (textual) return ind + raw(n);
    return ind + n.open + nl + kids.map((k) => print(k, depth + 1)).join(nl) + nl + ind + n.close;
  };
  const out = parseXmlTree(src).filter(keep).map((n) => print(n, 0)).join(nl);
  return o.minify ? out : out + '\n';
}

export interface XmlCheck {
  ok: boolean;
  message?: string;
  line?: number;
  column?: number;
  stats?: { elements: number; attributes: number; depth: number; comments: number };
}

export function checkXml(src: string): XmlCheck {
  const doc = new DOMParser().parseFromString(src, 'application/xml');
  const err = doc.getElementsByTagName('parsererror')[0];
  if (err) {
    const text = (err.textContent ?? '').replace(/Below is a rendering of the page.*$/s, '').replace(/\s+/g, ' ').trim();
    const chrome = /line (\d+) at column (\d+):\s*(.*)$/i.exec(text);
    if (chrome) return { ok: false, line: +chrome[1], column: +chrome[2], message: chrome[3].trim().replace(/\.$/, '') };
    const ff = /^XML Parsing Error:\s*(.*?)\s*Location:.*?Line Number (\d+), Column (\d+)/i.exec(text);
    if (ff) return { ok: false, line: +ff[2], column: +ff[3], message: ff[1] };
    return { ok: false, message: text || 'This is not well-formed XML' };
  }
  let elements = 0;
  let attributes = 0;
  let depth = 0;
  let comments = 0;
  const walk = (node: Node, d: number) => {
    for (let c = node.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 1) {
        elements++;
        attributes += (c as Element).attributes.length;
        if (d + 1 > depth) depth = d + 1;
        walk(c, d + 1);
      } else if (c.nodeType === 8) comments++;
    }
  };
  walk(doc, 0);
  return { ok: true, stats: { elements, attributes, depth, comments } };
}

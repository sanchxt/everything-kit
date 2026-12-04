export interface RegexJob {
  id: number;
  pattern: string;
  flags: string;
  text: string;
  replacement: string | null;
}

export interface RegexMatch {
  index: number;
  end: number;
  value: string;
  groups: (string | null)[];
  named: [string, string | null][];
}

export interface RegexReply {
  id: number;
  matches: RegexMatch[];
  truncated: boolean;
  output: string | null;
  error?: string;
}

export const MAX_MATCHES = 1000;

export function runRegex(job: RegexJob): RegexReply {
  const global = job.flags.includes('g');
  const re = new RegExp(job.pattern, global ? job.flags : `${job.flags}g`);
  const unicode = job.flags.includes('u') || job.flags.includes('v');
  const matches: RegexMatch[] = [];
  let truncated = false;
  for (;;) {
    const m = re.exec(job.text);
    if (!m) break;
    if (matches.length >= MAX_MATCHES) {
      truncated = true;
      break;
    }
    matches.push({
      index: m.index,
      end: m.index + m[0].length,
      value: m[0],
      groups: m.slice(1).map((g) => (g === undefined ? null : g)),
      named: m.groups ? Object.entries(m.groups).map(([k, v]) => [k, v === undefined ? null : v]) : [],
    });
    if (!global) break;
    if (m[0] === '') {
      const cp = unicode ? job.text.codePointAt(re.lastIndex) : undefined;
      re.lastIndex += cp !== undefined && cp > 0xffff ? 2 : 1;
      if (re.lastIndex > job.text.length) break;
    }
  }
  let output: string | null = null;
  if (job.replacement !== null) {
    const rr = new RegExp(job.pattern, job.flags);
    output = job.text.replace(rr, job.replacement);
  }
  return { id: job.id, matches, truncated, output };
}

const scope = self as unknown as { onmessage: ((e: MessageEvent<RegexJob>) => void) | null; postMessage: (m: RegexReply) => void; document?: unknown };

if (typeof scope.document === 'undefined') {
  scope.onmessage = (e) => {
    try {
      scope.postMessage(runRegex(e.data));
    } catch {
      scope.postMessage({ id: e.data.id, matches: [], truncated: false, output: null, error: 'This pattern could not be run.' });
    }
  };
}

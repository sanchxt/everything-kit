import wasmUrl from '@neslinesli93/qpdf-wasm/dist/qpdf.wasm?url';

interface QpdfFS {
  writeFile(path: string, data: Uint8Array): void;
  readFile(path: string): Uint8Array;
}

interface Qpdf {
  callMain(args: string[]): number;
  FS: QpdfFS;
}

type Factory = (opts: { locateFile: () => string }) => Promise<Qpdf>;

type QpdfFailure = 'password' | 'invalid' | 'failed' | 'load';

class QpdfError extends Error {
  constructor(public kind: QpdfFailure) {
    super(kind);
  }
}

async function factory(): Promise<Factory> {
  const mod = (await import('@neslinesli93/qpdf-wasm')) as unknown as { default?: unknown };
  let f: unknown = mod.default ?? mod;
  if (typeof f !== 'function' && f && typeof (f as { default?: unknown }).default === 'function') f = (f as { default: unknown }).default;
  if (typeof f !== 'function') throw new QpdfError('load');
  return f as Factory;
}

async function session() {
  const make = await factory();
  const lines: string[] = [];
  const { log, error } = console;
  const push = (...a: unknown[]) => {
    lines.push(a.map(String).join(' '));
  };
  let pending: Promise<Qpdf>;
  console.log = push;
  console.error = push;
  try {
    pending = make({ locateFile: () => wasmUrl });
  } finally {
    console.log = log;
    console.error = error;
  }
  let q: Qpdf;
  try {
    q = await pending;
  } catch {
    throw new QpdfError('load');
  }
  const exec = (args: string[]) => {
    const start = lines.length;
    let code: number;
    try {
      code = q.callMain(args);
    } catch {
      code = 2;
    }
    return { code, ok: code === 0 || code === 3, output: lines.slice(start).join('\n') };
  };
  const read = (path: string) => {
    try {
      return q.FS.readFile(path);
    } catch {
      throw new QpdfError('failed');
    }
  };
  return { q, exec, read };
}

function classify(output: string): QpdfFailure {
  if (/invalid password/i.test(output)) return 'password';
  if (/header|startxref|not a PDF|unable to find trailer|file is damaged|EOF/i.test(output)) return 'invalid';
  return 'failed';
}

interface ProtectOptions {
  userPassword: string;
  ownerPassword: string;
  allowPrint: boolean;
  allowCopy: boolean;
  allowEdit: boolean;
}

function randomPassword(length = 32) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const buf = new Uint32Array(length);
  crypto.getRandomValues(buf);
  return Array.from(buf, (n) => chars[n % chars.length]).join('');
}

async function protectPdf(input: Uint8Array, o: ProtectOptions): Promise<Uint8Array> {
  const { q, exec, read } = await session();
  q.FS.writeFile('/in.pdf', input);
  const owner = o.ownerPassword || randomPassword();
  const res = exec([
    '--encrypt',
    `--user-password=${o.userPassword}`,
    `--owner-password=${owner}`,
    '--bits=256',
    `--print=${o.allowPrint ? 'full' : 'none'}`,
    `--extract=${o.allowCopy ? 'y' : 'n'}`,
    `--modify=${o.allowEdit ? 'all' : 'none'}`,
    '--',
    '/in.pdf',
    '/out.pdf',
  ]);
  if (!res.ok) throw new QpdfError(classify(res.output));
  return read('/out.pdf');
}

interface UnlockResult {
  bytes: Uint8Array;
  wasEncrypted: boolean;
}

async function unlockPdf(input: Uint8Array, password?: string): Promise<UnlockResult> {
  const { q, exec, read } = await session();
  q.FS.writeFile('/in.pdf', input);
  const pw = password ? [`--password=${password}`] : [];
  const res = exec([...pw, '--decrypt', '/in.pdf', '/out.pdf']);
  if (!res.ok) throw new QpdfError(classify(res.output));
  const check = exec([...pw, '--is-encrypted', '/in.pdf']);
  return { bytes: read('/out.pdf'), wasEncrypted: check.code === 0 };
}

type Job = { id: number; op: 'protect'; input: Uint8Array; options: ProtectOptions } | { id: number; op: 'unlock'; input: Uint8Array; password?: string };

self.onmessage = async (e: MessageEvent<Job>) => {
  const job = e.data;
  try {
    if (job.op === 'protect') {
      const bytes = await protectPdf(job.input, job.options);
      self.postMessage({ id: job.id, ok: true, bytes }, { transfer: [bytes.buffer] });
    } else {
      const res = await unlockPdf(job.input, job.password);
      self.postMessage({ id: job.id, ok: true, bytes: res.bytes, wasEncrypted: res.wasEncrypted }, { transfer: [res.bytes.buffer] });
    }
  } catch (err) {
    self.postMessage({ id: job.id, ok: false, kind: err instanceof QpdfError ? err.kind : 'failed' });
  }
};

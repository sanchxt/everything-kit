export type QpdfFailure = 'password' | 'invalid' | 'failed' | 'load';

export class QpdfError extends Error {
  constructor(public kind: QpdfFailure) {
    super(kind);
  }
}

export interface ProtectOptions {
  userPassword: string;
  ownerPassword: string;
  allowPrint: boolean;
  allowCopy: boolean;
  allowEdit: boolean;
}

export function randomPassword(length = 32) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const buf = new Uint32Array(length);
  crypto.getRandomValues(buf);
  return Array.from(buf, (n) => chars[n % chars.length]).join('');
}

export interface UnlockResult {
  bytes: Uint8Array;
  wasEncrypted: boolean;
}

type Reply = { id: number; ok: true; bytes: Uint8Array; wasEncrypted?: boolean } | { id: number; ok: false; kind: QpdfFailure };

let nextId = 0;

function run(message: Record<string, unknown>, input: Uint8Array): Promise<Extract<Reply, { ok: true }>> {
  return new Promise((resolve, reject) => {
    let worker: Worker;
    try {
      worker = new Worker(new URL('./qpdf.worker.ts', import.meta.url), { type: 'module' });
    } catch {
      reject(new QpdfError('load'));
      return;
    }
    const id = ++nextId;
    worker.onmessage = (e: MessageEvent<Reply>) => {
      if (e.data.id !== id) return;
      worker.terminate();
      if (e.data.ok) resolve(e.data);
      else reject(new QpdfError(e.data.kind));
    };
    worker.onerror = () => {
      worker.terminate();
      reject(new QpdfError('load'));
    };
    const copy = input.slice();
    worker.postMessage({ ...message, id, input: copy }, [copy.buffer]);
  });
}

export async function protectPdf(input: Uint8Array, options: ProtectOptions): Promise<Uint8Array> {
  return (await run({ op: 'protect', options }, input)).bytes;
}

export async function unlockPdf(input: Uint8Array, password?: string): Promise<UnlockResult> {
  const res = await run({ op: 'unlock', password }, input);
  return { bytes: res.bytes, wasEncrypted: !!res.wasEncrypted };
}

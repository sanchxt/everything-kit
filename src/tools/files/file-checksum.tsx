import { useEffect, useRef, useState } from 'react';
import { Actions, CopyButton, Dropzone, Field, Notice, Progress, Segmented, formatBytes } from '../../components/ui';
import { bytesToHex } from '../../lib/files';
import '../../styles/files.css';

const algos = ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'] as const;
type Algo = (typeof algos)[number];
type Shown = Algo | 'all';

const hexLength: Record<number, Algo> = { 40: 'SHA-1', 64: 'SHA-256', 96: 'SHA-384', 128: 'SHA-512' };
const LARGE = 512 * 1024 * 1024;
const HUGE = 2 * 1024 * 1024 * 1024;

interface Entry {
  id: number;
  file: File;
  hashes?: Record<Algo, string>;
  error?: string;
}

let nextId = 1;

function normalize(input: string) {
  const s = input.trim().replace(/^(sha-?\d+)\s*[:=]\s*/i, '').split(/\s+/)[0] ?? '';
  if (/^[0-9a-f]+$/i.test(s)) return s.toLowerCase();
  try {
    if (/^[A-Za-z0-9+/_-]+={0,2}$/.test(s) && s.length >= 27) {
      const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
      return Array.from(bin, (c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join('');
    }
  } catch {
    return s.toLowerCase();
  }
  return s.toLowerCase();
}

async function hashFile(file: File): Promise<Partial<Entry>> {
  if (file.size > HUGE) return { error: 'Too large to hash in a browser tab (over 2 GB).' };
  try {
    const buf = await file.arrayBuffer();
    const digests = await Promise.all(algos.map((a) => crypto.subtle.digest(a, buf)));
    return { hashes: Object.fromEntries(algos.map((a, k) => [a, bytesToHex(digests[k])])) as Record<Algo, string> };
  } catch {
    return { error: 'Could not read this file. It may be too large for this browser.' };
  }
}

export default function FileChecksum() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [shown, setShown] = useState<Shown>('all');
  const [compare, setCompare] = useState('');
  const busyId = useRef<number | null>(null);

  useEffect(() => {
    const next = entries.find((e) => !e.hashes && !e.error);
    if (!next || busyId.current === next.id) return;
    busyId.current = next.id;
    hashFile(next.file).then((patch) => {
      busyId.current = null;
      setEntries((cur) => cur.map((e) => (e.id === next.id ? { ...e, ...patch } : e)));
    });
  }, [entries]);

  const add = (files: File[]) => setEntries((cur) => [...cur, ...files.map((file) => ({ id: nextId++, file }))]);

  if (!entries.length) return <Dropzone multiple label="Drop files here, or click to choose" hint="Any file. It is hashed on this device." onFiles={add} />;

  const target = normalize(compare);
  const targetAlgo = hexLength[target.length];
  const matches: { entry: Entry; algo: Algo }[] = [];
  if (target)
    for (const e of entries)
      for (const a of algos) if (e.hashes?.[a] === target) matches.push({ entry: e, algo: a });
  const anyDone = entries.some((e) => e.hashes);
  const large = entries.some((e) => e.file.size > LARGE && e.file.size <= HUGE);
  const doneCount = entries.filter((e) => e.hashes || e.error).length;
  const working = doneCount < entries.length;
  const cols: Algo[] = shown === 'all' ? [...algos] : [shown];

  return (
    <div className="stack">
      <Field label="Compare with" hint={target && !targetAlgo ? 'This does not look like a SHA-1, SHA-256, SHA-384 or SHA-512 hash.' : 'Paste the checksum from the download page.'}>
        <input className="input code" value={compare} spellCheck={false} placeholder="e.g. 9f86d081884c7d65…" onChange={(e) => setCompare(e.target.value)} />
      </Field>
      {target && anyDone && (
        matches.length ? (
          <p className="hash-result ok">
            Match: {matches.map((m) => `${m.algo} of ${m.entry.file.name}`).join(', ')}
          </p>
        ) : (
          <p className="hash-result bad">No match{targetAlgo ? ` for any ${targetAlgo} hash below` : ''}.</p>
        )
      )}

      {large && <Notice>Large files are read fully into memory to hash them. On phones or low-memory devices the tab may run out of memory.</Notice>}
      {working && <Progress value={(doneCount + 0.5) / entries.length} label={`Hashing ${doneCount + 1} of ${entries.length}`} />}

      <Segmented
        label="Algorithm"
        value={shown}
        onChange={setShown}
        options={[{ value: 'all', label: 'All' }, ...algos.map((a) => ({ value: a, label: a }))]}
      />

      <div className="stack tight">
        {entries.map((e) => (
          <div key={e.id} className="hash-file">
            <div className="hash-head">
              <b className="zpath">{e.file.name}</b>
              <span className="zsize">{formatBytes(e.file.size)}</span>
              <button className="linkish" onClick={() => setEntries((cur) => cur.filter((x) => x.id !== e.id))}>
                Remove
              </button>
            </div>
            {e.error ? (
              <p className="error">{e.error}</p>
            ) : (
              <table className="table plain">
                <tbody>
                  {cols.map((a) => {
                    const h = e.hashes?.[a];
                    const hit = !!h && h === target;
                    return (
                      <tr key={a} className={hit ? 'hash-hit' : undefined}>
                        <th scope="row" className="hash-algo">{a}</th>
                        <td className="hash-value">{h ?? '…'}</td>
                        <td className="hash-copy">{h && <CopyButton text={h} className="btn ghost sm" />}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        ))}
      </div>

      <Dropzone multiple compact label="Add more files" onFiles={add} />
      <Actions>
        <button className="btn ghost" onClick={() => { setEntries([]); setCompare(''); }}>
          Start over
        </button>
      </Actions>
    </div>
  );
}

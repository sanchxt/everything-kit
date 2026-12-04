import { useEffect, useMemo, useRef, useState } from 'react';
import { Actions, Busy, Dropzone, Field, Notice, Segmented, Stat, Stats, downloadBlob, formatBytes } from '../../components/ui';
import { baseName, extOf } from '../../lib/files';
import { safeMtime, storedExts } from '../../lib/zip';
import '../../styles/files.css';

interface Item {
  id: number;
  file: File;
  path: string;
}

type Level = 0 | 6 | 9;

let nextId = 1;

function addUnique(items: Item[], files: File[], useRelative: boolean) {
  const taken = new Set(items.map((i) => i.path.toLowerCase()));
  const added: Item[] = [];
  for (const file of files) {
    const raw = (useRelative && file.webkitRelativePath) || file.name;
    const clean = raw.replace(/\\/g, '/').replace(/^\/+/, '');
    let path = clean;
    let n = 2;
    while (taken.has(path.toLowerCase())) {
      const dot = clean.lastIndexOf('.');
      const slash = clean.lastIndexOf('/');
      path = dot > slash + 1 ? `${clean.slice(0, dot)} (${n})${clean.slice(dot)}` : `${clean} (${n})`;
      n++;
    }
    taken.add(path.toLowerCase());
    added.push({ id: nextId++, file, path });
  }
  return [...items, ...added];
}

export default function ZipCreator() {
  const [items, setItems] = useState<Item[]>([]);
  const [level, setLevel] = useState<Level>(6);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<Blob | null>(null);
  const [error, setError] = useState('');
  const folder = useRef<HTMLInputElement>(null);

  useEffect(() => {
    folder.current?.setAttribute('webkitdirectory', '');
    folder.current?.setAttribute('directory', '');
  });

  useEffect(() => {
    setOut(null);
    setError('');
  }, [items, level]);

  const addFiles = (files: File[], relative = false) => {
    if (!files.length) return;
    setItems((cur) => addUnique(cur, files, relative));
    if (!name) {
      const top = relative && files[0].webkitRelativePath ? files[0].webkitRelativePath.split('/')[0] : files.length === 1 ? baseName(files[0].name) : 'archive';
      setName(top || 'archive');
    }
  };

  const total = useMemo(() => items.reduce((s, i) => s + i.file.size, 0), [items]);

  const create = async () => {
    setBusy(true);
    setError('');
    try {
      const { zip } = await import('fflate');
      const data: Record<string, [Uint8Array, { level: Level; mtime: Date }]> = {};
      for (const item of items) {
        const bytes = new Uint8Array(await item.file.arrayBuffer());
        const lvl: Level = level !== 0 && storedExts.has(extOf(item.path)) ? 0 : level;
        data[item.path] = [bytes, { level: lvl, mtime: safeMtime(item.file.lastModified) }];
      }
      const result = await new Promise<Uint8Array>((resolve, reject) => zip(data, (err, res) => (err ? reject(err) : resolve(res))));
      setOut(new Blob([result as BlobPart], { type: 'application/zip' }));
    } catch {
      setError('Could not create the ZIP. The files may be too large for this browser to hold in memory.');
    } finally {
      setBusy(false);
    }
  };

  const folderInput = (
    <input
      ref={folder}
      type="file"
      multiple
      hidden
      onChange={(e) => {
        addFiles(Array.from(e.target.files ?? []), true);
        e.target.value = '';
      }}
    />
  );

  if (!items.length)
    return (
      <div className="stack tight">
        <Dropzone multiple label="Drop files here, or click to choose" hint="Any files. Nothing leaves this device." onFiles={(f) => addFiles(f)} />
        <Actions>
          <button className="btn ghost" onClick={() => folder.current?.click()}>
            Add a folder
          </button>
        </Actions>
        {folderInput}
      </div>
    );

  const fileName = `${(name.trim() || 'archive').replace(/\.zip$/i, '').replace(/[\\/:*?"<>|]+/g, '-')}.zip`;

  return (
    <div className="stack">
      <div className="split">
        <div className="stack tight">
          <div className="scroll-x zlist">
            <table className="table">
              <thead>
                <tr>
                  <th>Path</th>
                  <th>Size</th>
                  <th>
                    <span className="sr">Remove</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td className="zpath">{item.path}</td>
                    <td className="zsize">{formatBytes(item.file.size)}</td>
                    <td>
                      <button className="btn ghost sm" aria-label={`Remove ${item.path}`} onClick={() => setItems((cur) => cur.filter((i) => i.id !== item.id))}>
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Dropzone multiple compact label="Add more files" onFiles={(f) => addFiles(f)} />
          <Actions>
            <button className="btn ghost sm" onClick={() => folder.current?.click()}>
              Add a folder
            </button>
            {folderInput}
          </Actions>
        </div>
        <div className="stack">
          <Field label="Archive name">
            <input className="input" value={name} placeholder="archive" onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Compression" hint="Photos, videos and other already-compressed files are stored as they are.">
            <Segmented
              label="Compression"
              value={level}
              onChange={setLevel}
              options={[
                { value: 0, label: 'Store' },
                { value: 6, label: 'Normal' },
                { value: 9, label: 'Max' },
              ]}
            />
          </Field>
          <Stats>
            <Stat label="Files" value={items.length} />
            <Stat label="Total" value={formatBytes(total)} />
            <Stat label="ZIP" value={out ? formatBytes(out.size) : '…'} />
          </Stats>
        </div>
      </div>

      {busy && <Busy>Building the ZIP…</Busy>}
      {error && <Notice tone="error">{error}</Notice>}

      <Actions>
        {out ? (
          <button className="btn" onClick={() => downloadBlob(out, fileName)}>
            Download {fileName}
          </button>
        ) : (
          <button className="btn" disabled={busy} onClick={create}>
            Create ZIP
          </button>
        )}
        <button
          className="btn ghost"
          disabled={busy}
          onClick={() => {
            setItems([]);
            setName('');
          }}
        >
          Start over
        </button>
      </Actions>
    </div>
  );
}

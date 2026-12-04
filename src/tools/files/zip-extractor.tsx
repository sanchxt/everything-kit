import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Actions, Busy, Dropzone, Notice, Segmented, Stat, Stats, downloadBlob, formatBytes, useObjectUrl } from '../../components/ui';
import { baseName, extOf } from '../../lib/files';
import { bytesReader, readZipDirectory, safeMtime, storedExts, type ZipEntry } from '../../lib/zip';
import '../../styles/files.css';

interface Row extends ZipEntry {
  index: number;
  usable: boolean;
}

interface Folder {
  name: string;
  path: string;
  folders: Map<string, Folder>;
  files: Row[];
}

const imageTypes: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp', ico: 'image/x-icon', svg: 'image/svg+xml',
};
const textExts = new Set([
  'txt', 'md', 'markdown', 'csv', 'tsv', 'json', 'xml', 'html', 'htm', 'css', 'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'py', 'rb', 'go', 'rs', 'java', 'kt', 'c', 'h', 'cpp', 'hpp', 'cs',
  'php', 'sh', 'bat', 'ps1', 'yml', 'yaml', 'toml', 'ini', 'cfg', 'conf', 'log', 'sql', 'svg', 'env', 'gitignore', 'lock', 'properties', 'srt', 'vtt', 'tex', 'rst',
]);
const supported = new Set([0, 8]);
const leaf = (path: string) => path.replace(/\/$/, '').split('/').pop() || path;
const PREVIEW_TEXT = 200_000;

function buildTree(rows: Row[]) {
  const root: Folder = { name: '', path: '', folders: new Map(), files: [] };
  for (const row of rows) {
    const parts = row.name.split('/').filter(Boolean);
    let node = root;
    const dirParts = row.dir ? parts : parts.slice(0, -1);
    let path = '';
    for (const part of dirParts) {
      path += `${part}/`;
      let next = node.folders.get(part);
      if (!next) {
        next = { name: part, path, folders: new Map(), files: [] };
        node.folders.set(part, next);
      }
      node = next;
    }
    if (!row.dir) node.files.push(row);
  }
  return root;
}

function filesUnder(folder: Folder): Row[] {
  return [...folder.files, ...[...folder.folders.values()].flatMap(filesUnder)];
}

function looksLikeText(bytes: Uint8Array) {
  const head = bytes.subarray(0, 4096);
  if (head.includes(0)) return false;
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(head.length < bytes.length ? head.subarray(0, Math.max(0, head.length - 4)) : head);
    return true;
  } catch {
    return false;
  }
}

async function extract(bytes: Uint8Array, wanted: Set<number>): Promise<Map<number, Uint8Array>> {
  const { unzip } = await import('fflate');
  const names = new Map<number, string>();
  let i = 0;
  const res = await new Promise<Record<string, Uint8Array>>((resolve, reject) =>
    unzip(
      bytes,
      {
        filter: (f) => {
          const idx = i++;
          if (!wanted.has(idx)) return false;
          names.set(idx, f.name);
          return true;
        },
      },
      (err, data) => (err ? reject(err) : resolve(data)),
    ),
  );
  return new Map([...names].map(([idx, name]) => [idx, res[name]]));
}

function Preview({ row, data }: { row: Row; data: Uint8Array }) {
  const ext = extOf(row.name);
  const blob = useMemo(() => (imageTypes[ext] ? new Blob([data as BlobPart], { type: imageTypes[ext] }) : null), [data, ext]);
  const url = useObjectUrl(blob);
  if (blob) return <div className="preview">{url && <img src={url} alt={leaf(row.name)} />}</div>;
  if (textExts.has(ext) || looksLikeText(data)) {
    const text = new TextDecoder().decode(data.subarray(0, PREVIEW_TEXT));
    return (
      <div className="stack tight">
        <pre className="code-view">{text}</pre>
        {data.length > PREVIEW_TEXT && <p className="small muted">Showing the first {formatBytes(PREVIEW_TEXT)}.</p>}
      </div>
    );
  }
  return <Notice>No preview for this type of file. Save it to open it.</Notice>;
}

export default function ZipExtractor() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [view, setView] = useState<'tree' | 'list'>('tree');
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [active, setActive] = useState<{ row: Row; data: Uint8Array } | null>(null);
  const [busy, setBusy] = useState('');
  const token = useRef(0);

  useEffect(() => {
    if (!file) return;
    let stale = false;
    setLoading(true);
    setError('');
    setRows([]);
    setActive(null);
    file
      .arrayBuffer()
      .then(async (buf) => {
        const data = new Uint8Array(buf);
        const entries = await readZipDirectory(bytesReader(data), data.length);
        if (stale) return;
        const list = entries.map((e, index) => ({ ...e, index, usable: !e.encrypted && supported.has(e.method) }));
        const files = list.filter((r) => !r.dir);
        if (files.length && files.every((r) => r.encrypted)) setError('This ZIP is password-protected. Encrypted ZIPs cannot be opened here.');
        setBytes(data);
        setRows(list);
        setSelected(new Set(files.filter((r) => r.usable).map((r) => r.index)));
        setView(files.length > 400 ? 'list' : 'tree');
      })
      .catch(() => !stale && setError('This file is not a ZIP archive, or it is damaged.'))
      .finally(() => !stale && setLoading(false));
    return () => {
      stale = true;
    };
  }, [file]);

  const files = useMemo(() => rows.filter((r) => !r.dir), [rows]);
  const tree = useMemo(() => buildTree(rows), [rows]);
  const base = file ? baseName(file.name) : 'archive';
  const encryptedCount = files.filter((r) => r.encrypted).length;
  const unsupportedCount = files.filter((r) => !r.encrypted && !r.usable).length;
  const totalSize = files.reduce((s, r) => s + r.size, 0);

  const open = async (row: Row) => {
    if (!bytes || !row.usable) return;
    const t = ++token.current;
    setBusy('Opening…');
    try {
      const data = (await extract(bytes, new Set([row.index]))).get(row.index);
      if (t !== token.current) return;
      if (!data) throw new Error('missing');
      setActive({ row, data });
      setError('');
    } catch {
      if (t === token.current) setError(`Could not extract ${leaf(row.name)}. The archive may be damaged.`);
    } finally {
      if (t === token.current) setBusy('');
    }
  };

  const save = async (row: Row) => {
    if (!bytes) return;
    const data = active?.row.index === row.index ? active.data : (await extract(bytes, new Set([row.index])).catch(() => null))?.get(row.index);
    if (!data) return setError(`Could not extract ${leaf(row.name)}. The archive may be damaged.`);
    downloadBlob(new Blob([data as BlobPart]), leaf(row.name));
  };

  const saveSelectedZip = async () => {
    if (!bytes) return;
    setBusy('Building the ZIP…');
    setError('');
    try {
      const got = await extract(bytes, selected);
      const { zip } = await import('fflate');
      const input: Record<string, [Uint8Array, { level: 0 | 6; mtime: Date }]> = {};
      for (const row of files) {
        const data = got.get(row.index);
        if (data) input[row.name] = [data, { level: storedExts.has(extOf(row.name)) ? 0 : 6, mtime: safeMtime(row.modified?.getTime() ?? 0) }];
      }
      const out = await new Promise<Uint8Array>((resolve, reject) => zip(input, (err, res) => (err ? reject(err) : resolve(res))));
      downloadBlob(new Blob([out as BlobPart], { type: 'application/zip' }), `${base}-selected.zip`);
    } catch {
      setError('Could not build the ZIP. The archive may be damaged.');
    } finally {
      setBusy('');
    }
  };

  const saveEach = async (list: Row[]) => {
    if (!bytes) return;
    setBusy('Extracting…');
    setError('');
    try {
      const got = await extract(bytes, new Set(list.map((r) => r.index)));
      for (const row of list) {
        const data = got.get(row.index);
        if (!data) continue;
        downloadBlob(new Blob([data as BlobPart]), leaf(row.name));
        await new Promise((r) => setTimeout(r, 250));
      }
    } catch {
      setError('Could not extract the files. The archive may be damaged.');
    } finally {
      setBusy('');
    }
  };

  const toggle = (indices: number[], on: boolean) =>
    setSelected((cur) => {
      const next = new Set(cur);
      indices.forEach((i) => (on ? next.add(i) : next.delete(i)));
      return next;
    });

  const reset = () => {
    setFile(null);
    setBytes(null);
    setRows([]);
    setActive(null);
    setError('');
  };

  if (!file)
    return <Dropzone accept="application/zip,application/x-zip-compressed,.zip" label="Drop a ZIP here, or click to choose" hint="The archive is opened on this device" onFiles={(f) => setFile(f[0])} />;

  if (loading || !rows.length)
    return (
      <div className="stack">
        {loading && <Busy>Reading the archive…</Busy>}
        {error && <Notice tone="error">{error}</Notice>}
        {!loading && !error && <Notice>This ZIP is empty.</Notice>}
        <Actions>
          <button className="btn ghost" onClick={reset}>
            Choose another file
          </button>
        </Actions>
      </div>
    );

  const usableFiles = files.filter((r) => r.usable);
  const chosen = usableFiles.filter((r) => selected.has(r.index));
  const MAX_EACH = 100;

  const fileRow = (row: Row, label: ReactNode) => (
    <div key={row.index} className={`zrow${active?.row.index === row.index ? ' on' : ''}`}>
      <input type="checkbox" aria-label={`Select ${row.name}`} disabled={!row.usable} checked={selected.has(row.index)} onChange={(e) => toggle([row.index], e.target.checked)} />
      <button type="button" className="zname" disabled={!row.usable} onClick={() => open(row)} title={row.name}>
        {label}
      </button>
      <span className="zsize">{row.encrypted ? 'encrypted' : row.usable ? formatBytes(row.size) : 'unsupported'}</span>
      <button type="button" className="btn ghost sm" disabled={!row.usable} onClick={() => save(row)}>
        Save
      </button>
    </div>
  );

  const folderNode = (folder: Folder, depth: number): ReactNode => {
    const inside = filesUnder(folder).filter((r) => r.usable);
    const on = inside.filter((r) => selected.has(r.index)).length;
    return (
      <details key={folder.path} className="zfolder" open={depth < 1 || files.length <= 200}>
        <summary>
          <input
            type="checkbox"
            aria-label={`Select folder ${folder.path}`}
            disabled={!inside.length}
            checked={inside.length > 0 && on === inside.length}
            ref={(el) => {
              if (el) el.indeterminate = on > 0 && on < inside.length;
            }}
            onChange={(e) => toggle(inside.map((r) => r.index), e.target.checked)}
            onClick={(e) => e.stopPropagation()}
          />
          <span className="zname">{folder.name}/</span>
          <span className="zsize">{inside.length} files</span>
        </summary>
        <div className="zchildren">{children(folder, depth + 1)}</div>
      </details>
    );
  };

  const children = (folder: Folder, depth: number): ReactNode => (
    <>
      {[...folder.folders.values()].sort((a, b) => a.name.localeCompare(b.name)).map((f) => folderNode(f, depth))}
      {folder.files.slice().sort((a, b) => a.name.localeCompare(b.name)).map((r) => fileRow(r, leaf(r.name)))}
    </>
  );

  const LIST_CAP = 3000;

  return (
    <div className="stack">
      <Stats>
        <Stat label="Files" value={files.length} />
        <Stat label="Unpacked" value={formatBytes(totalSize)} />
        <Stat label="ZIP" value={formatBytes(file.size)} />
        <Stat label="Selected" value={chosen.length} />
      </Stats>
      {encryptedCount > 0 && encryptedCount < files.length && <Notice>{encryptedCount} encrypted files cannot be opened here. The rest are fine.</Notice>}
      {unsupportedCount > 0 && <Notice>{unsupportedCount} files use a compression method this tool cannot read.</Notice>}
      {error && <Notice tone="error">{error}</Notice>}

      <div className="row">
        <Segmented
          label="View"
          value={view}
          onChange={setView}
          options={[
            { value: 'tree', label: 'Folders' },
            { value: 'list', label: 'Flat list' },
          ]}
        />
        <Actions>
          <button className="linkish" onClick={() => setSelected(new Set(usableFiles.map((r) => r.index)))}>
            Select all
          </button>
          <button className="linkish" onClick={() => setSelected(new Set())}>
            Select none
          </button>
        </Actions>
      </div>

      <div className="split">
        <div className="ztree" role="group" aria-label="Files in the archive">
          {view === 'tree'
            ? children(tree, 0)
            : files.slice(0, LIST_CAP).map((r) => fileRow(r, r.name))}
          {view === 'list' && files.length > LIST_CAP && <p className="small muted">Showing the first {LIST_CAP} of {files.length} files. Use Folders view to see the rest.</p>}
        </div>
        <div className="stack tight">
          {active ? (
            <>
              <div className="row">
                <b className="zpath">{active.row.name}</b>
                <span className="small muted">
                  {formatBytes(active.data.length)}
                  {active.row.modified ? ` · ${active.row.modified.toLocaleString()}` : ''}
                </span>
              </div>
              <Preview row={active.row} data={active.data} />
            </>
          ) : (
            <p className="small muted">Click a file name to preview it. Text files and images show here.</p>
          )}
        </div>
      </div>

      {busy && <Busy>{busy}</Busy>}

      <Actions>
        <button className="btn" disabled={!!busy || !chosen.length} onClick={saveSelectedZip}>
          Download selected as ZIP
        </button>
        <button
          className="btn ghost"
          disabled={!!busy || !chosen.length || chosen.length > MAX_EACH}
          title={chosen.length > MAX_EACH ? `Up to ${MAX_EACH} files at a time` : undefined}
          onClick={() => saveEach(chosen)}
        >
          Save selected as separate files
        </button>
        <button className="btn ghost" disabled={!!busy} onClick={reset}>
          Choose another file
        </button>
      </Actions>
      {chosen.length > 1 && <p className="small muted">Saving separate files: your browser may ask to allow several downloads.{chosen.length > MAX_EACH ? ` Select ${MAX_EACH} or fewer files, or download them as a ZIP.` : ''}</p>}
    </div>
  );
}

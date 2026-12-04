import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { categories, toolsForFiles } from '../registry';
import { setHandoff } from '../lib/storage';
import { formatBytes } from './ui';

export default function DropAny() {
  const [files, setFiles] = useState<File[]>([]);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA)$/.test(target.tagName)) return;
      const list = Array.from(e.clipboardData?.files ?? []);
      if (list.length) setFiles(list);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  const open = (slug: string) => {
    setHandoff(files);
    navigate(`/tools/${slug}`);
  };

  if (files.length) {
    const matches = toolsForFiles(files);
    const total = files.reduce((n, f) => n + f.size, 0);
    return (
      <div className="suggest">
        <div className="suggest-head">
          <b>{files.length === 1 ? files[0].name : `${files.length} files`}</b>
          <span className="mono small muted">{formatBytes(total)}</span>
        </div>
        <span className="small muted">{matches.length ? 'Open it in:' : 'No tool takes this file type yet.'}</span>
        <ul>
          {matches.map((t) => (
            <li key={t.slug}>
              <button type="button" onClick={() => open(t.slug)}>
                {t.name}
                <span>{categories.find((c) => c.id === t.category)?.name}</span>
              </button>
            </li>
          ))}
        </ul>
        <div>
          <button type="button" className="linkish" onClick={() => setFiles([])}>
            Choose a different file
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`drop-any${over ? ' over' : ''}`}
      role="button"
      tabIndex={0}
      onClick={() => input.current?.click()}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && input.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const list = Array.from(e.dataTransfer.files);
        if (list.length) setFiles(list);
      }}
    >
      <span className="eyebrow">
        <span className="dot" /> Start with a file
      </span>
      <span className="big">Drop any file here and pick what to do with it.</span>
      <span className="sub">Or click to choose, or paste with Ctrl V. It stays on this device.</span>
      <span className="types">
        <span>PDF</span>
        <span>JPG</span>
        <span>PNG</span>
        <span>MP4</span>
        <span>MP3</span>
        <span>ZIP</span>
        <span>CSV</span>
        <span>JSON</span>
        <span>Any file</span>
      </span>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          const list = Array.from(e.target.files ?? []);
          if (list.length) setFiles(list);
          e.target.value = '';
        }}
      />
    </div>
  );
}

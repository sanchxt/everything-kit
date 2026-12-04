import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { categories, featuredFor, resolveSlugs, searchTools } from '../registry';
import { useRecent } from '../lib/storage';
import { site } from '../site.config';

const catName = (id: string) => categories.find((c) => c.id === id)?.name ?? id;

export default function Palette({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const recent = useRecent();
  const navigate = useNavigate();
  const list = useRef<HTMLUListElement>(null);

  const results = useMemo(() => {
    if (q.trim()) return searchTools(q).slice(0, 40);
    const r = resolveSlugs(recent);
    const f = featuredFor(site.defaultAudience).filter((t) => !recent.includes(t.slug));
    return [...r, ...f].slice(0, 12);
  }, [q, recent]);

  useEffect(() => setSel(0), [q]);
  useEffect(() => {
    list.current?.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
  }, [sel]);

  return (
    <div className="palette-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="palette" role="dialog" aria-label="Find a tool">
        <input
          autoFocus
          value={q}
          placeholder="Find a tool"
          aria-label="Find a tool"
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose();
            else if (e.key === 'ArrowDown') {
              e.preventDefault();
              setSel((s) => Math.min(results.length - 1, s + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setSel((s) => Math.max(0, s - 1));
            } else if (e.key === 'Enter' && results[sel]) {
              navigate(`/tools/${results[sel].slug}`);
              onClose();
            }
          }}
        />
        {results.length ? (
          <ul ref={list}>
            {results.map((t, i) => (
              <li key={t.slug} className={i === sel ? 'sel' : ''} onMouseEnter={() => setSel(i)}>
                <Link to={`/tools/${t.slug}`} onClick={onClose}>
                  <span>{t.name}</span>
                  <span className="d">{t.description}</span>
                  <span className="c">{catName(t.category)}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="none">No tool matches “{q}”.</p>
        )}
        <div className="foot">
          <span>
            <kbd>↑</kbd> <kbd>↓</kbd> move
          </span>
          <span>
            <kbd>Enter</kbd> open
          </span>
          <span>
            <kbd>Esc</kbd> close
          </span>
        </div>
      </div>
    </div>
  );
}

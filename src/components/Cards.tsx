import { Link } from 'react-router-dom';
import type { ToolMeta } from '../registry/types';
import { categories } from '../registry';

export function ToolCard({ tool, showCategory }: { tool: ToolMeta; showCategory?: boolean }) {
  return (
    <Link to={`/tools/${tool.slug}`} className="card">
      <h3>{tool.name}</h3>
      <p>{tool.description}</p>
      {showCategory && <span className="tag">{categories.find((c) => c.id === tool.category)?.name}</span>}
      <span className="arrow" aria-hidden>
        ↗
      </span>
    </Link>
  );
}

export function ToolSection({
  id,
  num,
  title,
  blurb,
  list,
  limit,
  moreTo,
  showCategory,
}: {
  id?: string;
  num: string;
  title: string;
  blurb?: string;
  list: ToolMeta[];
  limit?: number;
  moreTo?: string;
  showCategory?: boolean;
}) {
  if (!list.length) return null;
  const shown = limit ? list.slice(0, limit) : list;
  return (
    <section className="section" id={id}>
      <div className="section-head">
        <span className="num">{num}</span>
        <h2>{title}</h2>
        {blurb && <span className="blurb">{blurb}</span>}
        <span className="count">{list.length} tools</span>
      </div>
      <div className="grid">
        {shown.map((t) => (
          <ToolCard key={t.slug} tool={t} showCategory={showCategory} />
        ))}
      </div>
      {moreTo && shown.length < list.length && (
        <Link to={moreTo} className="more">
          All {list.length} {title.toLowerCase()} tools →
        </Link>
      )}
    </section>
  );
}

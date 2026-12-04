import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { site } from '../site.config';
import { getCategory, getTool, relatedTo } from '../registry';
import ToolHost from '../components/ToolHost';
import { ToolSection } from '../components/Cards';
import { pushRecent, togglePinned, usePinned } from '../lib/storage';
import NotFound from './NotFound';

export default function ToolPage() {
  const { slug = '' } = useParams();
  const tool = getTool(slug);
  const pinned = usePinned().includes(slug);

  useEffect(() => {
    if (!tool) return;
    document.title = `${tool.name}: free, no upload | ${site.name}`;
    document.querySelector('meta[name="description"]')?.setAttribute('content', tool.description);
    pushRecent(tool.slug);
  }, [tool]);

  if (!tool) return <NotFound />;
  const category = getCategory(tool.category);

  return (
    <div className="wrap">
      <div className="crumbs">
        <Link to="/">All tools</Link>
        <span>/</span>
        <Link to={`/c/${tool.category}`}>{category?.name}</Link>
      </div>
      <div className="tool-head">
        <div>
          <h1>{tool.name}</h1>
          <p>{tool.description}</p>
        </div>
        <button className={`pin${pinned ? ' on' : ''}`} onClick={() => togglePinned(tool.slug)} aria-pressed={pinned}>
          {pinned ? 'Pinned' : 'Pin to home'}
        </button>
      </div>
      <div className="tool">
        <ToolHost key={tool.slug} tool={tool} />
      </div>
      <p className="local-note">
        <span className="dot" /> Runs in this tab. Nothing is uploaded.
      </p>
      <ToolSection num="→" title={`More ${category?.name ?? ''} tools`} list={relatedTo(tool)} />
    </div>
  );
}

import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { site } from '../site.config';
import { getCategory, toolsInCategory } from '../registry';
import { ToolCard } from '../components/Cards';
import NotFound from './NotFound';

export default function CategoryPage() {
  const { category = '' } = useParams();
  const cat = getCategory(category);

  useEffect(() => {
    if (cat) document.title = `${cat.name} tools | ${site.name}`;
  }, [cat]);

  if (!cat) return <NotFound />;
  const list = toolsInCategory(cat.id);

  return (
    <div className="wrap">
      <div className="crumbs">
        <Link to="/">All tools</Link>
        <span>/</span>
        <span>{cat.name}</span>
      </div>
      <div className="hero solo" style={{ paddingTop: 24 }}>
        <div>
          <h1>{cat.name} tools</h1>
          <p className="lede">{cat.blurb}</p>
        </div>
      </div>
      <section className="section" style={{ paddingTop: 24 }}>
        <div className="section-head">
          <span className="num">{String(list.length).padStart(2, '0')}</span>
          <h2>Every {cat.name.toLowerCase()} tool</h2>
        </div>
        <div className="grid">
          {list.map((t) => (
            <ToolCard key={t.slug} tool={t} />
          ))}
        </div>
      </section>
    </div>
  );
}

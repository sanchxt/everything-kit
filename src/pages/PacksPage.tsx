import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { site } from '../site.config';
import { audiences, toolsForAudience } from '../registry';

export default function PacksPage() {
  useEffect(() => {
    document.title = `Tool packs | ${site.name}`;
  }, []);

  return (
    <div className="wrap">
      <div className="hero solo">
        <div>
          <div className="eyebrow">
            <span className="dot" /> Packs
          </div>
          <h1>The same tools, picked for what you do.</h1>
          <p className="lede">Each pack is a front page with the tools that matter for one kind of work. Bookmark the one that fits.</p>
        </div>
      </div>
      <div className="packs">
        {audiences
          .filter((a) => a.id !== 'everyone')
          .map((a) => (
            <Link key={a.id} to={`/for/${a.id}`} className="pack">
              <span className="n">{toolsForAudience(a.id).length} tools</span>
              <h3>For {a.name.toLowerCase()}</h3>
              <p>{a.blurb}</p>
            </Link>
          ))}
      </div>
    </div>
  );
}

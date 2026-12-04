import { useEffect, useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { site } from '../site.config';
import { categories, featuredFor, getAudience, resolveSlugs, toolsForAudience, toolsInCategory } from '../registry';
import type { AudienceId } from '../registry/types';
import { ToolSection } from '../components/Cards';
import DropAny from '../components/DropAny';
import { clearRecent, usePinned, useRecent } from '../lib/storage';
import NotFound from './NotFound';

export default function PackPage() {
  const params = useParams();
  const id = (params.audience ?? site.defaultAudience) as AudienceId;
  const audience = getAudience(id);
  const isHome = !params.audience;
  const recent = resolveSlugs(useRecent());
  const pinned = resolveSlugs(usePinned());

  useEffect(() => {
    document.title = audience ? (isHome ? `${site.name}: ${site.tagline}` : `${audience.title} | ${site.name}`) : site.name;
  }, [audience, isHome]);

  const all = useMemo(() => toolsForAudience(id), [id]);
  if (!audience) return <NotFound />;

  const used = categories.filter((c) => toolsInCategory(c.id, all).length);
  const featured = featuredFor(id);

  return (
    <div className="wrap">
      <div className="hero">
        <div>
          <div className="eyebrow">
            <span className="dot" /> {audience.id === 'everyone' ? 'Free · open source · no sign-up' : `For ${audience.name.toLowerCase()}`}
          </div>
          <h1>{audience.title}</h1>
          <p className="lede">{audience.blurb}</p>
          <div className="facts">
            <span>
              <b>{all.length}</b> tools
            </span>
            <span>
              <b>0</b> uploads
            </span>
            <span>
              <b>0</b> accounts
            </span>
            <span>
              <b>0</b> trackers
            </span>
          </div>
        </div>
        <DropAny />
      </div>

      {(pinned.length > 0 || recent.length > 0) && (
        <div className="strip">
          {pinned.length > 0 && <span className="strip-label">Pinned</span>}
          {pinned.map((t) => (
            <Link key={t.slug} to={`/tools/${t.slug}`} className="chip on">
              {t.name}
            </Link>
          ))}
          {recent.length > 0 && <span className="strip-label">Recent</span>}
          {recent
            .filter((t) => !pinned.includes(t))
            .slice(0, 8)
            .map((t) => (
              <Link key={t.slug} to={`/tools/${t.slug}`} className="chip">
                {t.name}
              </Link>
            ))}
          {recent.length > 0 && (
            <button className="linkish" onClick={clearRecent}>
              Clear
            </button>
          )}
        </div>
      )}

      <nav className="cat-index" aria-label="Categories">
        {used.map((c) => (
          <a key={c.id} href={`#${c.id}`}>
            {c.name}
            <span>{toolsInCategory(c.id, all).length}</span>
          </a>
        ))}
      </nav>

      <ToolSection num="00" title="Most used" list={featured} showCategory />
      {used.map((c, i) => (
        <ToolSection
          key={c.id}
          id={c.id}
          num={String(i + 1).padStart(2, '0')}
          title={c.name}
          blurb={c.blurb}
          list={toolsInCategory(c.id, all)}
          limit={isHome ? 9 : undefined}
          moreTo={`/c/${c.id}`}
        />
      ))}
    </div>
  );
}

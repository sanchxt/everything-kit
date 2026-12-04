import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { site } from '../site.config';
import { audiences, categories, toolsInCategory, tools } from '../registry';
import Palette from './Palette';

const Sun = () => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
    <circle cx="8" cy="8" r="3" />
    <path d="M8 1v1.5M8 13.5V15M1 8h1.5M13.5 8H15M3 3l1 1M12 12l1 1M3 13l1-1M12 4l1-1" />
  </svg>
);
const Menu = ({ open }: { open: boolean }) => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
    {open ? <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" /> : <path d="M2 4.5h12M2 8h12M2 11.5h12" />}
  </svg>
);
const Moon = () => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
    <path d="M13.5 9.5A6 6 0 0 1 6.5 2.5a6 6 0 1 0 7 7z" />
  </svg>
);

export default function Layout() {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme ?? 'light');
  const [finding, setFinding] = useState(false);
  const [menu, setMenu] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('theme', theme);
  }, [theme]);

  useEffect(() => {
    window.scrollTo(0, 0);
    setFinding(false);
    setMenu(false);
  }, [pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
      if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') || (e.key === '/' && !typing)) {
        e.preventDefault();
        setFinding(true);
      }
      if (e.key === 'Escape') setMenu(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const packs = audiences.filter((a) => a.id !== 'everyone' && a.id !== site.defaultAudience);
  const usedCats = categories.filter((c) => toolsInCategory(c.id).length);

  return (
    <>
      <header className="header">
        <div className="wrap">
          <Link to="/" className="brand" aria-label={`${site.name} home`}>
            <span className="brand-mark" />
            <span className="full">
              everything<i>/</i>kit
            </span>
          </Link>
          <button className="finder" onClick={() => setFinding(true)} aria-label="Find a tool">
            <span>Find a tool</span>
            <kbd>Ctrl K</kbd>
          </button>
          <nav className="nav" aria-label="Audiences">
            {packs.slice(0, 5).map((a) => (
              <NavLink key={a.id} to={`/for/${a.id}`}>
                {a.name}
              </NavLink>
            ))}
            <NavLink to="/for" end>
              All packs
            </NavLink>
          </nav>
          <button className="icon-btn menu-btn" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-controls="site-menu" aria-label={menu ? 'Close menu' : 'Open menu'}>
            <Menu open={menu} />
          </button>
          <button className="icon-btn" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? 'Use light theme' : 'Use dark theme'}>
            {theme === 'dark' ? <Sun /> : <Moon />}
          </button>
        </div>
        {menu && (
          <div className="site-menu" id="site-menu">
            <div className="wrap">
              <div>
                <h4>Packs</h4>
                <ul>
                  {audiences
                    .filter((a) => a.id !== 'everyone')
                    .map((a) => (
                      <li key={a.id}>
                        <NavLink to={`/for/${a.id}`}>{a.name}</NavLink>
                      </li>
                    ))}
                  <li>
                    <NavLink to="/for" end>
                      All packs
                    </NavLink>
                  </li>
                </ul>
              </div>
              <div>
                <h4>Tools</h4>
                <ul>
                  {usedCats.map((c) => (
                    <li key={c.id}>
                      <NavLink to={`/c/${c.id}`}>{c.name}</NavLink>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}
      </header>
      <main>
        <Outlet />
      </main>
      <footer className="footer">
        <div className="wrap">
          <div className="footer-grid">
            <div>
              <Link to="/" className="brand">
                <span className="brand-mark" />
                <span>
                  everything<i>/</i>kit
                </span>
              </Link>
              <p style={{ marginTop: 12, maxWidth: '34ch' }}>
                {tools.length} free tools that run in your browser. No uploads, no accounts, no tracking. Open source.
              </p>
            </div>
            <div>
              <h4>Tools</h4>
              <ul>
                {usedCats.slice(0, 7).map((c) => (
                  <li key={c.id}>
                    <Link to={`/c/${c.id}`}>{c.name}</Link>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h4>More tools</h4>
              <ul>
                {usedCats.slice(7).map((c) => (
                  <li key={c.id}>
                    <Link to={`/c/${c.id}`}>{c.name}</Link>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h4>Packs</h4>
              <ul>
                {audiences
                  .filter((a) => a.id !== 'everyone')
                  .map((a) => (
                    <li key={a.id}>
                      <Link to={`/for/${a.id}`}>For {a.name.toLowerCase()}</Link>
                    </li>
                  ))}
                {site.repoUrl && (
                  <li>
                    <a href={site.repoUrl}>Source code</a>
                  </li>
                )}
              </ul>
            </div>
          </div>
          <div className="fine">
            <span>Files are processed on your device and never uploaded.</span>
            <span>
              {site.repoUrl ? <a href={site.repoUrl}>MIT licence</a> : 'MIT licence'}
              {site.xHandle && (
                <>
                  {' · '}
                  <a href={`https://x.com/${site.xHandle}`}>@{site.xHandle}</a>
                </>
              )}
            </span>
          </div>
        </div>
      </footer>
      {finding && <Palette onClose={() => setFinding(false)} />}
    </>
  );
}

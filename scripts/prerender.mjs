import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dist = join(root, 'dist');
const metaDir = join(root, 'node_modules', '.ek-meta');
const { tools, categories, audiences, site } = await import(pathToFileURL(join(metaDir, 'meta-entry.js')).href);

const base = (process.env.VITE_SITE_URL || site.url || '').replace(/\/$/, '');
const raw = readFileSync(join(dist, 'index.html'), 'utf8');
const template = base ? raw.replace(/content="\/og\.png"/g, `content="${base}/og.png"`) : raw;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function page(path, title, description) {
  const url = base ? `${base}${path}` : path;
  const tags = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(description)}" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(description)}" />`,
    `<meta name="twitter:title" content="${esc(title)}" />`,
    `<meta name="twitter:description" content="${esc(description)}" />`,
    base ? `<meta property="og:url" content="${esc(url)}" />` : '',
    base ? `<link rel="canonical" href="${esc(url)}" />` : '',
  ]
    .filter(Boolean)
    .join('\n    ');
  const html = template
    .replace(/<title>[\s\S]*?<\/title>/, '')
    .replace(/\s*<meta name="description"[^>]*>/, '')
    .replace(/\s*<meta property="og:(title|description|url)"[^>]*>/g, '')
    .replace(/\s*<meta name="twitter:(title|description)"[^>]*>/g, '')
    .replace('</head>', `    ${tags}\n  </head>`);
  const file = path === '/' ? join(dist, 'index.html') : join(dist, path.slice(1), 'index.html');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
  return path;
}

const paths = [page('/', `${site.name}: ${site.tagline}`, site.description)];
for (const t of tools) paths.push(page(`/tools/${t.slug}`, `${t.name}: free, no upload | ${site.name}`, `${t.description} Runs in your browser. Nothing is uploaded.`));
for (const c of categories) if (tools.some((t) => t.category === c.id)) paths.push(page(`/c/${c.id}`, `${c.name} tools | ${site.name}`, c.blurb));
for (const a of audiences) if (a.id !== 'everyone') paths.push(page(`/for/${a.id}`, `${a.title} | ${site.name}`, a.blurb));
paths.push(page('/for', `Tool packs | ${site.name}`, 'The same free tools, picked for students, developers, creators, designers, writers and businesses.'));

writeFileSync(join(dist, '404.html'), template);

if (base) {
  const urls = paths.map((p) => `  <url><loc>${base}${p === '/' ? '/' : p}</loc></url>`).join('\n');
  writeFileSync(join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
  writeFileSync(join(dist, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${base}/sitemap.xml\n`);
} else {
  writeFileSync(join(dist, 'robots.txt'), 'User-agent: *\nAllow: /\n');
}

rmSync(metaDir, { recursive: true, force: true });
console.log(`prerendered ${paths.length} pages${base ? ' and sitemap.xml' : ' (set VITE_SITE_URL for canonical URLs and a sitemap)'}`);

import type { AudienceId, CategoryId, ToolMeta } from './types';
import { categories } from './categories';
import { audiences } from './audiences';
import { matchesAccept } from '../lib/files';

const manifests = import.meta.glob<{ default: ToolMeta[] }>('../tools/*/_manifest.ts', { eager: true });

export const tools: ToolMeta[] = Object.values(manifests).flatMap((m) => m.default);

const bySlug = new Map<string, ToolMeta>();
for (const t of tools) {
  if (bySlug.has(t.slug)) throw new Error(`Duplicate tool slug: ${t.slug}`);
  bySlug.set(t.slug, t);
}

export { categories, audiences };

export const getTool = (slug: string) => bySlug.get(slug);
export const getAudience = (id: string) => audiences.find((a) => a.id === id);
export const getCategory = (id: string) => categories.find((c) => c.id === id);

export const toolsInCategory = (id: CategoryId, list: ToolMeta[] = tools) => list.filter((t) => t.category === id);

export const toolsForAudience = (id: AudienceId) => (id === 'everyone' ? tools : tools.filter((t) => t.audiences.includes(id)));

export const resolveSlugs = (slugs: string[]) => slugs.map((s) => bySlug.get(s)).filter((t): t is ToolMeta => !!t);

export const featuredFor = (id: AudienceId) => resolveSlugs(getAudience(id)?.featured ?? []);

export const relatedTo = (tool: ToolMeta, n = 6) => tools.filter((t) => t.category === tool.category && t.slug !== tool.slug).slice(0, n);

export function toolsForFiles(files: File[]): ToolMeta[] {
  if (!files.length) return [];
  const specific: ToolMeta[] = [];
  const generic: ToolMeta[] = [];
  for (const t of tools) {
    if (!t.accepts) continue;
    const accept = t.accepts.join(',');
    if (!files.every((f) => matchesAccept(f, accept))) continue;
    (t.accepts.includes('*') ? generic : specific).push(t);
  }
  return [...specific, ...generic];
}

export function searchTools(query: string, list: ToolMeta[] = tools): ToolMeta[] {
  const q = query.trim().toLowerCase();
  if (!q) return list;
  const terms = q.split(/\s+/);
  return list
    .map((t) => {
      const name = t.name.toLowerCase();
      const keys = (t.keywords ?? []).join(' ').toLowerCase();
      const hay = `${name} ${t.slug} ${t.description.toLowerCase()} ${keys} ${t.category}`;
      if (!terms.every((w) => hay.includes(w))) return null;
      const score = name.startsWith(q) ? 0 : name.includes(q) ? 1 : keys.includes(q) ? 2 : 3;
      return { t, score };
    })
    .filter((x): x is { t: ToolMeta; score: number } => !!x)
    .sort((a, b) => a.score - b.score)
    .map((x) => x.t);
}

import type { ToolMeta } from '../../registry/types';
import { textTransforms } from '../../engines/data/text-transforms';

export const transformsFor = (category: ToolMeta['category']): ToolMeta[] =>
  textTransforms
    .filter((t) => t.category === category)
    .map((t) => ({
      slug: t.id,
      name: t.name,
      description: t.description,
      category: t.category,
      audiences: t.audiences,
      keywords: t.keywords,
      engine: 'text-transform',
      props: { transform: t.id },
    }));

const manifest: ToolMeta[] = [
  {
    slug: 'word-counter',
    name: 'Word Counter',
    description: 'Count words, characters, sentences and reading time as you type.',
    category: 'text',
    audiences: ['students', 'creators'],
    keywords: ['character count', 'essay length', 'reading time'],
  },
  { slug: 'markdown-preview', name: 'Markdown Preview', description: 'Write Markdown and see it rendered, then copy the HTML.', category: 'text', audiences: ['developers', 'writers'], keywords: ['md viewer', 'markdown to html'], accepts: ['.md', '.markdown', 'text/markdown'] },
  { slug: 'lorem-ipsum', name: 'Lorem Ipsum Generator', description: 'Placeholder paragraphs, sentences or words for layouts.', category: 'text', audiences: ['designers', 'developers', 'writers'], keywords: ['dummy text', 'placeholder text'] },
  ...transformsFor('text'),
];

export default manifest;

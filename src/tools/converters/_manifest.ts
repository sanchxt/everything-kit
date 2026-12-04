import type { ToolMeta } from '../../registry/types';
import { dimensions } from '../../engines/data/units';

const manifest: ToolMeta[] = dimensions.map((d) => ({
  slug: `unit-${d.id}`,
  name: d.name,
  description: d.description,
  category: 'converters',
  audiences: ['students'],
  keywords: d.keywords,
  engine: 'unit-converter',
  props: { dimension: d.id },
}));

export default manifest;

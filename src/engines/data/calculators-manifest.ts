import type { ToolMeta } from '../../registry/types';
import { calculators } from './calculators';

export const calculatorsFor = (category: ToolMeta['category']): ToolMeta[] =>
  calculators
    .filter((c) => c.category === category)
    .map((c) => ({
      slug: c.id,
      name: c.name,
      description: c.description,
      category: c.category,
      audiences: c.audiences,
      keywords: c.keywords,
      engine: 'calculator',
      props: { calculator: c.id },
    }));

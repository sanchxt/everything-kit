import type { ToolMeta } from '../../registry/types';
import { transformsFor } from '../text/_manifest';
import { socialSizes } from '../../engines/data/social-sizes';

const manifest: ToolMeta[] = [
  ...socialSizes.map(
    (x): ToolMeta => ({
      slug: x.id,
      name: x.name,
      description: x.description,
      category: 'social',
      audiences: x.audiences,
      keywords: [x.platform.toLowerCase(), `${x.width}x${x.height}`, ...(x.keywords ?? [])],
      accepts: ['image/*'],
      engine: 'social-image',
      props: { size: x.id },
    }),
  ),
  ...transformsFor('social'),
];

export default manifest;

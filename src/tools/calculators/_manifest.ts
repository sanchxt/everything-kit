import type { ToolMeta } from '../../registry/types';
import { calculatorsFor } from '../../engines/data/calculators-manifest';

const manifest: ToolMeta[] = [...calculatorsFor('calculators')];

export default manifest;

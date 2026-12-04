import { lazy, Suspense, useMemo, type ComponentType } from 'react';
import type { ToolMeta } from '../registry/types';
import { Busy } from './ui';

type Loader = () => Promise<{ default: ComponentType<any> }>;

const customTools = import.meta.glob('../tools/*/*.tsx') as Record<string, Loader>;
const engines = import.meta.glob('../engines/*.tsx') as Record<string, Loader>;

export const hasComponent = (tool: ToolMeta) => !!loaderFor(tool);

function loaderFor(tool: ToolMeta): Loader | undefined {
  return tool.engine ? engines[`../engines/${tool.engine}.tsx`] : customTools[`../tools/${tool.category}/${tool.slug}.tsx`];
}

export default function ToolHost({ tool }: { tool: ToolMeta }) {
  const Tool = useMemo(() => {
    const load = loaderFor(tool);
    return load ? lazy(load) : null;
  }, [tool]);

  if (!Tool) return <p className="notice">This tool is on the way. It is listed so you can find it, but it is not built yet.</p>;
  return (
    <Suspense fallback={<Busy>Loading tool</Busy>}>
      <Tool {...tool.props} />
    </Suspense>
  );
}

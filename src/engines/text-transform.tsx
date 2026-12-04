import { useMemo, useState } from 'react';
import { CopyButton, Field } from '../components/ui';
import { getTextTransform } from './data/text-transforms';

export default function TextTransform({ transform }: { transform: string }) {
  const def = getTextTransform(transform)!;
  const [input, setInput] = useState('');
  const { output, error } = useMemo(() => {
    if (!input) return { output: '', error: '' };
    try {
      return { output: def.run(input), error: '' };
    } catch (e) {
      return { output: '', error: e instanceof Error ? e.message : 'Could not convert that text.' };
    }
  }, [input, def]);

  return (
    <div className="stack">
      <Field label="Your text">
        <textarea className="textarea" value={input} onChange={(e) => setInput(e.target.value)} placeholder={def.placeholder ?? 'Type or paste here'} autoFocus />
      </Field>
      <Field label="Result">
        <textarea className="textarea" value={output} readOnly />
      </Field>
      {error && <p className="error">{error}</p>}
      <div className="row">
        <CopyButton text={output} label="Copy result" />
        <button className="btn ghost" onClick={() => setInput('')} disabled={!input}>Clear</button>
      </div>
    </div>
  );
}

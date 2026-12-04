import { useMemo, useState } from 'react';
import { Field, Stat } from '../../components/ui';

export default function WordCounter() {
  const [text, setText] = useState('');
  const s = useMemo(() => {
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    return {
      words,
      chars: Array.from(text).length,
      noSpaces: Array.from(text.replace(/\s/g, '')).length,
      sentences: (text.match(/[^.!?]+[.!?]+(\s|$)/g) ?? []).length || (text.trim() ? 1 : 0),
      paragraphs: text.split(/\n\s*\n/).filter((p) => p.trim()).length,
      minutes: Math.max(words ? 1 : 0, Math.round(words / 230)),
    };
  }, [text]);

  return (
    <div className="stack">
      <div className="stats">
        <Stat label="Words" value={s.words} />
        <Stat label="Characters" value={s.chars} />
        <Stat label="No spaces" value={s.noSpaces} />
        <Stat label="Sentences" value={s.sentences} />
        <Stat label="Paragraphs" value={s.paragraphs} />
        <Stat label="Min read" value={s.minutes} />
      </div>
      <Field label="Your text">
        <textarea className="textarea" style={{ minHeight: 280 }} value={text} onChange={(e) => setText(e.target.value)} placeholder="Type or paste here" autoFocus />
      </Field>
    </div>
  );
}

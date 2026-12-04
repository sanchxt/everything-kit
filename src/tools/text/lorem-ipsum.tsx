import { useCallback, useEffect, useMemo, useState } from 'react';
import { Actions, Check, CopyButton, Field, Segmented, Stat, Stats } from '../../components/ui';
import { randomInt } from '../../lib/files';

type Unit = 'paragraphs' | 'sentences' | 'words';
type Format = 'text' | 'html';

const WORDS = (
  'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud ' +
  'exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint ' +
  'occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum perspiciatis unde omnis iste natus error voluptatem accusantium doloremque ' +
  'laudantium totam rem aperiam eaque ipsa quae ab illo inventore veritatis quasi architecto beatae vitae dicta explicabo nemo ipsam quia voluptas aspernatur aut odit ' +
  'fugit consequuntur magni dolores eos ratione sequi nesciunt neque porro quisquam dolorem adipisci numquam eius modi tempora incidunt magnam quaerat etiam ' +
  'minima nostrum exercitationem ullam corporis suscipit laboriosam aliquid commodi consequatur autem vel eum iure quam nihil molestiae illum fugiat quo voluptas ' +
  'at vero accusamus iusto odio dignissimos ducimus blanditiis praesentium deleniti atque corrupti quos quas molestias excepturi occaecati cupiditate provident ' +
  'similique mollitia animi dolorum fuga harum quidem rerum facilis expedita distinctio nam libero tempore cum soluta nobis eligendi optio cumque impedit minus ' +
  'maxime placeat facere possimus assumenda repellendus temporibus quibusdam officiis debitis necessitatibus saepe eveniet voluptates repudiandae recusandae ' +
  'itaque earum hic tenetur sapiente delectus reiciendis voluptatibus maiores alias perferendis doloribus asperiores repellat'
).split(' ');

const OPENING = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit.';
const LIMITS: Record<Unit, number> = { paragraphs: 100, sentences: 500, words: 10000 };
const between = (lo: number, hi: number) => lo + randomInt(hi - lo + 1);

function word(prev?: string) {
  let w = WORDS[randomInt(WORDS.length)];
  while (w === prev) w = WORDS[randomInt(WORDS.length)];
  return w;
}

function sentence() {
  const n = between(6, 15);
  const out: string[] = [];
  for (let i = 0; i < n; i++) out.push(word(out[i - 1]));
  if (n > 9 && randomInt(2)) out[between(3, n - 4)] += ',';
  const s = out.join(' ');
  return `${s[0].toUpperCase()}${s.slice(1)}.`;
}

function paragraph(first: boolean, lead: boolean) {
  const n = between(4, 7);
  const list: string[] = [];
  for (let i = 0; i < n; i++) list.push(first && lead && i === 0 ? OPENING : sentence());
  return list.join(' ');
}

function generate(unit: Unit, count: number, lead: boolean): string[] {
  if (unit === 'paragraphs') return Array.from({ length: count }, (_, i) => paragraph(i === 0, lead));
  if (unit === 'sentences') return [Array.from({ length: count }, (_, i) => (i === 0 && lead ? OPENING : sentence())).join(' ')];
  const start = lead ? OPENING.replace(/[,.]/g, '').toLowerCase().split(' ') : [];
  const list = start.slice(0, count);
  while (list.length < count) list.push(word(list[list.length - 1]));
  const s = list.join(' ');
  return [`${s[0].toUpperCase()}${s.slice(1)}.`];
}

export default function LoremIpsum() {
  const [unit, setUnit] = useState<Unit>('paragraphs');
  const [count, setCount] = useState(3);
  const [lead, setLead] = useState(true);
  const [format, setFormat] = useState<Format>('text');
  const [blocks, setBlocks] = useState<string[]>([]);

  const n = Math.min(LIMITS[unit], Math.max(1, Math.floor(count) || 1));
  const regenerate = useCallback(() => setBlocks(generate(unit, n, lead)), [unit, n, lead]);
  useEffect(regenerate, [regenerate]);

  const output = useMemo(() => (format === 'html' ? blocks.map((b) => `<p>${b}</p>`).join('\n') : blocks.join('\n\n')), [blocks, format]);
  const words = blocks.join(' ').split(/\s+/).filter(Boolean).length;

  return (
    <div className="stack">
      <div className="row">
        <Field label={`How many ${unit} (max ${LIMITS[unit].toLocaleString()})`}>
          <input className="input" type="number" min={1} max={LIMITS[unit]} value={count} onChange={(e) => setCount(+e.target.value)} />
        </Field>
        <Segmented label="Unit" value={unit} onChange={setUnit} options={[{ value: 'paragraphs', label: 'Paragraphs' }, { value: 'sentences', label: 'Sentences' }, { value: 'words', label: 'Words' }]} />
        <Segmented label="Format" value={format} onChange={setFormat} options={[{ value: 'text', label: 'Plain text' }, { value: 'html', label: 'HTML <p>' }]} />
      </div>
      <Check checked={lead} onChange={setLead}>Start with “Lorem ipsum dolor sit amet”</Check>

      <Field label="Placeholder text">
        <textarea className={`textarea${format === 'html' ? ' code' : ''}`} style={{ minHeight: 300 }} value={output} readOnly />
      </Field>
      <Actions>
        <CopyButton text={output} label="Copy" className="btn" />
        <button type="button" className="btn ghost" onClick={regenerate}>
          Generate again
        </button>
      </Actions>
      <Stats>
        <Stat label="Words" value={words.toLocaleString()} />
        <Stat label="Characters" value={output.length.toLocaleString()} />
      </Stats>
    </div>
  );
}

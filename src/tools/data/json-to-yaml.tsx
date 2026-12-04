import { useDeferredValue, useMemo, useState } from 'react';
import { Document } from 'yaml';
import { Check, Notice, Output, Segmented } from '../../components/ui';
import { parseJson, sortKeysDeep } from '../../lib/dev-json';
import { ErrorCaret, SourceBox } from '../../lib/data-ui';
import '../../styles/data.css';

const sample = `{
  "name": "web",
  "image": "nginx:1.27",
  "replicas": 3,
  "ports": [80, 443],
  "env": { "MODE": "production", "DEBUG": false, "NOTE": "colons: and # stay quoted" },
  "volumes": null
}`;

export default function JsonToYaml() {
  const [text, setText] = useState(sample);
  const [name, setName] = useState('data');
  const [indent, setIndent] = useState<2 | 4>(2);
  const [sort, setSort] = useState(false);
  const [split, setSplit] = useState(false);
  const input = useDeferredValue(text);

  const result = useMemo(() => {
    if (!input.trim()) return null;
    const parsed = parseJson(input);
    if (!parsed.ok) return parsed;
    const value = sort ? sortKeysDeep(parsed.value) : parsed.value;
    const opts = { indent, lineWidth: 0, aliasDuplicateObjects: false } as const;
    const docs = split && Array.isArray(value) ? value : [value];
    const yaml = docs.map((d) => new Document(d, opts).toString(opts)).join('---\n');
    return { ok: true as const, yaml, docs: docs.length, array: Array.isArray(value) };
  }, [input, indent, sort, split]);

  return (
    <div className="stack">
      <div className="row">
        <Segmented label="Indent" value={indent} onChange={setIndent} options={[{ value: 2, label: '2 spaces' }, { value: 4, label: '4 spaces' }]} />
        <Check checked={sort} onChange={setSort}>Sort keys A to Z</Check>
        <Check checked={split} onChange={setSplit}>Write each item of a top-level array as its own document</Check>
      </div>
      <div className="split dk-io">
        <SourceBox label="JSON" value={text} onChange={setText} onName={setName} accept=".json,application/json,text/plain" fileLabel="Open a .json file" placeholder='{"paste": "JSON here"}' minHeight={340} />
        <Output label="YAML" value={result?.ok ? result.yaml : ''} filename={`${name}.yaml`} mime="application/yaml" rows={16} />
      </div>
      {result && !result.ok && (
        <div className="stack tight">
          <Notice tone="error">
            Invalid JSON at line {result.problem.line}, column {result.problem.column}: {result.problem.message}.
          </Notice>
          <ErrorCaret text={input} line={result.problem.line} column={result.problem.column} />
        </div>
      )}
      {result?.ok && split && result.array && <Notice>Wrote {result.docs.toLocaleString()} YAML documents separated by ---.</Notice>}
    </div>
  );
}

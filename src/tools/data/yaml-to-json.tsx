import { useDeferredValue, useMemo, useState } from 'react';
import { parseAllDocuments, type YAMLError } from 'yaml';
import { Check, Notice, Output, Segmented } from '../../components/ui';
import { sortKeysDeep } from '../../lib/dev-json';
import { ErrorCaret, SourceBox } from '../../lib/data-ui';
import '../../styles/data.css';

type Indent = '2' | '4' | 'tab' | 'min';

const sample = `defaults: &defaults
  adapter: postgres
  host: localhost
  pool: 5

development:
  <<: *defaults
  database: app_dev

production:
  <<: *defaults
  host: db.internal
  database: app
  replicas: [db-1, db-2]
---
# a second document
name: worker
schedule: "*/5 * * * *"
enabled: yes
`;

const clean = (e: YAMLError) => e.message.split(/ at line \d+, column \d+/)[0].split('\n')[0];

export default function YamlToJson() {
  const [text, setText] = useState(sample);
  const [name, setName] = useState('data');
  const [indent, setIndent] = useState<Indent>('2');
  const [sort, setSort] = useState(false);
  const [alwaysArray, setAlwaysArray] = useState(false);
  const input = useDeferredValue(text);

  const result = useMemo(() => {
    if (!input.trim()) return null;
    const docs = parseAllDocuments(input, { merge: true });
    const list = Array.isArray(docs) ? docs : [];
    const errors = list.flatMap((d) => d.errors);
    if (errors.length) {
      const e = errors[0];
      const at = e.linePos?.[0];
      return { ok: false as const, message: clean(e), line: at?.line, column: at?.col, more: errors.length - 1 };
    }
    const warnings = list.flatMap((d) => d.warnings).map(clean);
    try {
      const values = list.map((d) => d.toJS({ maxAliasCount: 10000 }));
      const prepared = sort ? values.map(sortKeysDeep) : values;
      const value = prepared.length === 1 && !alwaysArray ? prepared[0] : prepared;
      const json = JSON.stringify(value, null, indent === 'min' ? undefined : indent === 'tab' ? '\t' : Number(indent)) ?? 'null';
      return { ok: true as const, json, docs: list.length, warnings };
    } catch (e) {
      return { ok: false as const, message: e instanceof Error ? e.message : 'This YAML could not be converted.', line: undefined, column: undefined, more: 0 };
    }
  }, [input, indent, sort, alwaysArray]);

  return (
    <div className="stack">
      <div className="row">
        <Segmented label="Indent" value={indent} onChange={setIndent} options={[{ value: '2', label: '2 spaces' }, { value: '4', label: '4 spaces' }, { value: 'tab', label: 'Tab' }, { value: 'min', label: 'Minified' }]} />
        <Check checked={sort} onChange={setSort}>Sort keys A to Z</Check>
        <Check checked={alwaysArray} onChange={setAlwaysArray}>Always output an array of documents</Check>
      </div>
      <div className="split dk-io">
        <SourceBox label="YAML" value={text} onChange={setText} onName={setName} accept=".yaml,.yml,text/yaml,application/yaml,text/plain" fileLabel="Open a .yaml or .yml file" placeholder="key: value" minHeight={340} />
        <Output label="JSON" value={result?.ok ? result.json : ''} filename={`${name}.json`} mime="application/json" rows={16} />
      </div>
      {result && !result.ok && (
        <div className="stack tight">
          <Notice tone="error">
            {result.line ? `Invalid YAML at line ${result.line}, column ${result.column}: ` : 'Invalid YAML: '}
            {result.message}
            {result.more > 0 ? ` (${result.more} more ${result.more === 1 ? 'error' : 'errors'} after this one)` : ''}
          </Notice>
          {result.line && result.column && <ErrorCaret text={input} line={result.line} column={result.column} />}
        </div>
      )}
      {result?.ok && result.docs > 1 && <Notice>Found {result.docs} documents, written as a JSON array in order.</Notice>}
      {result?.ok && result.warnings.length > 0 && <Notice>{result.warnings.join(' ')}</Notice>}
    </div>
  );
}

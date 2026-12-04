import { useDeferredValue, useMemo, useState } from 'react';
import { bigquery, formatDialect, mariadb, mysql, plsql, postgresql, snowflake, sql, sqlite, transactsql, type DialectOptions, type KeywordCase } from 'sql-formatter';
import { Field, Notice, Output, Segmented } from '../../components/ui';
import { minifySql } from '../../lib/data-sql';
import { SourceBox } from '../../lib/data-ui';
import '../../styles/data.css';

type DialectId = 'sql' | 'postgresql' | 'mysql' | 'mariadb' | 'sqlite' | 'transactsql' | 'bigquery' | 'snowflake' | 'plsql';
type Indent = '2' | '4' | 'tab';
type Mode = 'format' | 'minify';

const dialects: { id: DialectId; label: string; dialect: DialectOptions }[] = [
  { id: 'sql', label: 'Standard SQL', dialect: sql },
  { id: 'postgresql', label: 'PostgreSQL', dialect: postgresql },
  { id: 'mysql', label: 'MySQL', dialect: mysql },
  { id: 'mariadb', label: 'MariaDB', dialect: mariadb },
  { id: 'sqlite', label: 'SQLite', dialect: sqlite },
  { id: 'transactsql', label: 'SQL Server (T-SQL)', dialect: transactsql },
  { id: 'bigquery', label: 'BigQuery', dialect: bigquery },
  { id: 'snowflake', label: 'Snowflake', dialect: snowflake },
  { id: 'plsql', label: 'Oracle PL/SQL', dialect: plsql },
];

const sample = `select u.id, u.name, count(o.id) as orders, sum(o.total) as spent from users u left join orders o on o.user_id = u.id and o.status <> 'cancelled' where u.created_at >= '2024-01-01' and u.name not like 'test%' group by u.id, u.name having count(o.id) > 2 order by spent desc limit 20;
-- top cities
select city, count(*) from users group by city;`;

export default function SqlFormatter() {
  const [text, setText] = useState(sample);
  const [name, setName] = useState('query');
  const [dialect, setDialect] = useState<DialectId>('postgresql');
  const [keywordCase, setKeywordCase] = useState<KeywordCase>('upper');
  const [indent, setIndent] = useState<Indent>('2');
  const [gap, setGap] = useState(1);
  const [mode, setMode] = useState<Mode>('format');
  const input = useDeferredValue(text);

  const result = useMemo(() => {
    if (!input.trim()) return null;
    const d = dialects.find((x) => x.id === dialect)!.dialect;
    const opts = { dialect: d, keywordCase, tabWidth: indent === '4' ? 4 : 2, useTabs: indent === 'tab', linesBetweenQueries: gap };
    const minOpts = {
      backslashEscapes: dialect === 'mysql' || dialect === 'mariadb' || dialect === 'bigquery' || dialect === 'snowflake',
      hashComments: dialect === 'mysql' || dialect === 'mariadb' || dialect === 'bigquery',
      bracketIdents: dialect === 'transactsql',
      dollarQuotes: dialect === 'postgresql' || dialect === 'snowflake',
    };
    try {
      const formatted = formatDialect(input, opts);
      return { ok: true as const, out: mode === 'minify' ? minifySql(formatted, minOpts) : formatted };
    } catch (e) {
      const message = (e instanceof Error ? e.message : String(e)).split('\n')[0];
      if (mode === 'minify') return { ok: true as const, out: minifySql(input, minOpts), warn: `Keyword case was not applied: ${message}` };
      return { ok: false as const, message };
    }
  }, [input, dialect, keywordCase, indent, gap, mode]);

  return (
    <div className="stack">
      <div className="row">
        <Field label="Dialect">
          <select className="select" value={dialect} onChange={(e) => setDialect(e.target.value as DialectId)}>
            {dialects.map((d) => (
              <option key={d.id} value={d.id}>
                {d.label}
              </option>
            ))}
          </select>
        </Field>
        <Segmented label="Output" value={mode} onChange={setMode} options={[{ value: 'format', label: 'Format' }, { value: 'minify', label: 'Minify' }]} />
        <Segmented label="Keyword case" value={keywordCase} onChange={setKeywordCase} options={[{ value: 'preserve', label: 'Keep case' }, { value: 'upper', label: 'UPPER' }, { value: 'lower', label: 'lower' }]} />
      </div>
      {mode === 'format' && (
        <div className="row">
          <Segmented label="Indent" value={indent} onChange={setIndent} options={[{ value: '2', label: '2 spaces' }, { value: '4', label: '4 spaces' }, { value: 'tab', label: 'Tab' }]} />
          <div className="dk-narrow">
            <Field label="Blank lines between queries">
              <select className="select" value={gap} onChange={(e) => setGap(+e.target.value)}>
                {[0, 1, 2, 3].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        </div>
      )}
      <div className="split dk-io">
        <SourceBox label="SQL" value={text} onChange={setText} onName={setName} accept=".sql,text/plain,application/sql" fileLabel="Open a .sql file" placeholder="select * from users" minHeight={340} />
        <Output label={mode === 'minify' ? 'Minified' : 'Formatted'} value={result?.ok ? result.out : ''} filename={`${name}${mode === 'minify' ? '.min' : ''}.sql`} mime="application/sql" rows={16} />
      </div>
      {result && !result.ok && <Notice tone="error">This SQL could not be formatted for {dialects.find((d) => d.id === dialect)!.label}: {result.message}</Notice>}
      {result?.ok && result.warn && <Notice>{result.warn}</Notice>}
      {mode === 'minify' && <small className="muted">Minify removes comments (optimizer hints are kept) and puts each statement on one line.</small>}
    </div>
  );
}

import { useMemo, useState } from 'react';
import { Actions, Check, Field, Notice, Segmented } from '../../components/ui';
import {
  MONTHS,
  SOURCE_TYPES,
  STYLES,
  cite,
  emptySource,
  hasContent,
  html,
  person,
  plain,
  sanitizeSource,
  sortKey,
  type Contributor,
  type Run,
  type Source,
  type SourceType,
  type Style,
} from '../../lib/student-cite';
import { copyRich, localIsoDate, uid, useStored } from '../../lib/student-store';
import '../../styles/student.css';

const LIST_KEY = 'ek:citations';
const STYLE_KEY = 'ek:citation-style';

function Runs({ runs }: { runs: Run[] }) {
  return (
    <>
      {runs.map((r, i) => (r.i ? <i key={i}>{r.t}</i> : <span key={i}>{r.t}</span>))}
    </>
  );
}

function RichCopy({ runs, label = 'Copy' }: { runs: Run[][]; label?: string }) {
  const [done, setDone] = useState(false);
  const text = runs.map(plain).join('\n\n');
  const markup = runs.map((r) => `<p style="margin:0 0 0.6em 0;padding-left:0.5in;text-indent:-0.5in">${html(r)}</p>`).join('');
  return (
    <button
      type="button"
      className="btn ghost"
      disabled={!text}
      onClick={async () => {
        await copyRich(markup, text);
        setDone(true);
        setTimeout(() => setDone(false), 1200);
      }}
    >
      {done ? 'Copied' : label}
    </button>
  );
}

function People({ title, list, onChange, add }: { title: string; list: Contributor[]; onChange: (l: Contributor[]) => void; add: string }) {
  const set = (i: number, patch: Partial<Contributor>) => onChange(list.map((c, k) => (k === i ? { ...c, ...patch } : c)));
  return (
    <fieldset className="stu-people">
      <legend>{title}</legend>
      {list.map((c, i) => (
        <div className={`stu-person${c.kind === 'org' ? ' org' : ''}`} key={i}>
          <select className="select" aria-label={`${title} ${i + 1} type`} value={c.kind} onChange={(e) => set(i, { kind: e.target.value as Contributor['kind'] })}>
            <option value="person">Person</option>
            <option value="org">Organisation</option>
          </select>
          {c.kind === 'person' ? (
            <>
              <input className="input" aria-label={`${title} ${i + 1} first name`} placeholder="First" value={c.first} onChange={(e) => set(i, { first: e.target.value })} />
              <input className="input" aria-label={`${title} ${i + 1} middle name`} placeholder="Middle" value={c.middle} onChange={(e) => set(i, { middle: e.target.value })} />
              <input className="input" aria-label={`${title} ${i + 1} last name`} placeholder="Last" value={c.last} onChange={(e) => set(i, { last: e.target.value })} />
            </>
          ) : (
            <input className="input" aria-label={`${title} ${i + 1} organisation name`} placeholder="Organisation name" value={c.org} onChange={(e) => set(i, { org: e.target.value })} />
          )}
          <button type="button" className="stu-x" aria-label={`Remove ${title.toLowerCase()} ${i + 1}`} onClick={() => onChange(list.filter((_, k) => k !== i))}>
            ×
          </button>
        </div>
      ))}
      <div>
        <button type="button" className="btn ghost sm" onClick={() => onChange([...list, person()])}>
          {add}
        </button>
      </div>
    </fieldset>
  );
}

const TITLE_LABEL: Record<SourceType, string> = {
  book: 'Book title',
  journal: 'Article title',
  website: 'Page title',
  chapter: 'Chapter title',
  video: 'Video title',
};

const CONTAINER_LABEL: Partial<Record<SourceType, string>> = {
  journal: 'Journal name',
  website: 'Website name',
  chapter: 'Book title',
  video: 'Platform',
};

export default function CitationGenerator() {
  const [style, setStyle] = useStored<Style>(STYLE_KEY, 'apa', (v) => (STYLES.some((s) => s.value === v) ? (v as Style) : 'apa'));
  const [list, setList] = useStored<Source[]>(LIST_KEY, [], (v) => (Array.isArray(v) ? v.map(sanitizeSource).filter((s): s is Source => !!s) : []));
  const [src, setSrc] = useState<Source>(() => emptySource('book'));

  const set = <K extends keyof Source>(k: K, v: Source[K]) => setSrc((s) => ({ ...s, [k]: v }));
  const setType = (type: SourceType) =>
    setSrc((s) => ({
      ...s,
      type,
      container: type === 'video' && !s.container ? 'YouTube' : s.type === 'video' && s.container === 'YouTube' ? '' : s.container,
      accessed: (type === 'website' || type === 'video') && !s.accessed ? localIsoDate() : s.accessed,
    }));

  const runs = useMemo(() => cite(src, style), [src, style]);
  const ready = hasContent(src);
  const editing = list.some((s) => s.id === src.id);

  const sorted = useMemo(
    () =>
      list
        .map((s) => ({ s, runs: cite(s, style) }))
        .sort((a, b) => sortKey(a.runs).localeCompare(sortKey(b.runs), undefined, { sensitivity: 'base', numeric: true })),
    [list, style],
  );

  const save = () => {
    if (!ready) return;
    setList((l) => (l.some((s) => s.id === src.id) ? l.map((s) => (s.id === src.id ? src : s)) : [...l, src]));
    setSrc({ ...emptySource(src.type), id: uid(), accessed: src.type === 'website' || src.type === 'video' ? localIsoDate() : '' });
  };

  const t = src.type;
  const online = t === 'website' || t === 'video';
  const showDay = online;
  const showMonth = online || t === 'journal';

  return (
    <div className="stack">
      <Field label="Citation style">
        <Segmented label="Citation style" value={style} onChange={setStyle} options={STYLES} />
      </Field>

      <div className="split">
        <div className="stack">
          <Field label="Source type">
            <select className="select" value={t} onChange={(e) => setType(e.target.value as SourceType)}>
              {SOURCE_TYPES.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Field>

          <People title={t === 'video' ? 'Creators' : 'Authors'} add={t === 'video' ? 'Add creator' : 'Add author'} list={src.authors} onChange={(l) => set('authors', l)} />

          <Field label={TITLE_LABEL[t]}>
            <input className="input" value={src.title} onChange={(e) => set('title', e.target.value)} />
          </Field>

          {t === 'chapter' && <People title="Editors" add="Add editor" list={src.editors} onChange={(l) => set('editors', l)} />}

          {CONTAINER_LABEL[t] && (
            <Field label={CONTAINER_LABEL[t]}>
              <input className="input" value={src.container} onChange={(e) => set('container', e.target.value)} />
            </Field>
          )}

          <Check checked={src.keepCase} onChange={(v) => set('keepCase', v)}>
            Keep title capitals exactly as typed
          </Check>

          {t === 'journal' && (
            <div className="row">
              <Field label="Volume">
                <input className="input" inputMode="numeric" value={src.volume} onChange={(e) => set('volume', e.target.value)} />
              </Field>
              <Field label="Issue">
                <input className="input" value={src.issue} onChange={(e) => set('issue', e.target.value)} />
              </Field>
              <Field label="Pages">
                <input className="input" placeholder="207-217" value={src.pages} onChange={(e) => set('pages', e.target.value)} />
              </Field>
            </div>
          )}

          {(t === 'book' || t === 'chapter') && (
            <div className="row">
              <Field label="Publisher">
                <input className="input" value={src.publisher} onChange={(e) => set('publisher', e.target.value)} />
              </Field>
              <Field label="Place (Chicago, Harvard)">
                <input className="input" placeholder="New York" value={src.place} onChange={(e) => set('place', e.target.value)} />
              </Field>
            </div>
          )}

          {(t === 'book' || t === 'chapter') && (
            <div className="row">
              <Field label="Edition">
                <input className="input" placeholder="2" value={src.edition} onChange={(e) => set('edition', e.target.value)} />
              </Field>
              {t === 'chapter' && (
                <Field label="Chapter pages">
                  <input className="input" placeholder="45-67" value={src.pages} onChange={(e) => set('pages', e.target.value)} />
                </Field>
              )}
            </div>
          )}

          <div className="row">
            <Field label="Year">
              <input className="input" inputMode="numeric" placeholder="Empty for n.d." value={src.year} onChange={(e) => set('year', e.target.value)} />
            </Field>
            {showMonth && (
              <Field label="Month">
                <select className="select" value={src.month} onChange={(e) => set('month', e.target.value)}>
                  <option value="">None</option>
                  {MONTHS.map((m, i) => (
                    <option key={m} value={String(i + 1)}>
                      {m}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            {showDay && (
              <Field label="Day">
                <input className="input" type="number" min={1} max={31} value={src.day} onChange={(e) => set('day', e.target.value)} />
              </Field>
            )}
          </div>

          {t === 'video' && (
            <Field label="Length" hint="Chicago only, for example 4:32">
              <input className="input" value={src.duration} onChange={(e) => set('duration', e.target.value)} />
            </Field>
          )}

          {!online && (
            <Field label="DOI" hint="Used instead of the URL when given">
              <input className="input" placeholder="10.1037/ppm0000185" value={src.doi} onChange={(e) => set('doi', e.target.value)} />
            </Field>
          )}
          <Field label="URL">
            <input className="input" type="url" placeholder="https://" value={src.url} onChange={(e) => set('url', e.target.value)} />
          </Field>
          {online && (
            <Field label="Date you viewed it" hint="Harvard always shows it. APA, MLA and Chicago show it when there is no publication date.">
              <input className="input" type="date" value={src.accessed} onChange={(e) => set('accessed', e.target.value)} />
            </Field>
          )}
        </div>

        <div className="stack stu-cite-side">
          <div className="stack tight">
            <span className="result-label">{STYLES.find((s) => s.value === style)?.label} reference</span>
            <p className="stu-cite-out" aria-live="polite">
              {ready ? <Runs runs={runs} /> : <span className="muted">Fill in an author or a title to see the reference.</span>}
            </p>
          </div>
          <Actions>
            <button type="button" className="btn" disabled={!ready} onClick={save}>
              {editing ? 'Save changes' : 'Add to bibliography'}
            </button>
            <RichCopy runs={ready ? [runs] : []} />
            <button type="button" className="btn ghost" onClick={() => setSrc(emptySource(t))}>
              {editing ? 'Cancel edit' : 'Clear'}
            </button>
          </Actions>
          {(style === 'apa' || style === 'harvard') && !src.keepCase && (
            <Notice>{style === 'apa' ? 'APA' : 'Harvard'} uses sentence case for titles, so every word after the first is lowercased. Check names and places, or tick “Keep title capitals exactly as typed”.</Notice>
          )}
        </div>
      </div>

      <section className="stack tight">
        <div className="stu-bib-head">
          <h2>Bibliography</h2>
          <span className="muted small mono">
            {list.length} {list.length === 1 ? 'entry' : 'entries'}, sorted A to Z, saved on this device
          </span>
        </div>
        {sorted.length ? (
          <>
            <ol className="stu-bib">
              {sorted.map(({ s, runs: r }) => (
                <li key={s.id} className={s.id === src.id ? 'on' : ''}>
                  <p>
                    <Runs runs={r} />
                  </p>
                  <span className="stu-bib-ops">
                    <button type="button" className="linkish" onClick={() => setSrc(s)}>
                      Edit
                    </button>
                    <button type="button" className="linkish" onClick={() => setList((l) => l.filter((x) => x.id !== s.id))}>
                      Remove
                    </button>
                  </span>
                </li>
              ))}
            </ol>
            <Actions>
              <RichCopy runs={sorted.map((x) => x.runs)} label="Copy all" />
              <button
                type="button"
                className="btn ghost"
                onClick={() => {
                  if (confirm('Remove every entry from the bibliography?')) setList([]);
                }}
              >
                Clear list
              </button>
            </Actions>
          </>
        ) : (
          <p className="muted small">Entries you add appear here. Changing the style above changes the whole list.</p>
        )}
      </section>
    </div>
  );
}

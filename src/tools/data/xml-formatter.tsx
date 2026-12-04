import { useDeferredValue, useMemo, useState } from 'react';
import { Check, Notice, Output, Segmented, Stat, Stats, formatBytes } from '../../components/ui';
import { checkXml, printXml } from '../../lib/data-xml';
import { ErrorCaret, SourceBox, textBytes } from '../../lib/data-ui';
import '../../styles/data.css';

type Indent = '2' | '4' | 'tab';
type Mode = 'format' | 'minify';

const sample = `<?xml version="1.0" encoding="UTF-8"?>
<!-- product feed -->
<catalog xmlns:media="http://search.yahoo.com/mrss/" updated="2026-12-01"><product id="p-1" status='active'><name>Desk lamp</name><price currency="EUR">39.90</price><description><![CDATA[Warm light & <b>dimmable</b>]]></description><media:image url="lamp.jpg"/></product><?render mode="card"?><product id="p-2"><name>Notebook</name><note>Ruled, <em>A5</em> size</note><tags/></product></catalog>`;

export default function XmlFormatter() {
  const [text, setText] = useState(sample);
  const [name, setName] = useState('data');
  const [mode, setMode] = useState<Mode>('format');
  const [indent, setIndent] = useState<Indent>('2');
  const [dropComments, setDropComments] = useState(false);
  const input = useDeferredValue(text);

  const check = useMemo(() => (input.trim() ? checkXml(input) : null), [input]);
  const output = useMemo(() => {
    if (!check?.ok) return '';
    return printXml(input.replace(/^﻿/, ''), { indent: indent === 'tab' ? '\t' : ' '.repeat(+indent), minify: mode === 'minify', dropComments });
  }, [check, input, indent, mode, dropComments]);

  return (
    <div className="stack">
      <div className="row">
        <Segmented label="Output" value={mode} onChange={setMode} options={[{ value: 'format', label: 'Format' }, { value: 'minify', label: 'Minify' }]} />
        {mode === 'format' && <Segmented label="Indent" value={indent} onChange={setIndent} options={[{ value: '2', label: '2 spaces' }, { value: '4', label: '4 spaces' }, { value: 'tab', label: 'Tab' }]} />}
        <Check checked={dropComments} onChange={setDropComments}>Remove comments</Check>
      </div>
      <div className="split dk-io">
        <SourceBox label="XML" value={text} onChange={setText} onName={setName} accept=".xml,.svg,.xsd,.xsl,.rss,.atom,.plist,application/xml,text/xml,text/plain" fileLabel="Open an .xml file" placeholder="<root/>" minHeight={340} />
        <Output label={mode === 'minify' ? 'Minified' : 'Formatted'} value={output} filename={`${name}${mode === 'minify' ? '.min' : ''}.xml`} mime="application/xml" rows={16} />
      </div>
      {check && !check.ok && (
        <div className="stack tight">
          <Notice tone="error">
            {check.line ? `Invalid XML at line ${check.line}, column ${check.column}: ` : 'Invalid XML: '}
            {check.message}
          </Notice>
          {check.line && check.column ? <ErrorCaret text={input} line={check.line} column={check.column} /> : null}
        </div>
      )}
      {check?.ok && check.stats && (
        <Stats>
          <Stat label="Valid" value="Yes" />
          <Stat label="Elements" value={check.stats.elements.toLocaleString()} />
          <Stat label="Attributes" value={check.stats.attributes.toLocaleString()} />
          <Stat label="Depth" value={check.stats.depth} />
          <Stat label="Output size" value={formatBytes(textBytes(output))} />
        </Stats>
      )}
      <small className="muted">Text inside elements is left exactly as written. Elements that mix text and tags, or use xml:space="preserve", are kept on one line as they are.</small>
    </div>
  );
}

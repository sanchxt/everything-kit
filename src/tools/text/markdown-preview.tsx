import { useDeferredValue, useMemo, useState } from 'react';
import { Marked } from 'marked';
import DOMPurify from 'dompurify';
import { Actions, CopyButton, Dropzone, Field, Notice, Segmented, downloadBlob } from '../../components/ui';
import { baseName } from '../../lib/files';
import '../../styles/dev.css';

type Pane = 'both' | 'write' | 'preview';

const md = new Marked({ gfm: true, breaks: false });

const sample = `# Project notes

Write **Markdown** on the left and see it rendered here. Everything stays in your browser.

## Lists

- Plain bullet
- Item with \`inline code\`
- [A link](https://example.com)

1. First
2. Second

## Tasks

- [x] Draft the outline
- [ ] Review the copy
- [ ] Publish

## Table

| Tool | Runs in | Cost |
| --- | --- | ---: |
| Formatter | Browser | 0 |
| Converter | Browser | 0 |

## Quote and code

> Keep it short and say what it does.

\`\`\`js
function greet(name) {
  return \`Hello, \${name}\`;
}
\`\`\`

---

That is all. ~~Nothing~~ Something to see.
`;

function render(src: string) {
  const raw = md.parse(src, { async: false });
  return DOMPurify.sanitize(raw, { USE_PROFILES: { html: true } });
}

function escapeHtml(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function standalone(title: string, body: string) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
body { max-width: 72ch; margin: 40px auto; padding: 0 20px; font: 16px/1.65 system-ui, sans-serif; }
pre { padding: 12px 14px; overflow: auto; border: 1px solid #ddd; border-radius: 6px; }
code { font-family: ui-monospace, monospace; font-size: 0.9em; }
table { border-collapse: collapse; }
th, td { border: 1px solid #ddd; padding: 6px 10px; }
blockquote { margin-left: 0; padding-left: 14px; border-left: 3px solid #ccc; }
img { max-width: 100%; }
li:has(> input[type='checkbox']) { list-style: none; }
</style>
</head>
<body>
${body}
</body>
</html>
`;
}

export default function MarkdownPreview() {
  const [text, setText] = useState(sample);
  const [name, setName] = useState('document');
  const [pane, setPane] = useState<Pane>('both');
  const [error, setError] = useState('');
  const src = useDeferredValue(text);

  const html = useMemo(() => {
    try {
      return render(src);
    } catch {
      return '';
    }
  }, [src]);

  const load = async (f: File) => {
    setError('');
    try {
      setText(await f.text());
      setName(baseName(f.name) || 'document');
    } catch {
      setError('This file could not be read.');
    }
  };

  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const title = /^#\s+(.+)$/m.exec(text)?.[1]?.trim() || name;

  return (
    <div className="stack">
      <div className="row">
        <Segmented label="Layout" value={pane} onChange={setPane} options={[{ value: 'both', label: 'Split' }, { value: 'write', label: 'Editor' }, { value: 'preview', label: 'Preview' }]} />
        <span className="small muted mono">{words.toLocaleString()} words</span>
      </div>

      <div className={pane === 'both' ? 'split' : 'stack'}>
        {pane !== 'preview' && (
          <Field label="Markdown">
            <textarea className="textarea code dev-md" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} placeholder="# Start writing" />
          </Field>
        )}
        {pane !== 'write' && (
          <div className="field">
            <span>Preview</span>
            <div className="dev-md-preview prose" dangerouslySetInnerHTML={{ __html: html }} />
          </div>
        )}
      </div>

      <Dropzone compact accept=".md,.markdown,.txt,text/markdown,text/plain" label="Open a .md file" hint="Read in your browser, never uploaded" onFiles={(f) => load(f[0])} />
      {error && <Notice tone="error">{error}</Notice>}

      <Actions>
        <CopyButton text={html} label="Copy HTML" className="btn" />
        <button type="button" className="btn ghost" disabled={!text} onClick={() => downloadBlob(new Blob([standalone(title, html)], { type: 'text/html' }), `${name}.html`)}>
          Download .html
        </button>
        <button type="button" className="btn ghost" disabled={!text} onClick={() => downloadBlob(new Blob([text], { type: 'text/markdown' }), `${name}.md`)}>
          Download .md
        </button>
        <button type="button" className="btn ghost" onClick={() => setText('')} disabled={!text}>
          Clear
        </button>
      </Actions>
    </div>
  );
}

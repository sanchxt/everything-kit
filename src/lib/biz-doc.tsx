import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, Dropzone, Field, Notice, Segmented, downloadBlob } from '../components/ui';
import { loadImage, makeCanvas } from './files';
import { openPdf, renderPage } from './pdf';
import { buildPdf, PAPER_SIZE, type DocModel, type Paper } from './biz-pdf';
import { CURRENCIES, CURRENCY_NAMES, isCurrency, parseMoney, type Currency, type TaxMode } from './biz-money';
import { clearSaved, markUsed, useStored } from './biz-store';
import '../styles/business.css';

export interface Profile {
  name: string;
  address: string;
  email: string;
  phone: string;
  website: string;
  taxName: string;
  taxId: string;
  logo: string;
  signature: string;
  signer: string;
  payment: string;
  terms: string;
}

export const EMPTY_PROFILE: Profile = {
  name: '',
  address: '',
  email: '',
  phone: '',
  website: '',
  taxName: 'GSTIN',
  taxId: '',
  logo: '',
  signature: '',
  signer: '',
  payment: '',
  terms: '',
};

export interface Prefs {
  currency: Currency;
  paper: Paper;
  accent: string;
  taxMode: TaxMode;
  taxLabel: string;
}

export const DEFAULT_PREFS: Prefs = { currency: 'INR', paper: 'a4', accent: '#16150f', taxMode: 'tax', taxLabel: 'GST' };

export function useProfile() {
  return useStored<Profile>('profile', EMPTY_PROFILE);
}

export function usePrefs() {
  const [prefs, setPrefs] = useStored<Prefs>('prefs', DEFAULT_PREFS);
  const safe = isCurrency(prefs.currency) ? prefs : { ...prefs, currency: DEFAULT_PREFS.currency };
  const patch = (p: Partial<Prefs>) => setPrefs((v) => ({ ...v, ...p }));
  return [safe, patch] as const;
}

export interface Party {
  name: string;
  address: string;
  email: string;
  phone: string;
  taxId: string;
}

export const EMPTY_PARTY: Party = { name: '', address: '', email: '', phone: '', taxId: '' };

export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function addDays(iso: string, days: number) {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y) return '';
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return t.toISOString().slice(0, 10);
}

export function formatDate(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m) return '';
  return new Intl.DateTimeFormat('en-GB', { day: d ? 'numeric' : undefined, month: d ? 'short' : 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d || 1)));
}

export function profileLines(p: Profile) {
  return [
    ...p.address.split(/\r?\n/).map((l) => l.trim()).filter(Boolean),
    [p.email.trim(), p.phone.trim()].filter(Boolean).join('  ·  '),
    p.website.trim(),
    p.taxId.trim() ? `${p.taxName.trim() || 'Tax ID'}: ${p.taxId.trim()}` : '',
  ].filter(Boolean);
}

export function partyLines(p: Party, taxName: string) {
  return [
    ...p.address.split(/\r?\n/).map((l) => l.trim()).filter(Boolean),
    p.email.trim(),
    p.phone.trim(),
    p.taxId.trim() ? `${taxName.trim() || 'Tax ID'}: ${p.taxId.trim()}` : '',
  ].filter(Boolean);
}

export function Group({ title, children, collapsible, open }: { title: string; children: ReactNode; collapsible?: boolean; open?: boolean }) {
  if (collapsible)
    return (
      <details className="biz-group" open={open}>
        <summary>{title}</summary>
        <div className="stack tight biz-body">{children}</div>
      </details>
    );
  return (
    <section className="biz-group">
      <h3>{title}</h3>
      <div className="stack tight biz-body">{children}</div>
    </section>
  );
}

export function TextInput({
  label,
  value,
  onChange,
  type = 'text',
  hint,
  placeholder,
  invalid,
  inputMode,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  hint?: string;
  placeholder?: string;
  invalid?: boolean;
  inputMode?: 'decimal' | 'numeric' | 'email' | 'tel' | 'text';
}) {
  return (
    <Field label={label} hint={hint}>
      <input
        className={`input${invalid ? ' biz-bad' : ''}`}
        type={type}
        value={value}
        placeholder={placeholder}
        inputMode={inputMode}
        aria-invalid={invalid || undefined}
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  );
}

export function TextArea({ label, value, onChange, rows = 3, hint, placeholder }: { label: string; value: string; onChange: (v: string) => void; rows?: number; hint?: string; placeholder?: string }) {
  return (
    <Field label={label} hint={hint}>
      <textarea className="textarea biz-area" rows={rows} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

async function toDataUrl(file: File, max: number) {
  const img = await loadImage(file);
  const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const { canvas, ctx } = makeCanvas(img.naturalWidth * s, img.naturalHeight * s);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const png = canvas.toDataURL('image/png');
  if (file.type !== 'image/jpeg') return png;
  const jpg = canvas.toDataURL('image/jpeg', 0.92);
  return jpg.length < png.length ? jpg : png;
}

export function ImageInput({ label, value, onChange, hint }: { label: string; value: string; onChange: (v: string) => void; hint?: string }) {
  const [error, setError] = useState('');
  return (
    <div className="field">
      <span>{label}</span>
      {value ? (
        <div className="biz-image">
          <img src={value} alt={label} />
          <button type="button" className="btn ghost sm" onClick={() => onChange('')}>
            Remove
          </button>
        </div>
      ) : (
        <Dropzone
          compact
          accept="image/png,image/jpeg,image/webp"
          label={`Add ${label.toLowerCase()}`}
          hint={hint ?? 'PNG or JPG'}
          onFiles={async ([f]) => {
            setError('');
            try {
              onChange(await toDataUrl(f, 900));
            } catch {
              setError('This image could not be read.');
            }
          }}
        />
      )}
      {error && <small className="accent">{error}</small>}
    </div>
  );
}

export function ProfileEditor({ profile, setProfile, title = 'Your business', failed }: { profile: Profile; setProfile: (fn: (p: Profile) => Profile) => void; title?: string; failed?: boolean }) {
  const set = (k: keyof Profile) => (v: string) => setProfile((p) => ({ ...p, [k]: v }));
  const [open] = useState(!profile.name);
  return (
    <Group title={title} collapsible open={open}>
      <TextInput label="Name" value={profile.name} onChange={set('name')} />
      <TextArea label="Address" value={profile.address} onChange={set('address')} rows={3} />
      <div className="biz-two">
        <TextInput label="Email" type="email" inputMode="email" value={profile.email} onChange={set('email')} />
        <TextInput label="Phone" type="tel" inputMode="tel" value={profile.phone} onChange={set('phone')} />
      </div>
      <TextInput label="Website" value={profile.website} onChange={set('website')} />
      <div className="biz-two">
        <TextInput label="Tax ID name" value={profile.taxName} onChange={set('taxName')} placeholder="GSTIN, VAT, ABN, EIN" />
        <TextInput label="Tax ID" value={profile.taxId} onChange={set('taxId')} />
      </div>
      <ImageInput label="Logo" value={profile.logo} onChange={set('logo')} />
      <SavedNote failed={failed} />
    </Group>
  );
}

export function SavedNote({ failed }: { failed?: boolean }) {
  const [asked, setAsked] = useState(false);
  return (
    <div className="biz-saved">
      <small>{failed ? 'Could not save in this browser (storage is full or blocked). The images may be too large.' : 'Your own details are kept in this browser only, so you do not retype them.'}</small>
      {asked ? (
        <span className="actions">
          <button type="button" className="btn sm" onClick={() => (clearSaved(), setAsked(false))}>
            Clear now
          </button>
          <button type="button" className="btn ghost sm" onClick={() => setAsked(false)}>
            Keep
          </button>
        </span>
      ) : (
        <button type="button" className="btn ghost sm" onClick={() => setAsked(true)}>
          Clear saved details
        </button>
      )}
    </div>
  );
}

export function PartyEditor({ title, party, setParty, taxName }: { title: string; party: Party; setParty: (fn: (p: Party) => Party) => void; taxName: string }) {
  const set = (k: keyof Party) => (v: string) => setParty((p) => ({ ...p, [k]: v }));
  return (
    <Group title={title}>
      <TextInput label="Name" value={party.name} onChange={set('name')} />
      <TextArea label="Address" value={party.address} onChange={set('address')} rows={2} />
      <div className="biz-two">
        <TextInput label="Email" type="email" inputMode="email" value={party.email} onChange={set('email')} />
        <TextInput label="Phone" type="tel" inputMode="tel" value={party.phone} onChange={set('phone')} />
      </div>
      <TextInput label={`${taxName.trim() || 'Tax ID'} (optional)`} value={party.taxId} onChange={set('taxId')} />
    </Group>
  );
}

export function CurrencySelect({ value, onChange }: { value: Currency; onChange: (c: Currency) => void }) {
  return (
    <Field label="Currency">
      <select className="select" value={value} onChange={(e) => onChange(e.target.value as Currency)}>
        {CURRENCIES.map((c) => (
          <option key={c} value={c}>
            {c} · {CURRENCY_NAMES[c]}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function AccentInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Field label="Heading colour">
      <input className="input biz-color" type="color" value={value} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

let uid = 0;
export const newId = () => `r${Date.now().toString(36)}${(uid++).toString(36)}`;

export function useRows<T extends { id: string }>(init: () => T[]) {
  const [rows, setRows] = useState<T[]>(init);
  const update = (id: string, patch: Partial<T>) => setRows((r) => r.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const move = (i: number, d: number) =>
    setRows((r) => {
      const j = i + d;
      if (j < 0 || j >= r.length) return r;
      const n = r.slice();
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });
  const remove = (id: string) => setRows((r) => r.filter((x) => x.id !== id));
  const add = (row: T) => setRows((r) => [...r, row]);
  return { rows, setRows, update, move, remove, add };
}

export function RowOps({ i, count, onMove, onRemove, name }: { i: number; count: number; onMove: (i: number, d: number) => void; onRemove: () => void; name: string }) {
  return (
    <span className="biz-ops">
      <button type="button" onClick={() => onMove(i, -1)} disabled={i === 0} aria-label={`Move ${name} up`}>
        ↑
      </button>
      <button type="button" onClick={() => onMove(i, 1)} disabled={i === count - 1} aria-label={`Move ${name} down`}>
        ↓
      </button>
      <button type="button" onClick={onRemove} disabled={count < 2} aria-label={`Remove ${name}`}>
        ×
      </button>
    </span>
  );
}

export interface Item {
  id: string;
  desc: string;
  qty: string;
  rate: string;
  tax: string;
}

export const blankItem = (tax = ''): Item => ({ id: newId(), desc: '', qty: '1', rate: '', tax });

export function ItemsEditor({
  items,
  currency,
  bad,
  amounts,
}: {
  items: ReturnType<typeof useRows<Item>>;
  currency: Currency;
  bad: Set<string>;
  amounts: string[];
}) {
  const { rows, update, move, remove, add } = items;
  return (
    <Group title="Line items">
      <ol className="biz-items">
        {rows.map((r, i) => {
          const cell = (key: 'qty' | 'rate' | 'tax', label: string, placeholder?: string) => (
            <label className="biz-cell">
              <span>{label}</span>
              <input
                className={`input${bad.has(`${i}:${key}`) ? ' biz-bad' : ''}`}
                inputMode="decimal"
                aria-label={`Line ${i + 1} ${label}`}
                aria-invalid={bad.has(`${i}:${key}`) || undefined}
                placeholder={placeholder}
                value={r[key]}
                onChange={(e) => update(r.id, { [key]: e.target.value })}
              />
            </label>
          );
          return (
            <li className="biz-item" key={r.id}>
              <textarea
                className="textarea biz-desc"
                rows={1}
                aria-label={`Line ${i + 1} description`}
                placeholder={`Line ${i + 1} description`}
                value={r.desc}
                onChange={(e) => update(r.id, { desc: e.target.value })}
              />
              {cell('qty', 'Qty')}
              {cell('rate', `Rate (${currency})`, '0')}
              {cell('tax', 'Tax %', '0')}
              <div className="biz-cell">
                <span>Amount</span>
                <output className="biz-amt" aria-label={`Line ${i + 1} amount`}>
                  {amounts[i]}
                </output>
              </div>
              <RowOps i={i} count={rows.length} onMove={move} onRemove={() => remove(r.id)} name={`line ${i + 1}`} />
            </li>
          );
        })}
      </ol>
      <div className="actions">
        <button type="button" className="btn ghost sm" onClick={() => add(blankItem(rows[rows.length - 1]?.tax ?? ''))}>
          Add line
        </button>
      </div>
    </Group>
  );
}

export interface MoneyRow {
  id: string;
  label: string;
  amount: string;
}

export function MoneyRows({ title, rows, currency, totalLabel, total }: { title: string; rows: ReturnType<typeof useRows<MoneyRow>>; currency: Currency; totalLabel: string; total: string }) {
  const name = title.toLowerCase().replace(/s$/, '');
  return (
    <Group title={title}>
      <div className="biz-money">
        {rows.rows.map((r, i) => {
          const bad = Number.isNaN(parseMoney(r.amount, currency));
          return (
            <div className="biz-mrow" key={r.id}>
              <input className="input" aria-label={`${title} row ${i + 1} name`} placeholder="Name" value={r.label} onChange={(e) => rows.update(r.id, { label: e.target.value })} />
              <input className={`input${bad ? ' biz-bad' : ''}`} inputMode="decimal" aria-label={`${title} row ${i + 1} amount`} placeholder="0" value={r.amount} onChange={(e) => rows.update(r.id, { amount: e.target.value })} />
              <RowOps i={i} count={rows.rows.length} onMove={rows.move} onRemove={() => rows.remove(r.id)} name={`${name} ${i + 1}`} />
            </div>
          );
        })}
      </div>
      <div className="biz-total-line">
        <button type="button" className="btn ghost sm" onClick={() => rows.add({ id: newId(), label: '', amount: '' })}>
          Add row
        </button>
        <span>
          {totalLabel} <b>{total}</b>
        </span>
      </div>
    </Group>
  );
}

export function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

function PdfPreview({ model, paper }: { model: DocModel; paper: Paper }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [error, setError] = useState('');
  const [pages, setPages] = useState(1);
  const key = useDebounced(JSON.stringify({ model, paper }), 220);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const el = box.current;
    if (!el || !width) return;
    let stop = false;
    (async () => {
      try {
        const { model: m, paper: p } = JSON.parse(key) as { model: DocModel; paper: Paper };
        const bytes = await buildPdf(m, p);
        const pdf = await openPdf(bytes);
        const scale = (width * Math.min(2, window.devicePixelRatio || 1)) / PAPER_SIZE[p][0];
        const canvases: HTMLCanvasElement[] = [];
        for (let i = 1; i <= pdf.numPages; i++) {
          const c = await renderPage(pdf, i, scale);
          c.setAttribute('role', 'img');
          c.setAttribute('aria-label', `Page ${i} of ${pdf.numPages}`);
          canvases.push(c);
        }
        pdf.loadingTask.destroy().catch(() => {});
        if (stop) return;
        el.replaceChildren(...canvases);
        setPages(pdf.numPages);
        setError('');
      } catch (e) {
        if (!stop) setError(e instanceof Error ? e.message : 'The preview could not be drawn.');
      }
    })();
    return () => {
      stop = true;
    };
  }, [key, width]);

  const [w, h] = PAPER_SIZE[paper];
  return (
    <div className="biz-preview-wrap">
      <div className="biz-preview" ref={box} style={{ minHeight: width ? (width * h) / w : undefined }} />
      <small className="muted">
        Preview{pages > 1 ? `, ${pages} pages` : ''}. The PDF has real, selectable text.
      </small>
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}

export function DocShell({
  editor,
  model,
  paper,
  onPaper,
  filename,
  kind,
  number,
  ready = true,
  problem,
}: {
  editor: ReactNode;
  model: DocModel;
  paper: Paper;
  onPaper: (p: Paper) => void;
  filename: string;
  kind?: string;
  number?: string;
  ready?: boolean;
  problem?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const save = async () => {
    setBusy(true);
    setError('');
    try {
      const bytes = await buildPdf(model, paper);
      const name = filename.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'document';
      downloadBlob(new Blob([bytes as BlobPart], { type: 'application/pdf' }), `${name}.pdf`);
      if (kind && number) markUsed(kind, number);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The PDF could not be made.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="biz">
      <div className="stack biz-editor">{editor}</div>
      <div className="biz-side">
        <div className="biz-bar">
          <Segmented
            label="Paper size"
            value={paper}
            options={[
              { value: 'a4', label: 'A4' },
              { value: 'letter', label: 'US Letter' },
            ]}
            onChange={onPaper}
          />
          <button type="button" className="btn" onClick={save} disabled={busy || !ready}>
            {busy ? 'Making PDF…' : 'Download PDF'}
          </button>
        </div>
        {problem && <Notice tone="error">{problem}</Notice>}
        {error && <Notice tone="error">{error}</Notice>}
        <PdfPreview model={model} paper={paper} />
      </div>
    </div>
  );
}

export function SignatureEditor({ profile, setProfile, show, setShow }: { profile: Profile; setProfile: (fn: (p: Profile) => Profile) => void; show: boolean; setShow: (v: boolean) => void }) {
  return (
    <Group title="Signature">
      <Check checked={show} onChange={setShow}>
        Add a signature block
      </Check>
      {show && (
        <>
          <ImageInput label="Signature image" hint="PNG with a clear background works best" value={profile.signature} onChange={(v) => setProfile((p) => ({ ...p, signature: v }))} />
          <TextInput label="Signed by" value={profile.signer} onChange={(v) => setProfile((p) => ({ ...p, signer: v }))} />
        </>
      )}
    </Group>
  );
}

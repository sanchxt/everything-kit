import { useMemo, useState } from 'react';
import { Field, Segmented } from '../components/ui';
import {
  AccentInput,
  CurrencySelect,
  DocShell,
  EMPTY_PARTY,
  Group,
  ItemsEditor,
  PartyEditor,
  ProfileEditor,
  SignatureEditor,
  TextArea,
  TextInput,
  addDays,
  blankItem,
  formatDate,
  partyLines,
  profileLines,
  today,
  usePrefs,
  useProfile,
  useRows,
  type Item,
  type Party,
} from './biz-doc';
import { computeTotals, formatMoney, formatPct, formatQty, type TaxMode } from './biz-money';
import { amountInWords } from './biz-words';
import { nextNumber } from './biz-store';
import type { Col, DocModel, Section } from './biz-pdf';

type Variant = 'invoice' | 'quote';

const TEXT = {
  invoice: { kind: 'invoice', prefix: 'INV-0001', no: 'Invoice no.', date: 'Issue date', due: 'Due date', titles: ['Invoice', 'Tax Invoice'] },
  quote: { kind: 'quote', prefix: 'QT-0001', no: 'Quote no.', date: 'Date', due: 'Valid until', titles: ['Quote', 'Estimate'] },
} as const;

const rateLabel = (milli: number) => formatPct(milli).replace('%', '');

export default function InvoiceLike({ variant }: { variant: Variant }) {
  const base = TEXT[variant];
  const [profile, setProfile, failed] = useProfile();
  const [prefs, setPrefs] = usePrefs();
  const c = prefs.currency;
  const [title, setTitle] = useState<string>(base.titles[0]);
  const t = variant === 'quote' ? { ...base, no: `${title} no.` } : base;
  const [number, setNumber] = useState(() => nextNumber(t.kind, t.prefix));
  const [date, setDate] = useState(today);
  const [due, setDue] = useState(() => addDays(today(), variant === 'quote' ? 30 : 15));
  const [supply, setSupply] = useState('');
  const [client, setClient] = useState<Party>(EMPTY_PARTY);
  const items = useRows<Item>(() => [blankItem()]);
  const [discountKind, setDiscountKind] = useState<'pct' | 'amt'>('pct');
  const [discount, setDiscount] = useState('');
  const [paid, setPaid] = useState('');
  const [notes, setNotes] = useState('');
  const [showSign, setShowSign] = useState(false);

  const totals = useMemo(
    () => computeTotals(items.rows, c, { discountKind, discount, mode: prefs.taxMode, taxLabel: prefs.taxLabel, paid: variant === 'invoice' ? paid : '' }),
    [items.rows, c, discountKind, discount, prefs.taxMode, prefs.taxLabel, paid, variant],
  );
  const money = (n: number) => formatMoney(n, c);
  const words = amountInWords(totals.total, c);
  const gst = prefs.taxMode !== 'tax';

  const model = useMemo<DocModel>(() => {
    const anyTax = totals.lines.some((l) => l.tax);
    const cols: Col[] = [
      { label: '#', width: 5 },
      { label: 'Description', width: anyTax ? 41 : 49 },
      { label: 'Qty', width: 9, align: 'right' },
      { label: 'Rate', width: 15, align: 'right' },
      ...(anyTax ? [{ label: gst ? 'GST' : prefs.taxLabel.trim().length <= 6 ? prefs.taxLabel.trim() || 'Tax' : 'Tax', width: 9, align: 'right' as const }] : []),
      { label: 'Amount', width: 17, align: 'right' },
    ];
    const rows = items.rows.map((r, i) => {
      const l = totals.lines[i];
      return [String(i + 1), r.desc, formatQty(l.qty), money(l.rate), ...(anyTax ? [l.tax ? formatPct(l.tax) : '—'] : []), money(l.amount)];
    });
    const sum: { label: string; value: string; strong?: boolean }[] = [{ label: 'Subtotal', value: money(totals.subtotal) }];
    if (totals.discount) {
      const pct = discountKind === 'pct' ? ` (${discount.trim().replace(/%$/, '')}%)` : '';
      sum.push({ label: `Discount${pct}`, value: `−${money(totals.discount)}` });
      if (totals.taxes.length) sum.push({ label: 'Taxable amount', value: money(totals.taxable) });
    }
    for (const x of totals.taxes) sum.push({ label: `${x.label} ${rateLabel(x.rate)}%`, value: money(x.amount) });
    sum.push({ label: 'Total', value: money(totals.total), strong: true });
    if (variant === 'invoice' && totals.paid) {
      sum.push({ label: 'Amount paid', value: `−${money(totals.paid)}` });
      sum.push({ label: 'Balance due', value: money(totals.balance), strong: true });
    }
    const sections: Section[] = [
      { kind: 'parties', items: [{ label: variant === 'invoice' ? 'Bill to' : 'Prepared for', name: client.name, lines: partyLines(client, profile.taxName) }] },
      { kind: 'table', table: { cols, rows } },
      { kind: 'totals', rows: sum },
      { kind: 'text', label: 'Amount in words', text: words },
      { kind: 'text', label: 'Notes', text: notes },
      { kind: 'text', label: 'Payment details', text: profile.payment },
      { kind: 'text', label: 'Terms', text: profile.terms },
    ];
    if (showSign) sections.push({ kind: 'sign', image: profile.signature, label: profile.name ? `For ${profile.name}` : 'Authorised signatory', name: profile.signer });
    return {
      title,
      accent: prefs.accent,
      logo: profile.logo || undefined,
      from: { name: profile.name, lines: profileLines(profile) },
      meta: [
        [t.no, number],
        [t.date, formatDate(date)],
        [t.due, formatDate(due)],
        ...(gst && supply.trim() ? [['Place of supply', supply.trim()] as [string, string]] : []),
      ],
      sections,
      fileTitle: `${title} ${number}`.trim(),
    };
  }, [totals, items.rows, client, profile, notes, showSign, title, prefs.accent, prefs.taxLabel, number, date, due, supply, gst, words, discountKind, discount, variant, c]);

  const editor = (
    <>
      <Group title="Document">
        <div className="biz-two">
          {variant === 'quote' ? (
            <Field label="Title">
              <Segmented value={title} options={t.titles} onChange={setTitle} label="Title" />
            </Field>
          ) : (
            <TextInput label="Title" value={title} onChange={setTitle} hint="Use Tax Invoice if you are GST registered" />
          )}
          <TextInput label={t.no} value={number} onChange={setNumber} hint="Goes up by one after each download" />
        </div>
        <div className="biz-two">
          <TextInput label={t.date} type="date" value={date} onChange={setDate} />
          <TextInput label={t.due} type="date" value={due} onChange={setDue} />
        </div>
        <div className="biz-two">
          <CurrencySelect value={c} onChange={(currency) => setPrefs({ currency })} />
          <AccentInput value={prefs.accent} onChange={(accent) => setPrefs({ accent })} />
        </div>
      </Group>
      <ProfileEditor profile={profile} setProfile={setProfile} failed={failed} />
      <PartyEditor title={variant === 'invoice' ? 'Bill to' : 'Prepared for'} party={client} setParty={setClient} taxName={profile.taxName} />
      <Group title="Tax">
        <Field label="How tax is shown">
          <Segmented<TaxMode>
            label="How tax is shown"
            value={prefs.taxMode}
            options={[
              { value: 'tax', label: 'Single tax' },
              { value: 'cgst-sgst', label: 'GST: CGST + SGST' },
              { value: 'igst', label: 'GST: IGST' },
            ]}
            onChange={(taxMode) => setPrefs({ taxMode })}
          />
        </Field>
        {prefs.taxMode === 'tax' ? (
          <TextInput label="Tax name" value={prefs.taxLabel} onChange={(taxLabel) => setPrefs({ taxLabel })} placeholder="GST, VAT, Sales tax" />
        ) : (
          <TextInput label="Place of supply (optional)" value={supply} onChange={setSupply} hint="CGST + SGST within the same state, IGST across states" placeholder="e.g. Karnataka (29)" />
        )}
      </Group>
      <ItemsEditor items={items} currency={c} bad={totals.bad} amounts={totals.lines.map((l) => money(l.amount))} />
      <Group title="Totals">
        <div className="biz-three">
          <Field label="Discount">
            <Segmented
              label="Discount type"
              value={discountKind}
              options={[
                { value: 'pct', label: '%' },
                { value: 'amt', label: c },
              ]}
              onChange={setDiscountKind}
            />
          </Field>
          <TextInput label={discountKind === 'pct' ? 'Discount %' : `Discount (${c})`} value={discount} onChange={setDiscount} inputMode="decimal" placeholder="0" invalid={totals.bad.has('discount')} />
          {variant === 'invoice' && <TextInput label={`Amount paid (${c})`} value={paid} onChange={setPaid} inputMode="decimal" placeholder="0" invalid={totals.bad.has('paid')} />}
        </div>
        <div className="biz-sum" aria-live="polite">
          <div>
            Subtotal <b>{money(totals.subtotal)}</b>
          </div>
          {!!totals.discount && (
            <div>
              Discount <b>−{money(totals.discount)}</b>
            </div>
          )}
          {totals.taxes.map((x) => (
            <div key={`${x.label}${x.rate}`}>
              {x.label} {rateLabel(x.rate)}% <b>{money(x.amount)}</b>
            </div>
          ))}
          <div className="strong">
            Total <b>{money(totals.total)}</b>
          </div>
          {variant === 'invoice' && !!totals.paid && (
            <div className="strong">
              Balance due <b>{money(totals.balance)}</b>
            </div>
          )}
        </div>
        <p className="biz-words">{words}</p>
      </Group>
      <Group title="Notes and terms">
        <TextArea label="Notes" value={notes} onChange={setNotes} rows={2} placeholder="Thank you for your business." />
        <TextArea label="Payment details" value={profile.payment} onChange={(payment) => setProfile((p) => ({ ...p, payment }))} rows={3} hint="Bank account, IFSC, UPI ID. Saved in this browser." />
        <TextArea label="Terms" value={profile.terms} onChange={(terms) => setProfile((p) => ({ ...p, terms }))} rows={2} hint="Saved in this browser." />
      </Group>
      <SignatureEditor profile={profile} setProfile={setProfile} show={showSign} setShow={setShowSign} />
    </>
  );

  return (
    <DocShell
      editor={editor}
      model={model}
      paper={prefs.paper}
      onPaper={(paper) => setPrefs({ paper })}
      filename={number || variant}
      kind={t.kind}
      number={number}
      ready={totals.ok}
      problem={totals.ok ? undefined : 'Some numbers could not be read. Fix the fields marked in red.'}
    />
  );
}

import { useMemo, useState } from 'react';
import { Field } from '../../components/ui';
import {
  AccentInput,
  CurrencySelect,
  DocShell,
  EMPTY_PARTY,
  Group,
  PartyEditor,
  ProfileEditor,
  SignatureEditor,
  TextArea,
  TextInput,
  formatDate,
  partyLines,
  profileLines,
  today,
  usePrefs,
  useProfile,
  type Party,
} from '../../lib/biz-doc';
import { formatMoney, parseMoney } from '../../lib/biz-money';
import { amountInWords } from '../../lib/biz-words';
import { nextNumber } from '../../lib/biz-store';
import type { DocModel, Section } from '../../lib/biz-pdf';

const METHODS = ['Cash', 'Bank transfer', 'UPI', 'Card', 'Cheque', 'Other'];

export default function ReceiptGenerator() {
  const [profile, setProfile, failed] = useProfile();
  const [prefs, setPrefs] = usePrefs();
  const c = prefs.currency;
  const [number, setNumber] = useState(() => nextNumber('receipt', 'RCPT-0001'));
  const [date, setDate] = useState(today);
  const [payer, setPayer] = useState<Party>(EMPTY_PARTY);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('Bank transfer');
  const [purpose, setPurpose] = useState('');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [showSign, setShowSign] = useState(true);

  const minor = parseMoney(amount, c);
  const bad = Number.isNaN(minor) || minor < 0;
  const value = bad ? 0 : minor;
  const words = amountInWords(value, c);

  const model = useMemo<DocModel>(() => {
    const sections: Section[] = [
      { kind: 'parties', items: [{ label: 'Received from', name: payer.name, lines: partyLines(payer, profile.taxName) }] },
      { kind: 'amount', label: 'Amount received', value: formatMoney(value, c), note: words },
      {
        kind: 'pairs',
        rows: [
          ['Payment method', method],
          ['Payment date', formatDate(date)],
          ['For', purpose],
          ['Reference', reference],
        ],
      },
      { kind: 'text', label: 'Notes', text: notes },
    ];
    if (showSign) sections.push({ kind: 'sign', image: profile.signature, label: profile.name ? `For ${profile.name}` : 'Received by', name: profile.signer });
    return {
      title: 'Receipt',
      accent: prefs.accent,
      logo: profile.logo || undefined,
      from: { name: profile.name, lines: profileLines(profile) },
      meta: [
        ['Receipt no.', number],
        ['Date', formatDate(date)],
      ],
      sections,
      fileTitle: `Receipt ${number}`.trim(),
    };
  }, [payer, profile, value, c, words, method, date, purpose, reference, notes, showSign, prefs.accent, number]);

  const editor = (
    <>
      <Group title="Receipt">
        <div className="biz-two">
          <TextInput label="Receipt no." value={number} onChange={setNumber} hint="Goes up by one after each download" />
          <TextInput label="Date" type="date" value={date} onChange={setDate} />
        </div>
        <div className="biz-two">
          <CurrencySelect value={c} onChange={(currency) => setPrefs({ currency })} />
          <TextInput label={`Amount (${c})`} value={amount} onChange={setAmount} inputMode="decimal" placeholder="0" invalid={bad} />
        </div>
        <p className="biz-words">{words}</p>
        <div className="biz-two">
          <Field label="Payment method">
            <select className="select" value={METHODS.includes(method) ? method : 'Other'} onChange={(e) => setMethod(e.target.value === 'Other' ? '' : e.target.value)}>
              {METHODS.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </Field>
          {!METHODS.slice(0, -1).includes(method) && <TextInput label="Method name" value={method} onChange={setMethod} />}
          <TextInput label="Reference (optional)" value={reference} onChange={setReference} placeholder="Transaction ID, cheque no., invoice no." />
        </div>
        <TextInput label="For" value={purpose} onChange={setPurpose} placeholder="e.g. Rent for December 2026" />
        <AccentInput value={prefs.accent} onChange={(accent) => setPrefs({ accent })} />
      </Group>
      <PartyEditor title="Received from" party={payer} setParty={setPayer} taxName={profile.taxName} />
      <ProfileEditor profile={profile} setProfile={setProfile} title="Issued by" failed={failed} />
      <Group title="Notes">
        <TextArea label="Notes" value={notes} onChange={setNotes} rows={2} />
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
      filename={number || 'receipt'}
      kind="receipt"
      number={number}
      ready={!bad}
      problem={bad ? 'The amount could not be read.' : undefined}
    />
  );
}

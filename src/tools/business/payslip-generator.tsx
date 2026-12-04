import { useMemo, useState } from 'react';
import {
  AccentInput,
  CurrencySelect,
  DocShell,
  Group,
  MoneyRows,
  ProfileEditor,
  SignatureEditor,
  TextArea,
  TextInput,
  formatDate,
  newId,
  profileLines,
  today,
  usePrefs,
  useProfile,
  useRows,
  type MoneyRow,
} from '../../lib/biz-doc';
import { formatMoney, parseMoney, type Currency } from '../../lib/biz-money';
import { amountInWords } from '../../lib/biz-words';
import type { DocModel, Section } from '../../lib/biz-pdf';

const row = (label: string, amount = ''): MoneyRow => ({ id: newId(), label, amount });

const EARNINGS = ['Basic', 'House rent allowance (HRA)', 'Special allowance', 'Conveyance allowance'];
const DEDUCTIONS = ['Provident fund (PF)', 'Professional tax', 'Income tax (TDS)'];

function sum(rows: MoneyRow[], c: Currency) {
  return rows.reduce((a, r) => {
    const v = parseMoney(r.amount, c);
    return a + (Number.isNaN(v) ? 0 : v);
  }, 0);
}

const lastMonth = () => {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

export default function PayslipGenerator() {
  const [profile, setProfile, failed] = useProfile();
  const [prefs, setPrefs] = usePrefs();
  const c = prefs.currency;
  const [emp, setEmp] = useState({ name: '', id: '', designation: '', department: '', pan: '', bank: '', joined: '' });
  const [period, setPeriod] = useState(lastMonth);
  const [payDate, setPayDate] = useState(today);
  const [paidDays, setPaidDays] = useState('');
  const [workDays, setWorkDays] = useState('');
  const earnings = useRows<MoneyRow>(() => EARNINGS.map((l) => row(l)));
  const deductions = useRows<MoneyRow>(() => DEDUCTIONS.map((l) => row(l)));
  const [notes, setNotes] = useState('');
  const [showSign, setShowSign] = useState(false);

  const gross = sum(earnings.rows, c);
  const ded = sum(deductions.rows, c);
  const net = gross - ded;
  const bad = [...earnings.rows, ...deductions.rows].some((r) => Number.isNaN(parseMoney(r.amount, c)));
  const words = amountInWords(net, c);
  const set = (k: keyof typeof emp) => (v: string) => setEmp((e) => ({ ...e, [k]: v }));
  const money = (n: number) => formatMoney(n, c);
  const days = paidDays.trim() ? (workDays.trim() ? `${paidDays.trim()} of ${workDays.trim()}` : paidDays.trim()) : '';

  const model = useMemo<DocModel>(() => {
    const listed = (rows: MoneyRow[]) => rows.filter((r) => r.label.trim() || r.amount.trim()).map((r) => [r.label, money(Number.isNaN(parseMoney(r.amount, c)) ? 0 : parseMoney(r.amount, c))]);
    const sections: Section[] = [
      {
        kind: 'pairs',
        rows: [
          ['Employee name', emp.name],
          ['Employee ID', emp.id],
          ['Designation', emp.designation],
          ['Department', emp.department],
          ['Date of joining', formatDate(emp.joined)],
          ['PAN / tax ID', emp.pan],
          ['Bank account', emp.bank],
          ['Paid days', days],
        ],
      },
      {
        kind: 'twin',
        left: { cols: [{ label: 'Earnings', width: 62 }, { label: 'Amount', width: 38, align: 'right' }], rows: listed(earnings.rows), foot: [['Gross earnings', money(gross)]] },
        right: { cols: [{ label: 'Deductions', width: 62 }, { label: 'Amount', width: 38, align: 'right' }], rows: listed(deductions.rows), foot: [['Total deductions', money(ded)]] },
      },
      { kind: 'amount', label: 'Net pay', value: money(net), note: words },
      { kind: 'text', label: 'Notes', text: notes },
    ];
    if (showSign) sections.push({ kind: 'sign', image: profile.signature, label: profile.name ? `For ${profile.name}` : 'Authorised signatory', name: profile.signer });
    return {
      title: 'Payslip',
      accent: prefs.accent,
      logo: profile.logo || undefined,
      from: { name: profile.name, lines: profileLines(profile) },
      meta: [
        ['Pay period', formatDate(period)],
        ['Pay date', formatDate(payDate)],
      ],
      sections,
      footer: showSign ? undefined : 'This payslip is computer generated and does not need a signature.',
      fileTitle: `Payslip ${emp.name} ${formatDate(period)}`.trim(),
    };
  }, [emp, days, earnings.rows, deductions.rows, gross, ded, net, words, notes, showSign, profile, prefs.accent, period, payDate, c]);

  const editor = (
    <>
      <Group title="Pay period">
        <div className="biz-two">
          <TextInput label="Month" type="month" value={period} onChange={setPeriod} />
          <TextInput label="Pay date" type="date" value={payDate} onChange={setPayDate} />
        </div>
        <div className="biz-two">
          <TextInput label="Paid days" value={paidDays} onChange={setPaidDays} inputMode="decimal" placeholder="e.g. 30" />
          <TextInput label="Days in period (optional)" value={workDays} onChange={setWorkDays} inputMode="decimal" placeholder="e.g. 30" />
        </div>
        <div className="biz-two">
          <CurrencySelect value={c} onChange={(currency) => setPrefs({ currency })} />
          <AccentInput value={prefs.accent} onChange={(accent) => setPrefs({ accent })} />
        </div>
      </Group>
      <ProfileEditor profile={profile} setProfile={setProfile} title="Company" failed={failed} />
      <Group title="Employee">
        <TextInput label="Name" value={emp.name} onChange={set('name')} />
        <div className="biz-two">
          <TextInput label="Employee ID" value={emp.id} onChange={set('id')} />
          <TextInput label="Designation" value={emp.designation} onChange={set('designation')} />
        </div>
        <div className="biz-two">
          <TextInput label="Department" value={emp.department} onChange={set('department')} />
          <TextInput label="Date of joining (optional)" type="date" value={emp.joined} onChange={set('joined')} />
        </div>
        <div className="biz-two">
          <TextInput label="PAN / tax ID (optional)" value={emp.pan} onChange={set('pan')} />
          <TextInput label="Bank account" value={emp.bank} onChange={set('bank')} placeholder="XXXX XXXX 4821" hint="Shown exactly as typed. Type only the last digits." />
        </div>
      </Group>
      <MoneyRows title="Earnings" rows={earnings} currency={c} totalLabel="Gross earnings" total={money(gross)} />
      <MoneyRows title="Deductions" rows={deductions} currency={c} totalLabel="Total deductions" total={money(ded)} />
      <Group title="Net pay">
        <div className="biz-sum" aria-live="polite">
          <div>
            Gross earnings <b>{money(gross)}</b>
          </div>
          <div>
            Total deductions <b>−{money(ded)}</b>
          </div>
          <div className="strong">
            Net pay <b>{money(net)}</b>
          </div>
        </div>
        <p className="biz-words">{words}</p>
        <TextArea label="Notes (optional)" value={notes} onChange={setNotes} rows={2} />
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
      filename={`Payslip ${emp.name} ${period}`.trim()}
      ready={!bad}
      problem={bad ? 'Some amounts could not be read. Fix the fields marked in red.' : undefined}
    />
  );
}

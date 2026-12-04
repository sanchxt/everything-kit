import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Actions, Field, Notice, downloadBlob } from '../../components/ui';
import { endOf, isDone, progress, sortExams, split, startOf, toIcs, validExam, type Exam } from '../../lib/student-exams';
import { uid, useStored } from '../../lib/student-store';
import '../../styles/student.css';

const KEY = 'ek:exams';

type Draft = { id: string | null; subject: string; date: string; time: string; end: string; place: string };
const EMPTY: Draft = { id: null, subject: '', date: '', time: '', end: '', place: '' };

function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = setInterval(tick, ms);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [ms]);
  return now;
}

const when = (e: Exam) => {
  const d = new Date(startOf(e));
  const day = d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  if (!e.time) return day;
  const fmt = (ms: number) => new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return `${day}, ${fmt(startOf(e))}${e.end ? ` to ${fmt(endOf(e))}` : ''}`;
};

function leftText(e: Exam, now: number) {
  const ms = startOf(e) - now;
  if (!e.time && ms <= 0) return 'Today';
  const { days, hours, minutes } = split(ms);
  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'exam';

export default function ExamCountdown() {
  const [exams, setExams] = useStored<Exam[]>(KEY, [], (v) => (Array.isArray(v) ? v.map(validExam).filter((e): e is Exam => !!e) : []));
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [error, setError] = useState('');
  const now = useNow();

  const sorted = useMemo(() => sortExams(exams), [exams]);
  const upcoming = sorted.filter((e) => !isDone(e, now));
  const done = sorted.filter((e) => isDone(e, now)).reverse();
  const next = upcoming[0];

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    const subject = draft.subject.trim();
    if (!subject || !draft.date) return setError('Add a subject and a date.');
    if (draft.end && !draft.time) return setError('Add a start time, or clear the end time.');
    if (draft.end && draft.time && draft.end <= draft.time) return setError('The end time must be after the start time.');
    setError('');
    const fields = { subject, date: draft.date, time: draft.time, end: draft.end, place: draft.place.trim() };
    setExams((list) => (draft.id ? list.map((e) => (e.id === draft.id ? { ...e, ...fields } : e)) : [...list, { id: uid(), created: Date.now(), ...fields }]));
    setDraft(EMPTY);
  };

  const edit = (e: Exam) => {
    setDraft({ id: e.id, subject: e.subject, date: e.date, time: e.time, end: e.end, place: e.place });
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const remove = (e: Exam) => {
    setExams((list) => list.filter((x) => x.id !== e.id));
    if (draft.id === e.id) setDraft(EMPTY);
  };

  const ics = (list: Exam[], name: string) => downloadBlob(new Blob([toIcs(list)], { type: 'text/calendar;charset=utf-8' }), name);

  const row = (e: Exam, isDoneRow: boolean) => (
    <li key={e.id} className={`stu-exam${isDoneRow ? ' done' : e === next ? ' soon' : ''}`}>
      <div>
        <h3>{e.subject}</h3>
        <p className="meta">
          {when(e)}
          {e.place && ` · ${e.place}`}
        </p>
      </div>
      <span className="left">{isDoneRow ? 'Done' : leftText(e, now)}</span>
      {!isDoneRow && (
        <span className="stu-bar" role="progressbar" aria-label={`Time passed towards ${e.subject}`} aria-valuenow={Math.round(progress(e, now) * 100)} aria-valuemin={0} aria-valuemax={100}>
          <i style={{ width: `${progress(e, now) * 100}%` }} />
        </span>
      )}
      <span className="ops">
        {!isDoneRow && (
          <>
            <button type="button" className="linkish" onClick={() => edit(e)}>
              Edit
            </button>
            <button type="button" className="linkish" onClick={() => ics([e], `${slug(e.subject)}-exam.ics`)}>
              Add to calendar
            </button>
          </>
        )}
        <button type="button" className="linkish" onClick={() => remove(e)}>
          Delete
        </button>
      </span>
    </li>
  );

  const clock = next ? split(startOf(next) - now) : null;

  return (
    <div className="stack">
      <form className="stack tight" onSubmit={submit}>
        <div className="stu-exam-form">
          <Field label="Subject">
            <input className="input" value={draft.subject} placeholder="Physics" onChange={(e) => set('subject', e.target.value)} />
          </Field>
          <Field label="Date">
            <input className="input" type="date" value={draft.date} onChange={(e) => set('date', e.target.value)} />
          </Field>
          <Field label="Start time">
            <input className="input" type="time" value={draft.time} onChange={(e) => set('time', e.target.value)} />
          </Field>
          <Field label="End time">
            <input className="input" type="time" value={draft.end} disabled={!draft.time} onChange={(e) => set('end', e.target.value)} />
          </Field>
          <Field label="Place">
            <input className="input" value={draft.place} placeholder="Hall 3" onChange={(e) => set('place', e.target.value)} />
          </Field>
        </div>
        <Actions>
          <button type="submit" className="btn">
            {draft.id ? 'Save changes' : 'Add exam'}
          </button>
          {draft.id && (
            <button type="button" className="btn ghost" onClick={() => setDraft(EMPTY)}>
              Cancel
            </button>
          )}
        </Actions>
        {error && <Notice tone="error">{error}</Notice>}
        <p className="muted small">Times and place are optional. Without a start time the count runs to the start of the day. The calendar entry lasts 3 hours unless you set an end time.</p>
      </form>

      {next && clock && (
        <section className="stu-next" aria-live="off">
          <span className="result-label">Next exam</span>
          <h2>{next.subject}</h2>
          <p className="muted">
            {when(next)}
            {next.place && ` · ${next.place}`}
          </p>
          {!next.time && startOf(next) <= now ? (
            <p className="result">Today</p>
          ) : (
            <div className="stu-clock">
              {(
                [
                  ['days', clock.days],
                  ['hours', clock.hours],
                  ['minutes', clock.minutes],
                  ['seconds', clock.seconds],
                ] as const
              ).map(([label, n]) => (
                <div key={label}>
                  <b>{label === 'days' ? n : String(n).padStart(2, '0')}</b>
                  <span>{n === 1 ? label.slice(0, -1) : label}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {upcoming.length > 0 && (
        <section className="stack tight">
          <div className="stu-bib-head">
            <h2>Coming up</h2>
            <button type="button" className="btn ghost sm" onClick={() => ics(upcoming, 'exams.ics')}>
              Export all to calendar (.ics)
            </button>
          </div>
          <ol className="stu-exams">{upcoming.map((e) => row(e, false))}</ol>
        </section>
      )}

      {done.length > 0 && (
        <section className="stack tight">
          <div className="stu-bib-head">
            <h2>Done</h2>
            <button type="button" className="linkish" onClick={() => setExams((list) => list.filter((e) => !isDone(e, Date.now())))}>
              Clear done
            </button>
          </div>
          <ol className="stu-exams">{done.map((e) => row(e, true))}</ol>
        </section>
      )}

      {!exams.length && <p className="muted">Add your first exam above. Exams are saved in this browser only.</p>}
    </div>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Field, Notice, Segmented, Stat, Stats } from '../../components/ui';
import {
  DEFAULTS,
  PHASE_LABEL,
  advance,
  cleanSettings,
  cleanTimer,
  clock,
  initial,
  jump,
  lengthMs,
  pause,
  remaining,
  reset,
  skip,
  start,
  type Finish,
  type Phase,
  type Settings,
  type Timer,
} from '../../lib/student-pomodoro';
import { localIsoDate, readJson, useStored } from '../../lib/student-store';
import '../../styles/student.css';

const K = {
  settings: 'ek:pomodoro-settings',
  timer: 'ek:pomodoro-timer',
  task: 'ek:pomodoro-task',
  today: 'ek:pomodoro-today',
  sound: 'ek:pomodoro-sound',
  notify: 'ek:pomodoro-notify',
};

type Today = { date: string; count: number; minutes: number };

const cleanToday = (v: unknown): Today => {
  const o = v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  return {
    date: typeof o.date === 'string' ? o.date : localIsoDate(),
    count: typeof o.count === 'number' && o.count >= 0 ? Math.floor(o.count) : 0,
    minutes: typeof o.minutes === 'number' && o.minutes >= 0 ? o.minutes : 0,
  };
};

const canNotify = () => typeof window !== 'undefined' && 'Notification' in window;

let audio: AudioContext | null = null;

function getAudio() {
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  audio ??= new Ctor();
  if (audio.state === 'suspended') audio.resume().catch(() => {});
  return audio;
}

function chime() {
  const ctx = getAudio();
  if (!ctx) return;
  const t0 = ctx.currentTime + 0.05;
  [523.25, 659.25, 783.99].forEach((f, i) => {
    const at = t0 + i * 0.22;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = f;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.16, at + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 1.4);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + 1.5);
  });
}

function Minutes({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText((t) => (+t === value ? t : String(value))), [value]);
  return (
    <Field label={label}>
      <input
        className="input"
        type="number"
        inputMode="decimal"
        min={0.05}
        max={600}
        step="any"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          const n = parseFloat(e.target.value);
          if (Number.isFinite(n) && n >= 0.05) onChange(Math.min(600, n));
        }}
      />
    </Field>
  );
}

export default function PomodoroTimer() {
  const [settings, setSettings] = useStored<Settings>(K.settings, DEFAULTS, cleanSettings);
  const [timer, setTimerState] = useStored<Timer>(K.timer, initial(DEFAULTS), (v) => cleanTimer(v, cleanSettings(readJson(K.settings, DEFAULTS))));
  const [task, setTask] = useStored<string>(K.task, '', (v) => (typeof v === 'string' ? v.slice(0, 120) : ''));
  const [today, setToday] = useStored<Today>(K.today, { date: localIsoDate(), count: 0, minutes: 0 }, cleanToday);
  const [sound, setSound] = useStored<boolean>(K.sound, true, (v) => v !== false);
  const [notify, setNotify] = useStored<boolean>(K.notify, false, (v) => v === true && canNotify() && Notification.permission === 'granted');
  const [now, setNow] = useState(() => Date.now());
  const [note, setNote] = useState('');

  const timerRef = useRef(timer);
  const live = useRef({ settings, sound, notify });
  live.current = { settings, sound, notify };

  const commit = useCallback(
    (t: Timer) => {
      timerRef.current = t;
      setTimerState(t);
    },
    [setTimerState],
  );

  const finished = useCallback(
    (events: Finish[], next: Timer) => {
      const focus = events.filter((e) => e.phase === 'focus');
      if (focus.length) {
        setToday((d) => {
          let cur = d;
          for (const f of focus) {
            const day = localIsoDate(new Date(f.at));
            cur = cur.date === day ? { date: day, count: cur.count + 1, minutes: cur.minutes + f.minutes } : { date: day, count: 1, minutes: f.minutes };
          }
          return cur;
        });
      }
      const last = events[events.length - 1];
      if (live.current.sound) chime();
      if (live.current.notify && canNotify() && Notification.permission === 'granted') {
        try {
          new Notification(`${PHASE_LABEL[last.phase]} done`, {
            body: `${next.running ? 'Started' : 'Next'}: ${PHASE_LABEL[next.phase]}, ${clock(lengthMs(live.current.settings, next.phase))}`,
            tag: 'ek-pomodoro',
          });
        } catch {}
      }
    },
    [setToday],
  );

  const tick = useCallback(() => {
    const n = Date.now();
    setNow(n);
    const { timer: next, finished: events } = advance(timerRef.current, live.current.settings, n);
    if (events.length) {
      commit(next);
      finished(events, next);
    }
  }, [commit, finished]);

  useEffect(() => {
    tick();
    const id = setInterval(tick, 200);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('focus', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('focus', tick);
    };
  }, [tick]);

  const toggle = useCallback(() => {
    const n = Date.now();
    const t = timerRef.current;
    if (!t.running) getAudio();
    commit(t.running ? pause(t, n) : start(t, n));
    setNow(n);
  }, [commit]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' && e.key !== ' ') return;
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON|A|SUMMARY)$/.test(el.tagName) || el.closest('[role="button"],[role="radio"],[role="dialog"]'))) return;
      e.preventDefault();
      toggle();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggle]);

  const baseTitle = useRef<string | null>(null);
  const left = remaining(timer, now);
  useEffect(() => {
    if (timer.running) {
      if (baseTitle.current === null) baseTitle.current = document.title;
      document.title = `${clock(left)} ${PHASE_LABEL[timer.phase]}`;
    } else if (baseTitle.current !== null) {
      document.title = baseTitle.current;
      baseTitle.current = null;
    }
  }, [timer.running, timer.phase, left]);
  useEffect(
    () => () => {
      if (baseTitle.current !== null) document.title = baseTitle.current;
    },
    [],
  );

  const changeSettings = (patch: Partial<Settings>) => {
    const next = cleanSettings({ ...settings, ...patch });
    setSettings(next);
    live.current = { ...live.current, settings: next };
    const t = timerRef.current;
    if (!t.running) commit({ ...t, round: Math.min(t.round, next.every), left: t.left === lengthMs(settings, t.phase) || t.left > lengthMs(next, t.phase) ? lengthMs(next, t.phase) : t.left });
    else if (t.round > next.every) commit({ ...t, round: next.every });
  };

  const turnNotify = async (on: boolean) => {
    setNote('');
    if (!on) return setNotify(false);
    if (!canNotify()) return setNote('This browser does not support notifications.');
    const result = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (result === 'granted') setNotify(true);
    else {
      setNotify(false);
      setNote('Notifications are blocked for this site. You can allow them in the browser’s site settings.');
    }
  };

  const total = lengthMs(settings, timer.phase);
  const done = 1 - left / total;
  const isToday = today.date === localIsoDate(new Date(now));
  const count = isToday ? today.count : 0;
  const minutes = isToday ? today.minutes : 0;

  return (
    <div className="stu-pomo">
      <div className="stack">
        <div className={`stu-dial ${timer.phase === 'focus' ? 'focus' : 'break'}`}>
          <Segmented<Phase>
            label="Timer"
            value={timer.phase}
            onChange={(p) => {
              commit(jump(timerRef.current, settings, p));
              setNow(Date.now());
            }}
            options={[
              { value: 'focus', label: 'Focus' },
              { value: 'short', label: 'Short break' },
              { value: 'long', label: 'Long break' },
            ]}
          />
          <div className="stu-time" role="timer" aria-live="off" aria-label={`${PHASE_LABEL[timer.phase]}, ${clock(left)} left`}>
            {clock(left)}
          </div>
          <p className="stu-task">{task.trim() || (timer.phase === 'focus' ? 'Focus time' : 'Take a break')}</p>
          <div className="stu-ring" aria-hidden="true">
            <i style={{ width: `${Math.min(100, Math.max(0, done * 100))}%` }} />
          </div>
          <div className="stu-dots" aria-label={`Session ${timer.round} of ${settings.every} before a long break`} role="img">
            {Array.from({ length: settings.every }, (_, i) => {
              const n = i + 1;
              const cls = n < timer.round || (n === timer.round && timer.phase !== 'focus') ? 'done' : n === timer.round ? 'now' : '';
              return <i key={i} className={cls} />;
            })}
          </div>
          <div className="actions" style={{ justifyContent: 'center' }}>
            <button type="button" className="btn stu-big-btn" onClick={toggle}>
              {timer.running ? 'Pause' : left < total ? 'Resume' : 'Start'}
            </button>
            <button
              type="button"
              className="btn ghost"
              onClick={() => {
                commit(reset(timerRef.current, settings));
                setNow(Date.now());
              }}
            >
              Reset
            </button>
            <button
              type="button"
              className="btn ghost"
              onClick={() => {
                const n = Date.now();
                commit(skip(timerRef.current, settings, n));
                setNow(n);
              }}
            >
              Skip
            </button>
          </div>
          <p className="muted small">
            Press <kbd>Space</kbd> to start or pause
          </p>
        </div>
        <Stats>
          <Stat label="Sessions today" value={count} />
          <Stat label="Focus minutes today" value={Math.round(minutes * 10) / 10} />
          <Stat label="Until long break" value={settings.every - timer.round + (timer.phase === 'focus' ? 1 : 0)} />
        </Stats>
      </div>

      <div className="stack">
        <Field label="Working on (optional)">
          <input className="input" value={task} maxLength={120} placeholder="Chapter 4 revision" onChange={(e) => setTask(e.target.value)} />
        </Field>
        <div className="stu-three">
          <Minutes label="Focus (min)" value={settings.focus} onChange={(v) => changeSettings({ focus: v })} />
          <Minutes label="Short break (min)" value={settings.short} onChange={(v) => changeSettings({ short: v })} />
          <Minutes label="Long break (min)" value={settings.long} onChange={(v) => changeSettings({ long: v })} />
        </div>
        <Field label="Long break after every">
          <select className="select" value={settings.every} onChange={(e) => changeSettings({ every: +e.target.value })}>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n} {n === 1 ? 'session' : 'sessions'}
              </option>
            ))}
          </select>
        </Field>
        <Check checked={settings.auto} onChange={(v) => changeSettings({ auto: v })}>
          Start the next timer by itself
        </Check>
        <Check
          checked={sound}
          onChange={(v) => {
            setSound(v);
            if (v) chime();
          }}
        >
          Play a soft sound at the end
        </Check>
        <Check checked={notify} onChange={turnNotify}>
          Show a notification at the end
        </Check>
        {note && <Notice>{note}</Notice>}
        <div className="actions">
          <button type="button" className="linkish" onClick={() => setToday({ date: localIsoDate(), count: 0, minutes: 0 })}>
            Reset today’s count
          </button>
          <button type="button" className="linkish" onClick={() => changeSettings({ ...DEFAULTS, auto: settings.auto })}>
            Back to 25 / 5 / 15
          </button>
        </div>
        <p className="muted small">Time is measured from the clock, so it stays right when this tab is in the background. Browsers may delay the sound in a background tab by up to a minute.</p>
      </div>
    </div>
  );
}

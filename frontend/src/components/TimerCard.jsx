import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import Icon from '../ui/Icon';
import { SwipeRow } from '../ui/primitives';
import { haptic } from '../ui/haptics';
import { AnimatedTimerDisplay, GlassIconButton, openContextMenu, springs, useLongPress } from '../ui/glass';

const MODIFIERS = [
  { label: '+10s', seconds: 10, icon: 'plus' },
  { label: '+1m', seconds: 60, icon: 'plus' },
  { label: '−10s', seconds: -10, icon: 'minus' },
  { label: '−1m', seconds: -60, icon: 'minus' },
];

function useRemaining(timer) {
  const compute = () => Math.max(0, timer.endTime - Math.floor(Date.now() / 1000));
  const [remaining, setRemaining] = useState(compute);
  useEffect(() => {
    setRemaining(compute());
    if (timer.completed) return undefined;
    const interval = setInterval(() => {
      const left = compute();
      setRemaining(left);
      if (left === 0) { clearInterval(interval); haptic('warning'); }
    }, 1000);
    return () => clearInterval(interval);
  }, [timer.endTime, timer.completed]); // eslint-disable-line react-hooks/exhaustive-deps
  return remaining;
}

function ProgressRing({ progress, state, size = 52, stroke = 4 }) {
  const r = (size - stroke) / 2 - 1;
  const c = 2 * Math.PI * r;
  return (
    <svg className={`timer-ring ring-${state}`} viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden="true">
      <circle className="ring-track" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} />
      <motion.circle
        className="ring-value"
        cx={size / 2} cy={size / 2} r={r}
        strokeWidth={stroke}
        strokeDasharray={c}
        initial={false}
        animate={{ strokeDashoffset: state === 'done' ? 0 : c * (1 - progress) }}
        transition={springs.smooth}
      />
    </svg>
  );
}

function describe(timer, remaining, t, lang) {
  const done = timer.completed || remaining === 0;
  const finishing = !done && remaining <= 30;
  const state = done ? 'done' : finishing ? 'finishing' : 'running';
  const total = Math.max(1, timer.endTime - (timer.createdAt || timer.endTime));
  const progress = Math.min(1, Math.max(0, remaining / total));
  const endLabel = new Date(timer.endTime * 1000).toLocaleString(lang === 'zh' ? 'zh-CN' : undefined, {
    month: remaining > 86400 || done ? 'short' : undefined,
    day: remaining > 86400 || done ? 'numeric' : undefined,
    hour: 'numeric',
    minute: '2-digit',
  });
  const meta = done ? t.endedAt(endLabel) : finishing ? t.finishing : t.endsAt(endLabel);
  return { done, finishing, state, progress, meta };
}

function timerMenu(timer, done, onModify, onDelete, t) {
  return (point) => openContextMenu({
    ...point,
    label: timer.name,
    items: [
      ...(done ? [] : MODIFIERS.map((mod) => ({ label: mod.label, icon: mod.icon, onSelect: () => onModify(timer.id, mod.seconds) }))),
      !done && '-',
      { label: done ? t.deleteBtn : t.stopTimer, icon: done ? 'trash' : 'stop', destructive: true, onSelect: () => onDelete(timer.id) },
    ],
  });
}

/** The soonest-ending timer, Clock-app style: a large ring with the countdown inside. */
export function TimerHero({ timer, onDelete, onModify, t, lang }) {
  const remaining = useRemaining(timer);
  const { done, state, progress, meta } = describe(timer, remaining, t, lang);
  const longPress = useLongPress(timerMenu(timer, done, onModify, onDelete, t));
  return (
    <motion.section
      layout
      className={`timer-hero state-${state}`}
      style={{ '--timer-color': timer.color || 'var(--accent)' }}
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={springs.smooth}
      aria-label={timer.name}
    >
      <div className="timer-hero-dial" {...longPress}>
        <ProgressRing progress={progress} state={state} size={268} stroke={7} />
        <div className="timer-hero-center">
          <AnimatePresence mode="popLayout" initial={false}>
            {done ? (
              <motion.span key="done" className="timer-hero-done" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={springs.bouncy}>
                <Icon name="check" size={56} weight={2.4} /> {t.done}
              </motion.span>
            ) : (
              <motion.span key="time" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, scale: 0.9 }}>
                <AnimatedTimerDisplay className="timer-hero-time" seconds={remaining} live={state === 'finishing' ? 'polite' : 'off'} />
              </motion.span>
            )}
          </AnimatePresence>
          <span className="timer-hero-name"><span className="timer-dot" />{timer.name}</span>
          <span className="timer-hero-meta">{meta}</span>
        </div>
      </div>
      <div className="timer-hero-controls">
        <div className="timer-control">
          <GlassIconButton icon={done ? 'trash' : 'stop'} size={76} iconSize={26} label={done ? t.deleteLabel(timer.name) : t.stopTimerLabel(timer.name)}
            className="timer-stop" onClick={() => { haptic('medium'); onDelete(timer.id); }} />
          <span className="timer-control-label">{done ? t.deleteBtn : t.stopTimer}</span>
        </div>
        {!done && (
          <div className="timer-control">
            <GlassIconButton tint size={76} label={t.addMinuteLabel(timer.name)} className="timer-add" onClick={() => onModify(timer.id, 60)}>
              <span className="timer-add-text">+1:00</span>
            </GlassIconButton>
            <span className="timer-control-label">{t.addMinute}</span>
          </div>
        )}
      </div>
    </motion.section>
  );
}

/** A row in the timer list: countdown first, details second, a compact ring + stop. */
export default function TimerCard({ timer, onDelete, onModify, t, lang }) {
  const remaining = useRemaining(timer);
  const { done, finishing, state, progress, meta } = describe(timer, remaining, t, lang);
  const longPress = useLongPress(timerMenu(timer, done, onModify, onDelete, t));

  return (
    <motion.div layout="position" transition={springs.snappy}
      initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }}>
      <SwipeRow onDelete={() => onDelete(timer.id)} deleteLabel={t.swipeDelete}>
        <div className={`timer-row state-${state}`} style={{ '--timer-color': timer.color || 'var(--accent)' }} {...longPress}>
          <div className="timer-text">
            {done
              ? <span className="timer-time is-done">{t.done}</span>
              : <AnimatedTimerDisplay className="timer-time" seconds={remaining} live={finishing ? 'polite' : 'off'} />}
            <span className="timer-meta">
              <span className="timer-dot" />
              <span className="timer-name">{timer.name}</span>
              <span className="timer-end">{meta}</span>
            </span>
          </div>
          <div className="timer-row-control">
            <ProgressRing progress={progress} state={state} size={54} stroke={3.5} />
            {done ? (
              <span className="timer-row-check" aria-hidden="true"><Icon name="check" size={20} weight={2.8} /></span>
            ) : (
              <motion.button type="button" className="timer-row-stop" whileTap={{ scale: 0.86 }} transition={springs.interactive}
                aria-label={t.stopTimerLabel(timer.name)} onClick={() => { haptic('medium'); onDelete(timer.id); }}>
                <Icon name="stop" size={16} />
              </motion.button>
            )}
          </div>
        </div>
      </SwipeRow>
    </motion.div>
  );
}


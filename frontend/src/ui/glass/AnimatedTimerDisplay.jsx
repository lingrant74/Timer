import { AnimatePresence, motion } from 'motion/react';
import { springs } from './tokens';

/** h:mm:ss / m:ss / Nd hh:mm:ss, like the Clock app. */
export function formatDuration(totalSeconds) {
  const s = Math.max(0, Math.round(totalSeconds));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n) => String(n).padStart(2, '0');
  if (d > 0) return `${d}d ${pad(h)}:${pad(m)}:${pad(sec)}`;
  if (h > 0) return `${h}:${pad(m)}:${pad(sec)}`;
  return `${pad(m)}:${pad(sec)}`;
}

/**
 * AnimatedTimerDisplay — tabular numerals where only the digits that change roll
 * (down when counting down, up when counting up). Screen readers get one label.
 */
export function AnimatedTimerDisplay({ seconds, text, direction = 'down', className = '', label, live = 'off' }) {
  const value = text ?? formatDuration(seconds);
  const chars = [...value];
  const dy = direction === 'down' ? -1 : 1;
  return (
    <span className={`animated-timer ${className}`} role="timer" aria-live={live} aria-label={label || value}>
      {chars.map((char, index) => {
        const isDigit = /\d/.test(char);
        // Key from the right so h:mm:ss → mm:ss keeps the seconds stable.
        const slot = chars.length - index;
        if (!isDigit) return <span key={`sep-${slot}`} className="animated-timer-sep" aria-hidden="true">{char}</span>;
        return (
          <span key={`slot-${slot}`} className="animated-timer-slot" aria-hidden="true">
            <AnimatePresence initial={false} mode="popLayout">
              <motion.span
                key={char}
                className="animated-timer-digit"
                initial={{ y: `${dy * 0.55}em`, opacity: 0, filter: 'blur(3px)' }}
                animate={{ y: 0, opacity: 1, filter: 'blur(0px)' }}
                exit={{ y: `${-dy * 0.55}em`, opacity: 0, filter: 'blur(3px)' }}
                transition={springs.snappy}
              >
                {char}
              </motion.span>
            </AnimatePresence>
          </span>
        );
      })}
    </span>
  );
}

export default AnimatedTimerDisplay;

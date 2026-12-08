import { useEffect, useRef, useState } from 'react';
import { NAV_VARIANT } from './glass/navVariant';

/**
 * ?bench=1 — tiny live FPS meter so the user can check smoothness on a real iPhone.
 * Samples requestAnimationFrame deltas over a rolling 1 s window. Adds no work beyond one rAF loop.
 */
export default function BenchOverlay() {
  const [stats, setStats] = useState({ fps: 0, low: 0, worst: 0 });
  const ref = useRef({ frames: [], last: performance.now() });
  useEffect(() => {
    let id;
    const loop = (now) => {
      const s = ref.current;
      const dt = now - s.last;
      s.last = now;
      s.frames.push(dt);
      if (s.frames.length > 240) s.frames.shift();
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    const iv = setInterval(() => {
      const f = ref.current.frames.filter((d) => d > 0 && d < 1000);
      if (!f.length) return;
      const sorted = [...f].sort((a, b) => a - b);
      const avg = f.reduce((a, b) => a + b, 0) / f.length;
      const p95 = sorted[Math.floor(sorted.length * 0.95)];
      setStats({ fps: Math.round(1000 / avg), low: Math.round(1000 / p95), worst: Math.round(sorted[sorted.length - 1]) });
    }, 500);
    return () => { cancelAnimationFrame(id); clearInterval(iv); };
  }, []);
  return (
    <div className="bench-overlay" aria-hidden="true">
      <b>{stats.fps}</b> fps · 1% low {stats.low} · worst {stats.worst} ms · nav {NAV_VARIANT}
    </div>
  );
}

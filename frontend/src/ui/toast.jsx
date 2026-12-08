import { useEffect, useState } from 'react';
import Icon from './Icon';

// Minimal global toast (iOS HUD style). Call toast('Saved') from anywhere.
const listeners = new Set();
let nextId = 1;

export function toast(message, { tone = 'default', icon } = {}) {
  const item = { id: nextId++, message, tone, icon };
  listeners.forEach((listener) => listener(item));
}

export function ToastHost() {
  const [item, setItem] = useState(null);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const listener = (next) => { setLeaving(false); setItem(next); };
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, []);

  useEffect(() => {
    if (!item) return undefined;
    const hide = setTimeout(() => setLeaving(true), 2000);
    const remove = setTimeout(() => setItem(null), 2300);
    return () => { clearTimeout(hide); clearTimeout(remove); };
  }, [item]);

  return (
    <div className="toast-region" role="status" aria-live="polite">
      {item && (
        <div key={item.id} className={`toast glass toast-${item.tone} ${leaving ? 'is-leaving' : ''}`}>
          <Icon name={item.icon || (item.tone === 'error' ? 'exclamation' : 'checkCircle')} size={18} />
          <span>{item.message}</span>
        </div>
      )}
    </div>
  );
}

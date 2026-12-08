import { useState } from 'react';
import Icon from '../ui/Icon';
import { haptic } from '../ui/haptics';

const ACCESS_CODE = '806228';

export default function AccessGate({ t, onUnlock }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState(false);

  function submit(event) {
    event.preventDefault();
    if (code !== ACCESS_CODE) {
      haptic('warning');
      setError(true);
      setCode('');
      return;
    }
    haptic('success');
    localStorage.setItem('appAccessGranted', 'true');
    onUnlock();
  }

  return (
    <main className="access-gate">
      <form className={`access-card ${error ? 'is-error' : ''}`} onSubmit={submit}>
        <span className="access-icon" aria-hidden="true"><Icon name="lock" size={30} weight={2} /></span>
        <h1>{t.accessTitle}</h1>
        <p>{t.accessDescription}</p>
        <label htmlFor="access-code" className="visually-hidden">{t.accessCodeLabel}</label>
        <div className="access-dots" aria-hidden="true">
          {Array.from({ length: 6 }, (_, i) => <span key={i} className={i < code.length ? 'is-filled' : ''} />)}
        </div>
        <input
          id="access-code"
          className="access-input"
          type="password"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="one-time-code"
          maxLength="6"
          value={code}
          onChange={(event) => {
            setCode(event.target.value.replace(/\D/g, '').slice(0, 6));
            setError(false);
          }}
          placeholder={t.accessCodeLabel}
          autoFocus
        />
        <p className="access-error" role="alert">{error ? t.accessIncorrect : ''}</p>
        <button type="submit" className="btn btn-filled btn-large" disabled={code.length !== 6}>
          {t.accessContinue}
        </button>
      </form>
    </main>
  );
}

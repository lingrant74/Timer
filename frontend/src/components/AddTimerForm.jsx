import { useState } from 'react';
import Icon from '../ui/Icon';
import { haptic } from '../ui/haptics';
import { AnimatedTimerDisplay, GlassButton } from '../ui/glass';

const DURATION_PRESETS = [
  { id: '1d', seconds: 86400, labelKey: 'preset1Day' },
  { id: '2d', seconds: 172800, labelKey: 'preset2Days' },
  { id: '3d', seconds: 259200, labelKey: 'preset3Days' },
  { id: '1w', seconds: 604800, labelKey: 'preset1Week' },
  { id: '1mo', seconds: 2592000, labelKey: 'preset1Month' },
  { id: '3mo', seconds: 7776000, labelKey: 'preset3Months' },
];

const COLORS = ['#0a84ff', '#30d158', '#ff9f0a', '#ff453a', '#bf5af2', '#ff375f'];

export default function AddTimerForm({ onAdd, t }) {
  const [name, setName] = useState('');
  const [hours, setHours] = useState('');
  const [minutes, setMinutes] = useState('');
  const [seconds, setSeconds] = useState('');
  const [selectedPreset, setSelectedPreset] = useState('custom');
  const [color, setColor] = useState(COLORS[0]);
  const [nameError, setNameError] = useState('');
  const [durationError, setDurationError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    let valid = true;

    if (!name.trim()) { setNameError(t.errorNoName); valid = false; } else { setNameError(''); }

    const preset = DURATION_PRESETS.find((item) => item.id === selectedPreset);
    const h = parseInt(hours || '0', 10);
    const m = parseInt(minutes || '0', 10);
    const s = parseInt(seconds || '0', 10);
    const total = preset ? preset.seconds : h * 3600 + m * 60 + s;

    if (total <= 0) { setDurationError(t.errorNoDuration); valid = false; } else { setDurationError(''); }

    if (!valid) { haptic('warning'); return; }

    setSubmitting(true);
    const ok = await onAdd({ name: name.trim(), durationSeconds: total, color });
    setSubmitting(false);
    if (ok === false) return;
    setName(''); setHours(''); setMinutes(''); setSeconds('');
    setSelectedPreset('custom');
  }

  const previewPreset = DURATION_PRESETS.find((item) => item.id === selectedPreset);
  const previewSeconds = previewPreset
    ? previewPreset.seconds
    : (parseInt(hours || '0', 10) || 0) * 3600 + (parseInt(minutes || '0', 10) || 0) * 60 + (parseInt(seconds || '0', 10) || 0);

  const durationField = (value, setValue, label, max) => (
    <label className="duration-field">
      <input
        type="number"
        inputMode="numeric"
        placeholder="0"
        min="0"
        max={max}
        value={value}
        onChange={(e) => { setValue(e.target.value); setDurationError(''); }}
        aria-label={label}
        aria-invalid={Boolean(durationError)}
      />
      <span>{label}</span>
    </label>
  );

  return (
    <form className="add-timer-form" onSubmit={handleSubmit} noValidate>
      <div className="list-group">
        <div className="list-body">
          <label className="row field-row">
            <span className="visually-hidden">{t.name}</span>
            <input
              type="text"
              className="field-input field-input-large"
              placeholder={t.namePlaceholder}
              value={name}
              onChange={(e) => { setName(e.target.value); setNameError(''); }}
              aria-invalid={Boolean(nameError)}
              maxLength={60}
              autoComplete="off"
              autoCorrect="off"
              enterKeyHint="done"
            />
          </label>
        </div>
        {nameError && <p className="list-footer field-error" role="alert">{nameError}</p>}
      </div>

      <div className="duration-preview" style={{ '--timer-color': color }} aria-hidden="true">
        <AnimatedTimerDisplay seconds={previewSeconds} direction="up" />
      </div>

      <div className="list-group">
        <h3 className="list-header">{t.duration}</h3>
        <div className="preset-grid" role="radiogroup" aria-label={t.chooseDuration}>
          {[...DURATION_PRESETS, { id: 'custom', labelKey: 'presetCustom' }].map((preset) => (
            <button
              key={preset.id}
              type="button"
              role="radio"
              aria-checked={selectedPreset === preset.id}
              className={`preset-btn ${selectedPreset === preset.id ? 'is-selected' : ''}`}
              onClick={() => { haptic(); setSelectedPreset(preset.id); setDurationError(''); }}
            >
              {t[preset.labelKey]}
            </button>
          ))}
        </div>
        <div className={`collapsible ${selectedPreset === 'custom' ? 'is-open' : ''}`} inert={selectedPreset === 'custom' ? undefined : ''}>
          <div className="collapsible-inner">
            <div className="duration-row">
              {durationField(hours, setHours, t.hr, 99)}
              {durationField(minutes, setMinutes, t.min, 59)}
              {durationField(seconds, setSeconds, t.sec, 59)}
            </div>
          </div>
        </div>
        {durationError && <p className="list-footer field-error" role="alert">{durationError}</p>}
      </div>

      <div className="list-group">
        <h3 className="list-header">{t.color}</h3>
        <div className="color-row" role="radiogroup" aria-label={t.timerColor}>
          {COLORS.map((choice) => (
            <button
              key={choice}
              type="button"
              role="radio"
              aria-checked={color === choice}
              className={`swatch ${color === choice ? 'is-selected' : ''}`}
              style={{ '--swatch': choice }}
              onClick={() => { haptic(); setColor(choice); }}
              aria-label={`${t.chooseColor} ${choice}`}
            >
              {color === choice && <Icon name="check" size={16} weight={3} />}
            </button>
          ))}
          <label className={`swatch swatch-custom ${!COLORS.includes(color) ? 'is-selected' : ''}`} style={{ '--swatch': color }} title={t.customColor}>
            <input type="color" value={color} onChange={(event) => setColor(event.target.value)} aria-label={t.customColor} />
            <Icon name="palette" size={18} />
          </label>
        </div>
      </div>

      <GlassButton type="submit" tint size="large" icon="play" className="form-submit" disabled={submitting}>
        {t.startTimer}
      </GlassButton>
    </form>
  );
}

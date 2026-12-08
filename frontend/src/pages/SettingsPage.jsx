import { useState } from 'react';
import { NavBar, ListGroup, Row, Segmented, Button, Sheet, Banner } from '../ui/primitives';
import Icon from '../ui/Icon';
import InstallInstructions, { needsInstall, isStandalone } from '../components/InstallInstructions';
import { haptic } from '../ui/haptics';
import { useGlassEnv } from '../ui/glass';

function Stepper({ value, onChange, label, t }) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" onClick={() => { haptic(); onChange(Math.max(0, value - 1)); }} aria-label={`${t.decrease} ${label}`} disabled={value <= 0}>
        <Icon name="minus" size={16} weight={2.6} />
      </button>
      <input
        type="number"
        inputMode="numeric"
        min="0"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label={label}
      />
      <button type="button" onClick={() => { haptic(); onChange(value + 1); }} aria-label={`${t.increase} ${label}`}>
        <Icon name="plus" size={16} weight={2.6} />
      </button>
    </div>
  );
}

export default function SettingsPage({ t, lang, onLangChange, settings, onChange, push }) {
  const [installOpen, setInstallOpen] = useState(false);
  const glass = useGlassEnv();

  function update(key, value) {
    const number = Math.max(0, Number(value) || 0);
    onChange({ ...settings, [key]: number });
  }

  const levels = [
    { key: 'soonDays', label: t.lightRedStarts, unit: t.daysBefore, tone: 'soon' },
    { key: 'urgentDays', label: t.mediumRedStarts, unit: t.daysBefore, tone: 'urgent' },
    { key: 'criticalHours', label: t.strongRedStarts, unit: t.hoursBefore, tone: 'critical' },
  ];

  return (
    <div className="page settings-page">
      <NavBar title={t.settingsTitle} />

      <ListGroup header={t.language}>
        <div className="row">
          <Segmented
            label={t.language}
            value={lang}
            onChange={onLangChange}
            options={[{ value: 'en', label: 'English' }, { value: 'zh', label: '中文' }]}
          />
        </div>
      </ListGroup>

      <ListGroup header={t.appearance} footer={t.reduceTransparencySub}>
        <label className="row switch-row">
          <span className="row-icon" style={{ '--row-icon-bg': 'var(--indigo, #5e5ce6)' }}><Icon name="circleHalf" size={18} weight={2.1} /></span>
          <span className="row-text"><span className="row-title">{t.reduceTransparency}</span></span>
          <span className="checkbox-cell">
            <input
              type="checkbox"
              role="switch"
              checked={glass.appReducedTransparency}
              onChange={(event) => { haptic(); glass.setAppReducedTransparency(event.target.checked); }}
              aria-label={t.reduceTransparency}
            />
          </span>
        </label>
      </ListGroup>

      <ListGroup header={t.notifications} footer={t.notificationsSub}>
        <Row
          icon="bellFill"
          iconColor="var(--orange)"
          title={t.phoneReminders}
          accessory={push.enabled
            ? <span className="row-detail">{t.notificationsOnShort}</span>
            : <Button size="small" variant="tinted" onClick={() => (needsInstall() ? setInstallOpen(true) : push.enable())}>{t.turnOn}</Button>}
        />
        {!isStandalone() && (
          <Row icon="homeAdd" iconColor="var(--accent)" title={t.installRow} subtitle={t.installRowSub} chevron onClick={() => setInstallOpen(true)} />
        )}
      </ListGroup>
      {push.error && <Banner>{push.error}</Banner>}

      <ListGroup header={t.dueColorTitle} footer={t.dueColorDescription}>
        {levels.map((level) => (
          <div key={level.key} className="row stepper-row">
            <span className={`level-swatch level-${level.tone}`} aria-hidden="true" />
            <span className="row-text">
              <span className="row-title">{level.label}</span>
              <span className="row-subtitle">{settings[level.key]} {level.unit}</span>
            </span>
            <Stepper value={Number(settings[level.key]) || 0} onChange={(value) => update(level.key, value)} label={level.label} t={t} />
          </div>
        ))}
      </ListGroup>

      <ListGroup header={t.colorsPreview}>
        <div className="row warning-preview" aria-label={t.colorPreview}>
          {['normal', 'soon', 'urgent', 'critical'].map((tone) => (
            <span key={tone} className={`preview-chip preview-${tone}`}>{t[tone]}</span>
          ))}
        </div>
      </ListGroup>

      <p className="app-footnote">{t.version}</p>

      <Sheet open={installOpen} onClose={() => setInstallOpen(false)} title={t.installRow} detent="auto"
        trailing={<Button variant="plain" className="is-bold" onClick={() => setInstallOpen(false)}>{t.done}</Button>}>
        <InstallInstructions t={t} />
      </Sheet>
    </div>
  );
}

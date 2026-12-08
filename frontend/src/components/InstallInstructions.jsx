export function isIOS() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function isStandalone() {
  return window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
}

/** iPhone Safari can only receive push after the app is added to the Home Screen. */
export function needsInstall() {
  return isIOS() && !isStandalone();
}

export default function InstallInstructions({ t }) {
  const steps = [
    <>{t.installStep1} <strong>{t.installStep1b}</strong> {t.installStep1c || ''}</>,
    <>{t.installStep2} <strong>{t.installStep2b}</strong> {t.installStep2c}</>,
    <>{t.installStep3} <strong>{t.installStep3b}</strong></>,
    <>{t.installStep4}</>,
    <>{t.installStep5} <strong>{t.installStep5b}</strong> {t.installStep5c}</>,
  ];
  return (
    <div className="install">
      <p className="install-lead">{t.installTitle}</p>
      <ol className="install-steps list-body">
        {steps.map((step, index) => (
          <li key={index} className="row">
            <span className="install-step-number" aria-hidden="true">{index + 1}</span>
            <span className="row-text"><span className="row-title">{step}</span></span>
          </li>
        ))}
      </ol>
      <p className="list-footer">{t.installNote}</p>
    </div>
  );
}

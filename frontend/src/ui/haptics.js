// Light haptic feedback where the platform supports it (Android/Chrome).
// iOS Safari ignores navigator.vibrate, which is fine: visual feedback still runs.
export function haptic(kind = 'light') {
  try {
    if (!('vibrate' in navigator)) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    navigator.vibrate(kind === 'success' ? [8, 40, 12] : kind === 'warning' ? [14, 30, 14] : kind === 'medium' ? 14 : 8);
  } catch { /* unsupported */ }
}

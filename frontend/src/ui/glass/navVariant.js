/**
 * Bottom-nav glass experiments (dev flag: ?nav=1|2|3).
 *   1 = optimized CSS glass (backdrop-filter only)
 *   2 = CSS glass with a thin directional rim highlight (default). The SVG rim-refraction ring was removed:
 *       its single capsule displacement map produced jagged cutouts on round buttons in Chromium.
 *   3 = simple-liquid-glass WebGL refraction (page snapshot; costs 250–600 ms main-thread stalls on taps)
 * The choice sticks for the tab session (sessionStorage) so in-app navigation keeps it.
 */
export const DEFAULT_NAV_VARIANT = '2';

function readVariant() {
  if (typeof window === 'undefined') return DEFAULT_NAV_VARIANT;
  const q = new URLSearchParams(window.location.search).get('nav');
  if (q === '1' || q === '2' || q === '3') {
    try { sessionStorage.setItem('navVariant', q); } catch { /* ignore */ }
    return q;
  }
  try {
    const s = sessionStorage.getItem('navVariant');
    if (s === '1' || s === '2' || s === '3') return s;
  } catch { /* ignore */ }
  return DEFAULT_NAV_VARIANT;
}

export const NAV_VARIANT = readVariant();

if (typeof document !== 'undefined') document.documentElement.dataset.nav = NAV_VARIANT;


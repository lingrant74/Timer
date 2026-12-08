import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { MotionConfig } from 'motion/react';

/**
 * Glass environment: colour scheme, reduced motion, reduced transparency.
 * Reduced transparency = the OS setting (where the browser exposes it) OR the app's own
 * Settings toggle (iOS Safari does not expose the OS setting to the web yet).
 */
const STORAGE_KEY = 'reduceTransparency';
const GlassEnv = createContext({ scheme: 'light', reducedMotion: false, reducedTransparency: false, appReducedTransparency: false, setAppReducedTransparency: () => {} });

function useMedia(query) {
  const get = () => typeof window !== 'undefined' && !!window.matchMedia?.(query).matches;
  const [matches, setMatches] = useState(get);
  useEffect(() => {
    const mql = window.matchMedia?.(query);
    if (!mql) return undefined;
    const onChange = () => setMatches(mql.matches);
    onChange();
    mql.addEventListener?.('change', onChange);
    return () => mql.removeEventListener?.('change', onChange);
  }, [query]);
  return matches;
}

export function GlassProvider({ children }) {
  const dark = useMedia('(prefers-color-scheme: dark)');
  const reducedMotion = useMedia('(prefers-reduced-motion: reduce)');
  const systemReducedTransparency = useMedia('(prefers-reduced-transparency: reduce)');
  const [appReducedTransparency, setApp] = useState(() => localStorage.getItem(STORAGE_KEY) === 'true');

  const setAppReducedTransparency = useCallback((value) => {
    setApp(value);
    localStorage.setItem(STORAGE_KEY, value ? 'true' : 'false');
  }, []);

  const reducedTransparency = systemReducedTransparency || appReducedTransparency;

  useEffect(() => {
    document.documentElement.dataset.transparency = reducedTransparency ? 'reduced' : 'full';
  }, [reducedTransparency]);

  const value = useMemo(() => ({
    scheme: dark ? 'dark' : 'light',
    reducedMotion,
    reducedTransparency,
    appReducedTransparency,
    setAppReducedTransparency,
  }), [dark, reducedMotion, reducedTransparency, appReducedTransparency, setAppReducedTransparency]);

  return (
    <GlassEnv.Provider value={value}>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </GlassEnv.Provider>
  );
}

export const useGlassEnv = () => useContext(GlassEnv);

import { forwardRef, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { LiquidGlassScene } from 'simple-liquid-glass/backdrop';
import RecordsPage from './pages/RecordsPage';
import TimersPage from './pages/TimersPage';
import SettingsPage from './pages/SettingsPage';
import ImagesPage from './pages/ImagesPage';
import AccessGate from './components/AccessGate';
import { usePushNotifications } from './usePushNotifications';
import { loadDueWarningSettings } from './dueWarningSettings';
import strings from './lang';
import Icon from './ui/Icon';
import { ToastHost } from './ui/toast';
import { haptic } from './ui/haptics';
import BenchOverlay from './ui/BenchOverlay';
import { NAV_VARIANT } from './ui/glass/navVariant';

// Only the WebGL variant needs the page-snapshot scene; CSS variants skip it entirely.
const Scene = NAV_VARIANT === '3' ? LiquidGlassScene : 'div';

const BENCH = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('bench') === '1';
import { GlassProvider, GlassTabBar, GlassSurface, GlassIconButton, ContextMenuHost, ActionSheetHost, springs } from './ui/glass';

const TABS = [
  { id: 'records', icon: 'doc', labelKey: 'tabRecords' },
  { id: 'timers', icon: 'timer', labelKey: 'tabTimers' },
  { id: 'images', icon: 'photo', labelKey: 'tabImages' },
  { id: 'settings', icon: 'gear', labelKey: 'tabSettings' },
];

const isEditable = (el) => !!el && (el.isContentEditable || (el.tagName === 'TEXTAREA') || (el.tagName === 'SELECT')
  || (el.tagName === 'INPUT' && !/^(button|checkbox|radio|range|color|file|submit|reset|image)$/i.test(el.type)));

/**
 * Distance the on-screen keyboard covers, so the floating bars can ride above it (iOS).
 * Only measured while an editable element has focus: iOS also shrinks/shifts the visual
 * viewport during momentum scrolling, rubber-banding and toolbar collapse, and reading
 * those as a "keyboard" made the bottom nav jump to the middle of the page.
 */
function useKeyboardInset() {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return undefined;
    const update = () => {
      const raw = window.innerHeight - vv.height - vv.offsetTop;
      const next = isEditable(document.activeElement) && raw > 120 ? Math.round(raw) : 0;
      setInset((prev) => (prev === next ? prev : next));
    };
    const later = () => requestAnimationFrame(update);
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    document.addEventListener('focusin', later);
    document.addEventListener('focusout', later);
    return () => { vv.removeEventListener('resize', update); vv.removeEventListener('scroll', update); document.removeEventListener('focusin', later); document.removeEventListener('focusout', later); };
  }, []);
  return inset;
}

const SearchCapsule = forwardRef(function SearchCapsule({ value, onChange, onClose, t }, ref) {
  const input = useRef(null);
  useEffect(() => { const id = requestAnimationFrame(() => input.current?.focus()); return () => cancelAnimationFrame(id); }, []);
  return (
    <GlassSurface nav ref={ref} layout layoutId="search-glass" material="regular" radius={28} className="search-capsule" contentClassName="search-capsule-content"
      initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }} transition={springs.morph}>
      <Icon name="search" size={19} weight={2.2} className="search-capsule-icon" />
      <input
        ref={input}
        type="search"
        enterKeyHint="search"
        placeholder={t.searchPlaceholder.replace(/\.\.\.$/, '')}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => { if (event.key === 'Escape') onClose(); if (event.key === 'Enter') event.currentTarget.blur(); }}
        aria-label={t.searchPlaceholder}
      />
      <AnimatePresence>
        {value && (
          <motion.button type="button" className="search-capsule-clear" onClick={() => { onChange(''); input.current?.focus(); }} aria-label={t.close}
            initial={{ opacity: 0, scale: 0.5 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.5 }} transition={springs.snappy}>
            <Icon name="xmarkCircle" size={20} weight={2} />
          </motion.button>
        )}
      </AnimatePresence>
    </GlassSurface>
  );
});

function Shell() {
  const [tab, setTab] = useState(() => {
    const requestedTab = new URLSearchParams(window.location.search).get('tab');
    if (TABS.some((item) => item.id === requestedTab)) return requestedTab;
    const saved = localStorage.getItem('activeTab');
    return TABS.some((item) => item.id === saved) ? saved : 'records';
  });
  const [lang, setLang] = useState(() => localStorage.getItem('lang') || 'en');
  const [accessGranted, setAccessGranted] = useState(
    () => localStorage.getItem('appAccessGranted') === 'true'
  );
  const [dueWarningSettings, setDueWarningSettings] = useState(loadDueWarningSettings);
  const [searching, setSearching] = useState(false);
  const [search, setSearch] = useState('');
  const keyboard = useKeyboardInset();

  const t = strings[lang];
  // One push-subscription owner for the whole app (timers and record reminders share it).
  const push = usePushNotifications();

  if (!accessGranted) {
    return <AccessGate t={t} onUnlock={() => setAccessGranted(true)} />;
  }

  function changeLang(next) {
    setLang(next);
    localStorage.setItem('lang', next);
    document.documentElement.lang = next === 'zh' ? 'zh-CN' : 'en';
  }

  function switchTab(newTab) {
    if (newTab === tab) {
      window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      return;
    }
    haptic();
    setTab(newTab);
    setSearching(false);
    localStorage.setItem('activeTab', newTab);
    window.scrollTo(0, 0);
  }

  function closeSearch() {
    setSearching(false);
    setSearch('');
  }

  function updateDueWarningSettings(next) {
    setDueWarningSettings(next);
    localStorage.setItem('dueWarningSettings', JSON.stringify(next));
  }

  const showSearch = tab === 'records';

  return (
    <Scene className="app-shell" lang={lang === 'zh' ? 'zh-CN' : 'en'}>
      <main className="main-content">
        {/* Records stays mounted so unsaved edits survive tab switches. */}
        <div hidden={tab !== 'records'}>
          <RecordsPage
            t={t}
            lang={lang}
            subscriptionId={push.subscriptionId}
            notificationsEnabled={push.enabled}
            enableNotifications={push.enable}
            pushError={push.error}
            dueWarningSettings={dueWarningSettings}
            active={tab === 'records'}
            search={search}
          />
        </div>
        {tab === 'records' ? null : tab === 'timers' ? (
          <TimersPage t={t} lang={lang} push={push} />
        ) : tab === 'images' ? (
          <ImagesPage t={t} />
        ) : (
          <SettingsPage
            t={t}
            lang={lang}
            onLangChange={changeLang}
            settings={dueWarningSettings}
            onChange={updateDueWarningSettings}
            push={push}
          />
        )}
      </main>

      <div className={keyboard ? 'bottom-dock is-keyboard-lifted' : 'bottom-dock'} style={keyboard ? { '--keyboard-inset': `${keyboard}px` } : undefined}>
        <GlassTabBar
          label="Tabs"
          items={TABS.map((item) => ({ id: item.id, icon: item.icon, label: t[item.labelKey] }))}
          value={tab}
          onChange={switchTab}
          collapsed={searching}
          onExpand={closeSearch}
          accessory={showSearch && (
            <AnimatePresence initial={false} mode="popLayout">
              {searching ? (
                <SearchCapsule key="field" value={search} onChange={setSearch} onClose={closeSearch} t={t} />
              ) : (
                <GlassIconButton nav key="button" layout layoutId="search-glass" icon="search" size={58} iconSize={23} label={t.searchPlaceholder.replace(/\.\.\.$/, '')}
                  className="search-launcher" onClick={() => setSearching(true)}
                  initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }} transition={springs.morph} />
              )}
            </AnimatePresence>
          )}
        />
      </div>
      <ToastHost />
      {BENCH && <BenchOverlay />}
    </Scene>
  );
}

export default function App() {
  return (
    <GlassProvider>
      <Shell />
      <ContextMenuHost />
      <ActionSheetHost />
    </GlassProvider>
  );
}

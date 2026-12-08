import { Children, cloneElement, forwardRef, isValidElement, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, LayoutGroup, motion, useDragControls } from 'motion/react';
import Icon from '../Icon';
import { haptic } from '../haptics';
import { GlassSurface } from './GlassSurface';
import { useGlassEnv } from './GlassEnv';
import { springs, LONG_PRESS_MS } from './tokens';

/* ─────────────────────────────────────────────────────────────────────────────
 * Buttons
 * ──────────────────────────────────────────────────────────────────────────── */

/** Capsule glass button with a text label (and optional icon). */
export const GlassButton = forwardRef(function GlassButton({ icon, children, tint = false, lite = false, size = 'regular', className = '', onClick, disabled, ...rest }, ref) {
  return (
    <GlassSurface
      ref={ref}
      as="button"
      type="button"
      material={tint ? 'tinted' : 'control'}
      pressable={!disabled}
      className={`glass-button size-${size} ${tint ? 'is-tinted' : ''} ${className}`}
      contentClassName="glass-button-content"
      glassProps={lite ? { effectMode: 'blur' } : undefined}
      disabled={disabled}
      onClick={(event) => { haptic(); onClick?.(event); }}
      {...rest}
    >
      {icon && <Icon name={icon} size={size === 'large' ? 22 : 19} weight={2.2} />}
      {children && <span className="glass-button-label">{children}</span>}
    </GlassSurface>
  );
});

/** Circular glass icon button (toolbar, sheet header, timer controls). */
export const GlassIconButton = forwardRef(function GlassIconButton({ icon, label, tint = false, lite = false, size = 44, iconSize, className = '', onClick, disabled, children, nav = false, ...rest }, ref) {
  return (
    <GlassSurface
      ref={ref}
      as="button"
      type="button"
      material={tint ? 'tinted' : 'control'}
      radius={size / 2}
      pressable={!disabled}
      className={`glass-icon-button ${tint ? 'is-tinted' : ''} ${className}`}
      contentClassName="glass-icon-button-content"
      nav={nav}
      style={{ width: size, height: size }}
      glassProps={lite ? { effectMode: 'blur' } : undefined}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={(event) => { haptic(); onClick?.(event); }}
      {...rest}
    >
      {icon ? <Icon name={icon} size={iconSize || Math.round(size * 0.46)} weight={2.2} /> : children}
    </GlassSurface>
  );
});

/* ─────────────────────────────────────────────────────────────────────────────
 * Toolbar: one glass capsule holding several plain icon buttons (iOS 26 groups
 * related bar items into a single piece of glass).
 * ──────────────────────────────────────────────────────────────────────────── */

export function GlassToolbar({ children, label, className = '' }) {
  return (
    <GlassSurface material="control" radius={22} className={`glass-toolbar ${className}`} contentClassName="glass-toolbar-content" role="toolbar" aria-label={label}>
      {children}
    </GlassSurface>
  );
}

export const ToolbarButton = forwardRef(function ToolbarButton({ icon, label, onClick, className = '', ...rest }, ref) {
  return (
    <motion.button ref={ref} type="button" className={`toolbar-button ${className}`} aria-label={label} title={label}
      whileTap={{ scale: 0.86 }} transition={springs.interactive}
      onClick={(event) => { haptic(); onClick?.(event); }} {...rest}>
      <Icon name={icon} size={21} weight={2.2} />
    </motion.button>
  );
});

/* ─────────────────────────────────────────────────────────────────────────────
 * Tab bar: floating glass capsule; the selection is a glass droplet that slides
 * between tabs (shared layout animation) and swells while pressed.
 * ──────────────────────────────────────────────────────────────────────────── */

export function GlassTabBar({ items, value, onChange, label, accessory, collapsed = false, onExpand }) {
  const [pressed, setPressed] = useState(null);
  const id = useId();
  const active = items.find((item) => item.id === value) || items[0];
  return (
    <LayoutGroup id={id}>
      <div className={`glass-tab-dock ${collapsed ? 'is-collapsed' : ''}`}>
        <AnimatePresence initial={false} mode="popLayout">
          {collapsed ? (
            <GlassSurface nav key="mini" layout layoutId={`${id}-bar`} material="regular" radius={28} className="glass-tab-mini" pressable
              as="button" type="button" aria-label={active.label} onClick={() => { haptic(); onExpand?.(); }}
              initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} transition={springs.morph}>
              <Icon name={active.icon} size={24} weight={2.1} />
            </GlassSurface>
          ) : (
            <GlassSurface nav key="bar" layout layoutId={`${id}-bar`} as="nav" material="regular" radius={32} className="glass-tab-bar" contentClassName="glass-tab-bar-content"
              aria-label={label} pressScale={1.015}
              initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={springs.morph}>
              {items.map((item) => {
                const selected = item.id === value;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`glass-tab ${selected ? 'is-active' : ''}`}
                    aria-current={selected ? 'page' : undefined}
                    onPointerDown={() => setPressed(item.id)}
                    onPointerUp={() => setPressed(null)}
                    onPointerLeave={() => setPressed(null)}
                    onPointerCancel={() => setPressed(null)}
                    onClick={() => onChange(item.id)}
                  >
                    {selected && (
                      <motion.span
                        layoutId={`${id}-droplet`}
                        className="glass-tab-droplet"
                        aria-hidden="true"
                        animate={{ scale: pressed === item.id ? 1.12 : 1 }}
                        transition={springs.morph}
                      />
                    )}
                    <motion.span className="glass-tab-icon" animate={{ scale: pressed === item.id ? 0.9 : 1 }} transition={springs.interactive}>
                      <Icon name={item.icon} size={23} weight={selected ? 2.2 : 1.9} />
                    </motion.span>
                    <span className="glass-tab-label">{item.label}</span>
                  </button>
                );
              })}
            </GlassSurface>
          )}
        </AnimatePresence>
        {accessory}
      </div>
    </LayoutGroup>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
 * Segmented control: glass track, a sliding thumb (shared layout), press squash.
 * ──────────────────────────────────────────────────────────────────────────── */

export function GlassSegmentedControl({ options, value, onChange, label, className = '' }) {
  const id = useId();
  const [pressed, setPressed] = useState(null);
  return (
    <div className={`glass-segmented ${className}`} role="radiogroup" aria-label={label}>
      <LayoutGroup id={id}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={selected}
              className={selected ? 'is-selected' : ''}
              onPointerDown={() => setPressed(option.value)}
              onPointerUp={() => setPressed(null)}
              onPointerLeave={() => setPressed(null)}
              onClick={() => { if (!selected) { haptic(); onChange(option.value); } }}
            >
              {selected && (
                <motion.span layoutId="thumb" className="glass-segmented-thumb" aria-hidden="true"
                  animate={{ scale: pressed === option.value ? 0.95 : 1 }} transition={springs.snappy} />
              )}
              <span className="glass-segmented-label">{option.label}</span>
            </button>
          );
        })}
      </LayoutGroup>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
 * Bottom sheet: spring presentation, drag the header to dismiss with velocity,
 * rubber-band upward, Escape / backdrop to close, focus + scroll management.
 * ──────────────────────────────────────────────────────────────────────────── */

export function GlassBottomSheet({ open, onClose, title, leading, trailing, children, footer, detent = 'large', labelledBy }) {
  const titleId = useId();
  const panel = useRef(null);
  const returnFocus = useRef(null);
  const controls = useDragControls();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    returnFocus.current = document.activeElement;
    const html = document.documentElement;
    const previous = html.style.overflow;
    html.style.overflow = 'hidden';
    html.classList.add('has-sheet');
    const onKey = (event) => {
      if (event.key === 'Escape' && !document.querySelector('dialog[open]')) onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    requestAnimationFrame(() => panel.current?.focus({ preventScroll: true }));
    return () => {
      html.style.overflow = previous;
      if (!document.querySelector('.sheet-panel ~ .sheet-panel')) html.classList.remove('has-sheet');
      window.removeEventListener('keydown', onKey);
      returnFocus.current?.focus?.({ preventScroll: true });
    };
  }, [open]);

  function startDrag(event) {
    if (event.target.closest('button, input, select, textarea, a')) return;
    controls.start(event);
  }

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="sheet-root" key="sheet">
          <motion.div className="sheet-scrim" aria-hidden="true" onClick={onClose}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={springs.smooth} />
          <motion.div
            ref={panel}
            className={`sheet-panel sheet-${detent}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby={labelledBy || titleId}
            tabIndex={-1}
            initial={{ y: '105%' }}
            animate={{ y: 0 }}
            exit={{ y: '105%' }}
            transition={springs.sheet}
            drag="y"
            dragListener={false}
            dragControls={controls}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.04, bottom: 0.9 }}
            dragMomentum={false}
            onDragEnd={(_, info) => {
              if (info.offset.y > 130 || (info.offset.y > 40 && info.velocity.y > 550)) { haptic(); onClose(); }
            }}
          >
            <div className="sheet-header" onPointerDown={startDrag}>
              <span className="sheet-grabber" aria-hidden="true" />
              <div className="sheet-header-row">
                <div className="sheet-leading">{leading}</div>
                <h2 id={titleId} className="sheet-title">{title}</h2>
                <div className="sheet-trailing">{trailing}</div>
              </div>
            </div>
            <div className="sheet-body">{children}</div>
            {footer && <div className="sheet-footer">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
 * Context menus: anchored glass popover that springs out of its source.
 * <GlassContextMenu> is a button-triggered menu; openContextMenu() opens one at a
 * point (long-press / right-click) from anywhere through <ContextMenuHost/>.
 * ──────────────────────────────────────────────────────────────────────────── */

function MenuPanel({ items, label, anchor, onClose }) {
  const ref = useRef(null);
  const [pos, setPos] = useState(null);

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const width = node.offsetWidth;
    const height = node.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 10;
    let left = anchor.align === 'right' ? anchor.right - width : anchor.x - width / 2;
    left = Math.min(Math.max(margin, left), vw - width - margin);
    let top = anchor.bottom + 8;
    let originY = 'top';
    if (top + height > vh - margin - 80) { top = Math.max(margin + 40, anchor.top - height - 8); originY = 'bottom'; }
    const originX = anchor.align === 'right' ? 'right' : `${Math.round(anchor.x - left)}px`;
    setPos({ left, top, origin: `${originX} ${originY}` });
  }, [anchor]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        const buttons = [...ref.current.querySelectorAll('[role=menuitem]')];
        const index = buttons.indexOf(document.activeElement);
        const next = event.key === 'ArrowDown' ? (index + 1) % buttons.length : (index - 1 + buttons.length) % buttons.length;
        buttons[next]?.focus();
        event.preventDefault();
      }
    };
    window.addEventListener('keydown', onKey);
    requestAnimationFrame(() => ref.current?.querySelector('[role=menuitem]')?.focus({ preventScroll: true }));
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const list = items.filter(Boolean);
  return (
    <div className="menu-root" onClick={onClose} onContextMenu={(event) => { event.preventDefault(); onClose(); }}>
      <motion.div className="menu-scrim" aria-hidden="true" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={springs.smooth} />
      <motion.div
        ref={ref}
        className="menu-position"
        style={pos ? { left: pos.left, top: pos.top, transformOrigin: pos.origin } : { visibility: 'hidden', left: 0, top: 0 }}
        initial={{ opacity: 0, scale: 0.4, filter: 'blur(6px)' }}
        animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
        exit={{ opacity: 0, scale: 0.6, filter: 'blur(4px)', transition: springs.smooth }}
        transition={springs.bouncy}
        onClick={(event) => event.stopPropagation()}
      >
        <GlassSurface material="thick" radius={22} className="glass-menu" contentClassName="glass-menu-content" role="menu" aria-label={label}>
          {list.map((item, index) => item === '-' ? (
            <div key={`sep-${index}`} className="menu-separator" role="separator" />
          ) : (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              className={`menu-item ${item.destructive ? 'is-destructive' : ''}`}
              onClick={() => { haptic(item.destructive ? 'medium' : 'light'); onClose(); item.onSelect(); }}
            >
              <span>{item.label}</span>
              {item.icon && <Icon name={item.icon} size={19} weight={2} />}
            </button>
          ))}
        </GlassSurface>
      </motion.div>
    </div>
  );
}

export function GlassContextMenu({ trigger, items, label }) {
  const [anchor, setAnchor] = useState(null);
  const ref = useRef(null);
  const close = useCallback(() => setAnchor(null), []);
  const toggle = () => {
    if (anchor) { close(); return; }
    const r = ref.current.getBoundingClientRect();
    setAnchor({ x: r.left + r.width / 2, top: r.top, bottom: r.bottom, right: r.right, align: 'right' });
  };
  return (
    <>
      <span ref={ref} className="menu-anchor">{trigger({ open: Boolean(anchor), toggle })}</span>
      {createPortal(
        <AnimatePresence>{anchor && <MenuPanel key="menu" items={items} label={label} anchor={anchor} onClose={close} />}</AnimatePresence>,
        document.body,
      )}
    </>
  );
}

const menuListeners = new Set();
/** Open a context menu at a point (long-press, right-click) from anywhere. */
export function openContextMenu({ x, y, items, label }) {
  haptic('medium');
  menuListeners.forEach((listener) => listener({ items, label, anchor: { x, top: y - 4, bottom: y + 4, right: x, align: 'center' } }));
}

export function ContextMenuHost() {
  const [state, setState] = useState(null);
  useEffect(() => { menuListeners.add(setState); return () => menuListeners.delete(setState); }, []);
  const close = useCallback(() => setState(null), []);
  return createPortal(
    <AnimatePresence>{state && <MenuPanel key="ctx" items={state.items} label={state.label} anchor={state.anchor} onClose={close} />}</AnimatePresence>,
    document.body,
  );
}

/**
 * Long-press (touch) + right-click (mouse) → callback with a point. Cancels when the finger
 * moves (so scrolling and swipe rows keep working) and swallows the click that follows.
 */
export function useLongPress(onLongPress, { ms = LONG_PRESS_MS } = {}) {
  const state = useRef(null);
  const fired = useRef(false);
  const cancel = () => { if (state.current) { clearTimeout(state.current.timer); state.current = null; } };
  return {
    onPointerDown(event) {
      if (event.pointerType === 'mouse') return;
      fired.current = false;
      const { clientX: x, clientY: y } = event;
      const target = event.currentTarget;
      cancel();
      state.current = { x, y, timer: setTimeout(() => { window.getSelection?.()?.removeAllRanges(); fired.current = true; state.current = null; onLongPress({ x, y, target }); }, ms) };
    },
    onPointerMove(event) {
      const s = state.current;
      if (s && Math.hypot(event.clientX - s.x, event.clientY - s.y) > 8) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onContextMenu(event) {
      event.preventDefault();
      cancel();
      window.getSelection?.()?.removeAllRanges();
      onLongPress({ x: event.clientX, y: event.clientY, target: event.currentTarget });
    },
    onClickCapture(event) {
      if (fired.current) { fired.current = false; event.preventDefault(); event.stopPropagation(); }
    },
  };
}

/* ─────────────────────────────────────────────────────────────────────────────
 * Action sheet confirmation — replaces window.confirm() with an iOS action sheet.
 * const ok = await confirmAction({ title, message, confirmLabel, cancelLabel, destructive })
 * ──────────────────────────────────────────────────────────────────────────── */

const confirmListeners = new Set();
export function confirmAction(options) {
  if (!confirmListeners.size) return Promise.resolve(window.confirm(options.message || options.title));
  return new Promise((resolve) => confirmListeners.forEach((listener) => listener({ ...options, resolve })));
}

export function ActionSheetHost() {
  const [request, setRequest] = useState(null);
  useEffect(() => { confirmListeners.add(setRequest); return () => confirmListeners.delete(setRequest); }, []);
  const finish = (result) => { request?.resolve(result); setRequest(null); };
  useEffect(() => {
    if (!request) return undefined;
    const onKey = (event) => { if (event.key === 'Escape') finish(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  return createPortal(
    <AnimatePresence>
      {request && (
        <div className="action-sheet-root" key="as">
          <motion.div className="sheet-scrim" aria-hidden="true" onClick={() => finish(false)}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={springs.smooth} />
          <motion.div className="action-sheet" role="alertdialog" aria-modal="true" aria-label={request.title || request.message}
            initial={{ y: '120%' }} animate={{ y: 0 }} exit={{ y: '120%' }} transition={springs.sheet}>
            <div className="action-sheet-group">
              {(request.title || request.message) && (
                <div className="action-sheet-message">
                  {request.title && <strong>{request.title}</strong>}
                  {request.message && <span>{request.message}</span>}
                </div>
              )}
              <motion.button type="button" autoFocus whileTap={{ scale: 0.97 }} transition={springs.interactive}
                className={`action-sheet-button ${request.destructive ? 'is-destructive' : ''}`}
                onClick={() => { haptic('medium'); finish(true); }}>
                {request.confirmLabel}
              </motion.button>
            </div>
            <motion.button type="button" whileTap={{ scale: 0.97 }} transition={springs.interactive}
              className="action-sheet-button action-sheet-cancel" onClick={() => finish(false)}>
              {request.cancelLabel}
            </motion.button>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { haptic } from './haptics';
import { GlassIconButton, GlassButton as GlassCapsule, GlassSegmentedControl, GlassBottomSheet, GlassContextMenu } from './glass';

const prefersReducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/* ── Buttons ─────────────────────────────────────────────────────────── */

export function Button({ variant = 'filled', size = 'regular', className = '', children, onClick, ...rest }) {
  return (
    <button
      type="button"
      className={`btn btn-${variant} btn-${size} ${className}`}
      onClick={(event) => { haptic(); onClick?.(event); }}
      {...rest}
    >
      {children}
    </button>
  );
}

/** Floating glass control: a circle for icons, a capsule when it has a text label. */
export function GlassButton({ icon, label, tint = false, className = '', children, ...rest }) {
  if (children) return <GlassCapsule icon={icon} tint={tint} className={className} aria-label={label} {...rest}>{children}</GlassCapsule>;
  return <GlassIconButton icon={icon} label={label} tint={tint} className={className} {...rest} />;
}

export function Spinner({ label, size = 20 }) {
  return <span className="spinner" style={{ '--spinner-size': `${size}px` }} role={label ? 'status' : undefined} aria-label={label} />;
}

/* ── Navigation bar with iOS large title ─────────────────────────────── */

export function NavBar({ title, subtitle, leading, actions }) {
  const sentinel = useRef(null);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    const node = sentinel.current;
    if (!node || !('IntersectionObserver' in window)) return undefined;
    const observer = new IntersectionObserver(([entry]) => setCollapsed(!entry.isIntersecting), { threshold: 0 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <div className={`nav-bar ${collapsed ? 'is-collapsed' : ''}`}>
        <div className="nav-bar-leading">{leading}</div>
        <div className="nav-bar-title" aria-hidden={!collapsed}>{title}</div>
        <div className="nav-bar-actions">{actions}</div>
      </div>
      <header className="large-title">
        <h1>{title}</h1>
        {subtitle && <p className="large-subtitle">{subtitle}</p>}
        <span ref={sentinel} className="large-title-sentinel" aria-hidden="true" />
      </header>
    </>
  );
}

/* ── Inset grouped lists ─────────────────────────────────────────────── */

export function ListGroup({ header, footer, children, className = '' }) {
  return (
    <section className={`list-group ${className}`}>
      {header && <h2 className="list-header">{header}</h2>}
      <div className="list-body">{children}</div>
      {footer && <p className="list-footer">{footer}</p>}
    </section>
  );
}

export function Row({ icon, iconColor, title, subtitle, detail, accessory, chevron = false, destructive = false, onClick, className = '', children, ...rest }) {
  const content = (
    <>
      {icon && <span className="row-icon" style={iconColor ? { '--row-icon-bg': iconColor } : undefined}><Icon name={icon} size={18} weight={2.1} /></span>}
      <span className="row-text">
        {title && <span className="row-title">{title}</span>}
        {subtitle && <span className="row-subtitle">{subtitle}</span>}
        {children}
      </span>
      {detail != null && <span className="row-detail">{detail}</span>}
      {accessory}
      {chevron && <Icon name="chevronRight" size={16} weight={2.4} className="row-chevron" />}
    </>
  );
  if (onClick) {
    return (
      <button type="button" className={`row row-button ${destructive ? 'is-destructive' : ''} ${className}`} onClick={(event) => { haptic(); onClick(event); }} {...rest}>
        {content}
      </button>
    );
  }
  return <div className={`row ${className}`} {...rest}>{content}</div>;
}

export function EmptyState({ icon, title, message, action }) {
  return (
    <div className="empty-state">
      {icon && <span className="empty-icon"><Icon name={icon} size={34} weight={1.6} /></span>}
      <h2>{title}</h2>
      {message && <p>{message}</p>}
      {action}
    </div>
  );
}

export function Banner({ tone = 'error', children, action }) {
  return (
    <div className={`banner banner-${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      <Icon name="exclamation" size={18} />
      <span className="banner-text">{children}</span>
      {action}
    </div>
  );
}

/* ── Segmented control, sheet and menu now come from the Liquid Glass system ── */

export function Segmented(props) {
  return <GlassSegmentedControl {...props} />;
}

export function Sheet(props) {
  return <GlassBottomSheet {...props} />;
}

export function Menu({ trigger, items, label }) {
  return <GlassContextMenu trigger={trigger} items={items} label={label} />;
}

/* ── Swipe-to-delete row ─────────────────────────────────────────────── */

const ACTION_WIDTH = 88;

export function SwipeRow({ children, onDelete, deleteLabel, className = '' }) {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const state = useRef(null);
  const suppressClick = useRef(false);

  function onPointerDown(event) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    state.current = { x: event.clientX, y: event.clientY, start: offset, axis: null, id: event.pointerId };
  }
  function onPointerMove(event) {
    const s = state.current;
    if (!s || s.id !== event.pointerId) return;
    const dx = event.clientX - s.x;
    const dy = event.clientY - s.y;
    if (!s.axis) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      s.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (s.axis === 'x') { event.currentTarget.setPointerCapture(event.pointerId); setDragging(true); }
    }
    if (s.axis !== 'x') return;
    const next = Math.min(0, Math.max(-ACTION_WIDTH * 2.6, s.start + dx));
    setOffset(next);
  }
  function onPointerUp(event) {
    const s = state.current;
    state.current = null;
    if (!s || s.id !== event.pointerId) return;
    if (s.axis === 'x') {
      suppressClick.current = true;
      setDragging(false);
      if (offset < -ACTION_WIDTH * 2.2) { setOffset(0); haptic('medium'); onDelete(); return; }
      const opened = offset < -ACTION_WIDTH / 2;
      if (opened && s.start === 0) haptic();
      setOffset(opened ? -ACTION_WIDTH : 0);
    }
  }
  function onClickCapture(event) {
    if (suppressClick.current) { suppressClick.current = false; event.preventDefault(); event.stopPropagation(); return; }
    if (offset !== 0 && !event.target.closest('.swipe-action')) { event.preventDefault(); event.stopPropagation(); setOffset(0); }
  }

  return (
    <div className={`swipe-row ${dragging ? 'is-dragging' : ''} ${className}`} onClickCapture={onClickCapture}>
      <button
        type="button"
        className="swipe-action"
        style={{ width: Math.max(ACTION_WIDTH, -offset) }}
        tabIndex={offset ? 0 : -1}
        aria-hidden={!offset}
        onClick={() => { setOffset(0); haptic('medium'); onDelete(); }}
      >
        <Icon name="trash" size={20} />
        <span>{deleteLabel}</span>
      </button>
      <div
        className="swipe-content"
        style={{ transform: offset ? `translateX(${offset}px)` : undefined }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        {children}
      </div>
    </div>
  );
}

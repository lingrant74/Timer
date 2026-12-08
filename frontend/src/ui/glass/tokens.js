/**
 * Liquid Glass design tokens — the single place that tunes how glass looks and moves.
 *
 * Optics come from simple-liquid-glass (SVG displacement on Chromium, WebGL refraction on
 * iOS/WebKit through <LiquidGlassScene>, frosted CSS otherwise). Motion values are Motion
 * springs; the presets mirror Fluid Kit's Apple-derived springs (duration + bounce).
 */

/* ── Springs (Motion "duration/bounce" springs, after Fluid Kit / SwiftUI) ── */
export const springs = {
  /** No overshoot: fades, colours, things that must not pass their target. */
  smooth: { type: 'spring', duration: 0.3, bounce: 0 },
  /** A touch of bounce: lists, selection thumbs, sizes. */
  snappy: { type: 'spring', duration: 0.26, bounce: 0.15 },
  /** Visible bounce: things popping in, toggles, menus. */
  bouncy: { type: 'spring', duration: 0.36, bounce: 0.3 },
  /** Following a finger (SwiftUI interactiveSpring). */
  interactive: { type: 'spring', duration: 0.15, bounce: 0.14 },
  /** Sheets: iOS sheet presentation. */
  sheet: { type: 'spring', duration: 0.42, bounce: 0.1 },
  /** Glass morph between shapes (tab selection droplet, search expansion). */
  morph: { type: 'spring', duration: 0.38, bounce: 0.22 },
};

/** Elastic press: glass controls swell slightly and brighten under a finger (iOS 26). */
export const press = {
  control: { scale: 1.08 },
  bar: { scale: 1.02 },
  row: { scale: 0.985 },
};

/* ── Radii ── */
export const radii = { control: 999, bar: 999, menu: 22, sheet: 30, toast: 999 };

/*
 * Materials. Built on simple-liquid-glass's own coordinated presets (MATERIAL_PRESETS:
 * frosted / smoked / clear) and rounded-lens profiles (NATIVE_PROFILES: material / player),
 * with a few overrides for legibility. Refraction happens at the rounded rim; the body is
 * frosted enough that labels stay readable over any list content.
 */
export const materials = {
  /** Floating bars: tab bar, search capsule. */
  regular: {
    light: { material: 'frosted', lensProfile: 'material', blur: 6, frost: 0.12, saturation: 180, glassColor: 'rgba(255,255,255,0.3)', borderColor: 'rgba(255,255,255,0.9)' },
    dark: { material: 'smoked', lensProfile: 'material', blur: 7, frost: 0.05, saturation: 150, glassColor: 'rgba(28,28,32,0.42)', borderColor: 'rgba(255,255,255,0.28)' },
  },
  /** Small round controls: icon buttons, toolbar. A clearer, more lens-like "player" profile. */
  control: {
    light: { material: 'frosted', lensProfile: 'player', blur: 5, frost: 0.14, saturation: 170, glassColor: 'rgba(255,255,255,0.5)', borderColor: 'rgba(255,255,255,0.95)' },
    dark: { material: 'smoked', lensProfile: 'player', blur: 6, frost: 0.06, saturation: 140, glassColor: 'rgba(48,48,54,0.5)', borderColor: 'rgba(255,255,255,0.3)' },
  },
  /** Tinted (accent) controls: the primary "+", Start and +1:00 buttons. */
  tinted: {
    light: { material: 'clear', lensProfile: 'player', blur: 2, frost: 0, saturation: 160, glassColor: 'rgba(0,122,255,0.82)', borderColor: 'rgba(255,255,255,0.7)' },
    dark: { material: 'clear', lensProfile: 'player', blur: 2, frost: 0, saturation: 160, glassColor: 'rgba(10,132,255,0.82)', borderColor: 'rgba(255,255,255,0.4)' },
  },
  /** Menus & popovers: thick, so text stays legible over anything. */
  thick: {
    light: { material: 'frosted', lensProfile: 'material', blur: 16, frost: 0.45, saturation: 180, glassColor: 'rgba(250,250,252,0.7)', borderColor: 'rgba(255,255,255,0.95)' },
    dark: { material: 'smoked', lensProfile: 'material', blur: 16, frost: 0.1, saturation: 150, glassColor: 'rgba(36,36,40,0.72)', borderColor: 'rgba(255,255,255,0.22)' },
  },
};

/** Phones: cap WebGL drawing scale so a 3× screen shades ~¼ of the pixels. */
export const MAX_WEBGL_SCALE = 2;

/** Long-press timing for context menus (UIKit uses ~0.5 s). */
export const LONG_PRESS_MS = 450;

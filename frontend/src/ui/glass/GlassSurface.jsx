import { forwardRef } from 'react';
import { motion } from 'motion/react';
import LiquidGlass from 'simple-liquid-glass';
import { useGlassEnv } from './GlassEnv';
import { materials, press as pressTokens, springs, MAX_WEBGL_SCALE } from './tokens';
import { NAV_VARIANT } from './navVariant';

/**
 * GlassSurface — the one place the app touches the optics library.
 *
 *  ┌ motion element (layout, elastic press, environmental shadow, specular sheen)
 *  └─ <LiquidGlass>  refraction: SVG displacement (Chromium) · WebGL via the nearest
 *                    <LiquidGlassScene> (iOS / Safari / Firefox) · frosted CSS otherwise
 *       └─ children  (content sits above the lens, so it is never refracted)
 *
 * With reduced transparency the lens is not mounted at all: an opaque material is drawn
 * instead, so nothing is captured, blurred or rendered with WebGL.
 *
 * `nav` marks the bottom-dock surfaces, which follow the ?nav=1|2|3 experiment:
 *   1 CSS glass · 2 CSS glass + SVG rim refraction · 3 simple-liquid-glass WebGL (default)
 */
export const GlassSurface = forwardRef(function GlassSurface({
  as = 'div',
  material = 'regular',
  radius = 999,
  pressable = false,
  pressScale,
  className = '',
  contentClassName = '',
  style,
  children,
  glassProps,
  nav = false,
  ...rest
}, ref) {
  const { scheme, reducedTransparency } = useGlassEnv();
  const Component = motion[as] || motion.div;
  const tapScale = pressScale ?? (pressable ? pressTokens.control.scale : undefined);
  const motionProps = tapScale ? { whileTap: { scale: tapScale }, transition: springs.interactive } : {};
  // Variants 1/2 render every glass surface in CSS so the page is never snapshotted for WebGL.
  const navCss = NAV_VARIANT !== '3';

  if (reducedTransparency || navCss) {
    const variantClass = navCss ? ` nav-v${NAV_VARIANT}` + (reducedTransparency ? ' is-reduced' : '') : '';
    return (
      <Component ref={ref} className={`glass-surface ${navCss && !reducedTransparency ? 'nav-css' : 'is-solid'} material-${material}${variantClass} ${className}`} style={{ borderRadius: radius, ...style }} {...motionProps} {...rest}>
        <div className={`glass-content ${contentClassName}`}>{children}</div>
      </Component>
    );
  }

  const tuning = materials[material]?.[scheme] || materials.regular[scheme];
  return (
    <Component ref={ref} className={`glass-surface material-${material}${nav ? ' nav-v3' : ''} ${className}`} style={{ borderRadius: radius, ...style }} {...motionProps} {...rest}>
      <LiquidGlass
        className="glass-lens"
        radius={radius > 200 ? 200 : radius}
        renderer="webgl"
        webglScene="off"
        maxScale={MAX_WEBGL_SCALE}
        {...tuning}
        {...(nav ? NAV_WEBGL_TUNING[scheme] : null)}
        {...glassProps}
      >
        <div className={`glass-content ${contentClassName}`}>{children}</div>
      </LiquidGlass>
      {!nav && <span className="glass-sheen" aria-hidden="true" />}
    </Component>
  );
});

/**
 * Nav variant 3: clear, lens-like. Almost no body tint, low blur, the definition comes from
 * edge lensing (bend) and a thin directional sheen. The library's gradient border is removed.
 */
const NAV_WEBGL_TUNING = {
  light: {
    material: 'clear', lensProfile: 'material', blur: 1.5, frost: 0, saturation: 160,
    glassColor: 'rgba(255,255,255,0.10)', borderColor: 'rgba(255,255,255,0)',
    lensOptions: { strength: 0.09, bend: 0.7, bendWidth: 0.14, specular: 0.55, sheen: 0.35, sheenWidth: 1.2, sheenAngle: 120, glow: 0 },
  },
  dark: {
    material: 'clear', lensProfile: 'material', blur: 2, frost: 0, saturation: 150,
    glassColor: 'rgba(255,255,255,0.06)', borderColor: 'rgba(255,255,255,0)',
    lensOptions: { strength: 0.09, bend: 0.7, bendWidth: 0.14, specular: 0.5, sheen: 0.3, sheenWidth: 1.2, sheenAngle: 120, glow: 0 },
  },
};

export default GlassSurface;

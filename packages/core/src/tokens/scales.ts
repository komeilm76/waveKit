/**
 * Non-colour design tokens: shape, spacing, typography, elevation, layering,
 * breakpoints, interaction states, touch targets and 3D perspective.
 */

/** Corner radius scale (Material 3 Expressive shape scale). */
export const radius = {
  none: '0px',
  xs: '4px',
  sm: '8px',
  md: '12px',
  lg: '16px',
  'lg-plus': '20px',
  xl: '28px',
  'xl-plus': '32px',
  '2xl': '48px',
  full: '9999px',
} as const

/** 4 px base grid. Keys are multiples of 4 px. */
export const spacing = {
  '0': '0px',
  '0.5': '2px',
  '1': '4px',
  '2': '8px',
  '3': '12px',
  '4': '16px',
  '5': '20px',
  '6': '24px',
  '8': '32px',
  '10': '40px',
  '12': '48px',
  '16': '64px',
  '20': '80px',
  '24': '96px',
} as const

export const fontFamily = {
  sans: "'Inter var', Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, 'Noto Sans', sans-serif",
  display: "'Inter var', Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace",
} as const

export interface TypeStyle {
  size: string
  lineHeight: string
  weight: number
  tracking: string
}

/** Type scale — 15 roles, sizes in rem so user font-size preferences are respected. */
export const typeScale: Record<string, TypeStyle> = {
  'display-lg': { size: '3.5625rem', lineHeight: '4rem', weight: 400, tracking: '-0.016em' },
  'display-md': { size: '2.8125rem', lineHeight: '3.25rem', weight: 400, tracking: '0em' },
  'display-sm': { size: '2.25rem', lineHeight: '2.75rem', weight: 400, tracking: '0em' },
  'headline-lg': { size: '2rem', lineHeight: '2.5rem', weight: 500, tracking: '0em' },
  'headline-md': { size: '1.75rem', lineHeight: '2.25rem', weight: 500, tracking: '0em' },
  'headline-sm': { size: '1.5rem', lineHeight: '2rem', weight: 500, tracking: '0em' },
  'title-lg': { size: '1.375rem', lineHeight: '1.75rem', weight: 500, tracking: '0em' },
  'title-md': { size: '1rem', lineHeight: '1.5rem', weight: 600, tracking: '0.009em' },
  'title-sm': { size: '0.875rem', lineHeight: '1.25rem', weight: 600, tracking: '0.007em' },
  'body-lg': { size: '1rem', lineHeight: '1.5rem', weight: 400, tracking: '0.031em' },
  'body-md': { size: '0.875rem', lineHeight: '1.25rem', weight: 400, tracking: '0.018em' },
  'body-sm': { size: '0.75rem', lineHeight: '1rem', weight: 400, tracking: '0.033em' },
  'label-lg': { size: '0.875rem', lineHeight: '1.25rem', weight: 600, tracking: '0.007em' },
  'label-md': { size: '0.75rem', lineHeight: '1rem', weight: 600, tracking: '0.042em' },
  'label-sm': { size: '0.6875rem', lineHeight: '1rem', weight: 600, tracking: '0.045em' },
}

/** Elevation levels 0–5 as layered, physically plausible shadows (key + ambient light). */
export const elevation = {
  '0': 'none',
  '1': '0 1px 2px 0 rgb(0 0 0 / 0.14), 0 1px 3px 1px rgb(0 0 0 / 0.08)',
  '2': '0 1px 2px 0 rgb(0 0 0 / 0.14), 0 2px 6px 2px rgb(0 0 0 / 0.08)',
  '3': '0 4px 8px 3px rgb(0 0 0 / 0.08), 0 1px 3px 0 rgb(0 0 0 / 0.14)',
  '4': '0 6px 10px 4px rgb(0 0 0 / 0.08), 0 2px 3px 0 rgb(0 0 0 / 0.14)',
  '5': '0 8px 12px 6px rgb(0 0 0 / 0.08), 0 4px 4px 0 rgb(0 0 0 / 0.14)',
} as const

/** Stacking layers — one source of truth so overlays never fight each other. */
export const zIndex = {
  base: '0',
  raised: '10',
  dropdown: '1000',
  sticky: '1100',
  overlay: '1300',
  modal: '1400',
  popover: '1500',
  toast: '1600',
  tooltip: '1700',
} as const

/**
 * Window size classes (Material 3 adaptive layout). Design for the class, not the device:
 * a tablet in split-screen is "compact", a phone in landscape may be "medium".
 */
export const breakpoints = {
  compact: 0,
  medium: 600,
  expanded: 840,
  large: 1200,
  xlarge: 1600,
} as const
export type WindowSizeClass = keyof typeof breakpoints

/** Resolve the window size class for a viewport width. */
export function windowSizeClass(width: number): WindowSizeClass {
  if (width >= breakpoints.xlarge) return 'xlarge'
  if (width >= breakpoints.large) return 'large'
  if (width >= breakpoints.expanded) return 'expanded'
  if (width >= breakpoints.medium) return 'medium'
  return 'compact'
}

/**
 * State-layer opacities: interactive feedback is a translucent overlay of the content colour.
 * Current M3 values (pressed is 10 %, like focus; 12 % was the Material 2 value). Components add
 * their own press motion (shape morph, squish), so pressed stays distinguishable from focus.
 */
export const stateOpacity = {
  hover: '0.08',
  focus: '0.10',
  pressed: '0.10',
  dragged: '0.16',
  'disabled-content': '0.38',
  'disabled-container': '0.12',
} as const

/** Minimum interactive target sizes (WCAG 2.2 AAA 2.5.5 = 44 px; Material = 48 px). */
export const touchTarget = {
  min: '48px',
  dense: '40px',
} as const

/** Perspective distances for 3D effects (smaller = stronger depth). */
export const perspective = {
  near: '400px',
  default: '800px',
  far: '1600px',
} as const

/**
 * Liquid Glass legibility washes: what text on glass sits on. Larger glass is a thicker material
 * (Apple, iOS 26): `thin` for controls (fields, buttons, thumbs), `regular` for bars and menus,
 * `thick` for dialogs, alerts and cards.
 * - `--wk-glass-wash-*` is the share of the theme's `surface-container` in the adaptive (light-tint)
 *   wash. It is a percentage, not a colour, because a custom property that references another one
 *   resolves where it is declared (`:root`): a colour here would ignore a nested dark provider. Use
 *   it as `color-mix(in srgb, var(--wk-color-surface-container) var(--wk-glass-wash-thin), transparent)`.
 * - `--wk-glass-dark-*` is the dark-tint wash, a colour: it carries white text in either mode.
 * - `clear` is the lightest: glass over rich content that should show through it, bent at the rim
 *   (cards over photos and wallpapers). It pairs with a thick glass's depth and shadow.
 */
export const glassWash = { thin: '50%', regular: '56%', thick: '54%', clear: '20%', dense: '78%' } as const
export const glassDark = { thin: 'rgb(0 0 0 / 0.32)', regular: 'rgb(20 20 24 / 0.48)', thick: 'rgb(20 20 24 / 0.48)', clear: 'rgb(20 20 24 / 0.3)', dense: 'rgb(20 20 24 / 0.72)' } as const
/** iOS 27's rim pair: the bright specular highlight and the darkened edge that seats the glass on
    light backgrounds. The shade is the alpha of a 1 px dark ring just inside the rim. */
export const glassEdge = { shade: '0.14' } as const

/** Blur radii used by glass & scrim surfaces. */
export const blur = {
  sm: '8px',
  md: '16px',
  lg: '24px',
  xl: '40px',
} as const

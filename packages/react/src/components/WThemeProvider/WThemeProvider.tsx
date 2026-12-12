/**
 * WThemeProvider — scopes a theme to a subtree: colour mode, motion scheme, reduced-motion policy,
 * seed colours, corner roundness and fonts, or a whole built-in `preset`. Nestable (a dark promo
 * band inside a light page) and carried into portalled dialogs/menus via context.
 *
 * Precedence: explicit props > preset > parent provider (shared with Vue via `resolveProviderConfig`).
 */
import {
  providerThemeAttr,
  resolveProviderConfig,
  themeStyle,
  type ColorMode,
  type MotionScheme,
  type ReducedMotionPolicy,
  type ThemeMode,
  type ThemeOptions,
  type ThemeSeeds,
} from '@wavekit/core'
import { useMemo, type CSSProperties, type ElementType, type HTMLAttributes, type ReactNode } from 'react'
import { WaveKitContext, useWaveKit } from '../../context.tsx'
import { useColorMode } from '../../hooks/useColorMode.ts'
import { useReducedMotion } from '../../hooks/useReducedMotion.ts'
import { cx } from '../../internal/cx.ts'
import { useMounted } from '../../internal/env.ts'

export interface WThemeProviderProps extends Omit<HTMLAttributes<HTMLElement>, 'children'> {
  theme?: ThemeMode
  motion?: MotionScheme
  reducedMotion?: ReducedMotionPolicy
  ripple?: boolean
  /** Liquid Glass for the components inside that have a glass surface (`true`, `'dark'`, or `false` to turn it off). */
  glass?: boolean | 'light' | 'dark'
  /** Custom seed colours; full palettes are generated in OKLCH. */
  seeds?: Partial<ThemeSeeds>
  /** Built-in preset id (`ocean`, `sunset`, `graphite`…); individual props override it. */
  preset?: string
  /** Corner roundness: 0 sharp, 1 default, 2 extra round. */
  roundness?: number
  /** Font stack overrides (`{ sans: "'Vazirmatn', sans-serif" }`). */
  fonts?: ThemeOptions['fonts']
  /** Render element. */
  as?: ElementType
  /** Apply app-level typography/background (`.wk-app`). Default true. */
  app?: boolean
  children?: ReactNode | ((state: { mode: ColorMode; reducedMotion: boolean }) => ReactNode)
}

export function WThemeProvider({
  theme,
  motion,
  reducedMotion,
  ripple,
  glass,
  seeds,
  preset,
  roundness,
  fonts,
  as: Tag = 'div',
  app = true,
  className,
  style,
  children,
  ...rest
}: WThemeProviderProps) {
  const parent = useWaveKit()
  // Inline objects (`seeds={{ … }}`) are new every render; key them by content so the context
  // value stays stable and descendants don't re-render needlessly.
  const seedsKey = JSON.stringify(seeds ?? null)
  const fontsKey = JSON.stringify(fonts ?? null)
  const resolved = useMemo(
    () => resolveProviderConfig(parent, { theme, motion, reducedMotion, ripple, glass, seeds, preset, roundness, fonts }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [parent, theme, motion, reducedMotion, ripple, glass, seedsKey, preset, roundness, fontsKey],
  )
  const { config, own } = resolved
  const mode = useColorMode(config.theme)
  const reduced = useReducedMotion(config)
  const mounted = useMounted()
  const ownStyle = useMemo(() => themeStyle(own, mode), [own, mode])

  return (
    <WaveKitContext.Provider value={config}>
      <Tag
        {...rest}
        className={cx({ 'wk-app': app, 'wk-theme-provider': true }, className)}
        data-wk-theme={providerThemeAttr(config.theme, mode, Boolean(own.seeds), mounted)}
        data-wk-motion={config.motion}
        data-wk-reduced-motion={reduced ? 'true' : undefined}
        style={ownStyle || style ? ({ ...ownStyle, ...style } as CSSProperties) : undefined}
      >
        {typeof children === 'function' ? children({ mode, reducedMotion: reduced }) : children}
      </Tag>
    </WaveKitContext.Provider>
  )
}

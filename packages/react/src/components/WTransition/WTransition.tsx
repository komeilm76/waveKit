/**
 * WTransition — enter/leave presets (the same `wk-t-*` CSS as Vue).
 *
 * - Entrances use a *spatial spring* (physically based, compositor-only CSS `linear()`).
 * - Exits are shorter and accelerate out (users care about what comes next, not what leaves).
 * - Reduced motion collapses every preset into a cross-fade (meaning preserved, motion removed).
 *
 * ```tsx
 * <WTransition name="fade-up" show={open}><div className="toast">Saved</div></WTransition>
 * ```
 */
import type { CSSProperties, ReactElement, Ref } from 'react'
import { CssTransition, type TransitionHooks } from '../../internal/CssTransition.tsx'
import type { TransitionPreset } from './types.ts'

export interface WTransitionProps extends TransitionHooks {
  show: boolean
  name?: TransitionPreset
  /** Use the spatial spring for entrances (default) or an emphasized-decelerate curve. */
  spring?: boolean
  /** Override the enter duration (ms). */
  duration?: number
  appear?: boolean
  /** Keep the element mounted while hidden (`display: none`). */
  keepMounted?: boolean
  children: ReactElement<{ className?: string; style?: CSSProperties; ref?: Ref<HTMLElement> }>
}

export function WTransition({ show, name = 'fade-up', spring = true, duration, appear = false, keepMounted = false, children, onBeforeEnter, ...hooks }: WTransitionProps) {
  const vars: Record<string, string> = {
    '--wk-t-enter-easing': spring ? 'var(--wk-spring-default-spatial)' : 'var(--wk-ease-emphasized-decelerate)',
    '--wk-t-enter-duration': duration ? `${duration}ms` : spring ? 'var(--wk-spring-default-spatial-duration)' : 'var(--wk-duration-medium2)',
  }
  return (
    <CssTransition
      name={`wk-t-${name}`}
      show={show}
      appear={appear}
      keepMounted={keepMounted}
      {...hooks}
      onBeforeEnter={(el) => {
        for (const [k, v] of Object.entries(vars)) el.style.setProperty(k, v)
        onBeforeEnter?.(el)
      }}
    >
      {children}
    </CssTransition>
  )
}

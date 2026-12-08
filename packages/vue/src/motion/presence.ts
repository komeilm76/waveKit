import type { InjectionKey } from 'vue'

/** Exit animations registered by WMotion / v-motion, looked up by WPresence's leave hook. */
export const exitRegistry = new WeakMap<Element, () => Promise<boolean>>()

export interface PresenceContext {
  /** Queue an enter; the presence batches same-tick enters to stagger them. */
  enter(start: (delay: number) => void): void
  /** False during the first render when `appear` is off. */
  shouldAnimate(): boolean
}
export const PRESENCE_KEY: InjectionKey<PresenceContext> = Symbol('wk-presence')

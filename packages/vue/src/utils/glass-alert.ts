import type { InjectionKey } from 'vue'

/**
 * Provided by WGlassAlert. Fields inside an alert sit on its glass: they draw flat (a faint fill;
 * glass inside glass only sees the panel). In its own module so the field family can read it
 * without importing the alert.
 */
export const GLASS_ALERT_KEY: InjectionKey<{ flat: true }> = Symbol('wk-glass-alert')

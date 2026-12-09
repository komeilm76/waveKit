import type { DisclosureValue } from '@wavekit/core'
import type { InjectionKey, Ref } from 'vue'

export type ExpansionPanelValue = DisclosureValue
export type ExpansionPanelVariant = 'elevated' | 'filled' | 'outlined'

export interface ExpansionPanelsContext {
  isOpen: (value: ExpansionPanelValue) => boolean
  /** False when the panel must stay open (single + mandatory, and it is the open one). */
  canToggle: (value: ExpansionPanelValue) => boolean
  toggle: (value: ExpansionPanelValue) => void
  variant: Ref<ExpansionPanelVariant>
  /** Panels share one surface (dividers between them) instead of being separate cards. */
  connected: Ref<boolean>
  headingLevel: Ref<number>
  disabled: Ref<boolean>
}

export const EXPANSION_PANELS_KEY: InjectionKey<ExpansionPanelsContext> = Symbol('wk-expansion-panels')

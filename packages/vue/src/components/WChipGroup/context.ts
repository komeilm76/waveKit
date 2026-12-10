import type { InjectionKey, Ref } from 'vue'

export type ChipValue = string | number

export interface ChipGroupContext {
  isSelected: (value: ChipValue) => boolean
  toggle: (value: ChipValue) => void
  disabled: Ref<boolean>
  /** Size for chips that don't set their own. */
  size?: Ref<ChipSize | undefined>
}
export type ChipSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl'
export const CHIP_GROUP_KEY: InjectionKey<ChipGroupContext> = Symbol('wk-chip-group')

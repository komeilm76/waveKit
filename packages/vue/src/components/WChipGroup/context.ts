import type { InjectionKey, Ref } from 'vue'

export type ChipValue = string | number

export interface ChipGroupContext {
  isSelected: (value: ChipValue) => boolean
  toggle: (value: ChipValue) => void
  disabled: Ref<boolean>
}
export const CHIP_GROUP_KEY: InjectionKey<ChipGroupContext> = Symbol('wk-chip-group')

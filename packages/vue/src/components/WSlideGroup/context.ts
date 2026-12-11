import type { InjectionKey } from 'vue'

export type SlideValue = string | number

export interface SlideGroupMember {
  value: () => SlideValue | undefined
  disabled: () => boolean
  el: () => HTMLElement | null
}

export interface SlideGroupContext {
  isSelected: (value: SlideValue) => boolean
  toggle: (value: SlideValue) => void
  select: (value: SlideValue, on: boolean) => void
  readonly disabled: boolean
  register: (member: SlideGroupMember) => () => void
}

export const SLIDE_GROUP_KEY: InjectionKey<SlideGroupContext> = Symbol('WSlideGroup')

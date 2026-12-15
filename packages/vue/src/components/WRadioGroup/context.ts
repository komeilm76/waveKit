import type { InjectionKey, Ref } from 'vue'

export type RadioValue = string | number | boolean

export interface RadioGroupContext {
  name: Ref<string>
  model: Ref<RadioValue | null | undefined>
  disabled: Ref<boolean>
  /** Fixed values: the radios stay focusable and announced but swallow changes. */
  readonly: Ref<boolean>
  error: Readonly<Ref<boolean>>
  select: (value: RadioValue) => void
}

export const RADIO_GROUP_KEY: InjectionKey<RadioGroupContext> = Symbol('wk-radio-group')

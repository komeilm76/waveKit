import type { InjectionKey } from 'vue'
import type { ButtonGroupContext } from './types.ts'

/** Provided by WButtonGroup; WButtons with a `value` in its slot join its selection. */
export const BUTTON_GROUP_KEY: InjectionKey<ButtonGroupContext> = Symbol('wk-button-group')

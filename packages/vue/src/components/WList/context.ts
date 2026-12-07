import type { InjectionKey } from 'vue'

export interface ListContext {
  /** Show dividers between items. */
  dividers: () => boolean
}
export const LIST_KEY: InjectionKey<ListContext> = Symbol('wk-list')

import { createToastQueue, type Toast, type ToastQueue } from '@wavekit/core'
import { inject, onScopeDispose, shallowRef, getCurrentScope, type InjectionKey, type ShallowRef } from 'vue'

export const SNACKBAR_KEY: InjectionKey<ToastQueue> = Symbol('wk-snackbar')

let globalQueue: ToastQueue | null = null
/** The app-wide queue used when no WSnackbarHost provides its own (`:queue`). */
export function getGlobalSnackbarQueue(): ToastQueue {
  return (globalQueue ??= createToastQueue())
}

/**
 * Show snackbars from anywhere:
 *
 * ```ts
 * const snackbar = useSnackbar()
 * snackbar.show({ message: 'Message archived', action: 'Undo', onAction: restore })
 * ```
 * Render one `<WSnackbarHost />` near the root of the app.
 */
export function useSnackbar(): ToastQueue & { currentRef: ShallowRef<Toast | null> } {
  const queue = (getCurrentScope() ? inject(SNACKBAR_KEY, null) : null) ?? getGlobalSnackbarQueue()
  const currentRef = shallowRef<Toast | null>(queue.current)
  const stop = queue.subscribe((t) => (currentRef.value = t))
  if (getCurrentScope()) onScopeDispose(stop)
  // Prototype-delegate so `current` / `pending` getters stay live.
  return Object.assign(Object.create(queue) as ToastQueue, { currentRef })
}

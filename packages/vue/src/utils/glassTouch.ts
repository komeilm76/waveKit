import { createGlassTouch, type GlassPointerEvent, type GlassTouchOptions } from '@wavekit/core'
import { onBeforeUnmount } from 'vue'

/** The pointer listeners of an interactive glass surface, for `v-on` on the surface itself. */
export interface GlassPointerHandlers {
  pointerenter: (e: PointerEvent) => void
  pointermove: (e: PointerEvent) => void
  pointerleave: (e: PointerEvent) => void
  pointerdown: (e: PointerEvent) => void
}

/**
 * Interactive glass for a component's own surface (a scroll field's wheel, a file drop zone, a code
 * field): core's `createGlassTouch` — the light that follows the pointer, the bloom and give of a
 * press — bound to the component's lifetime. `enabled` is read on every event, so glass turning off
 * or the control becoming disabled stops it at once. (liquid-glass.md §19.)
 */
export function useGlassTouch(options: GlassTouchOptions = {}): GlassPointerHandlers {
  const touch = createGlassTouch(options)
  onBeforeUnmount(() => touch.destroy())
  const on = (fn: (e: GlassPointerEvent) => void) => (e: PointerEvent) => fn(e)
  return { pointerenter: on(touch.pointerenter), pointermove: on(touch.pointermove), pointerleave: on(touch.pointerleave), pointerdown: on(touch.pointerdown) }
}

import { vClickOutside } from './click-outside.ts'
import { vDrag } from './drag.ts'
import { vIntersect } from './intersect.ts'
import { vMotion } from './motion.ts'
import { vMutate } from './mutate.ts'
import { vResize } from './resize.ts'
import { vReveal } from './reveal.ts'
import { vRipple } from './ripple.ts'
import { vScroll } from './scroll.ts'
import { vTooltip } from './tooltip.ts'
import { vTouch } from './touch.ts'
import { vTouchHold } from './touch-hold.ts'

/** Every WaveKit directive by its template name (`v-click-outside` → `'click-outside'`). */
export const directives = {
  ripple: vRipple,
  motion: vMotion,
  reveal: vReveal,
  'click-outside': vClickOutside,
  intersect: vIntersect,
  mutate: vMutate,
  resize: vResize,
  scroll: vScroll,
  tooltip: vTooltip,
  touch: vTouch,
  'touch-hold': vTouchHold,
  drag: vDrag,
} as const

export type WaveKitDirectiveName = keyof typeof directives

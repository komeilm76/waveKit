import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import { vClickOutside } from '../directives/click-outside.ts'
import { vDrag } from '../directives/drag.ts'
import { vIntersect } from '../directives/intersect.ts'
import { vMutate } from '../directives/mutate.ts'
import { vResize } from '../directives/resize.ts'
import { vScroll } from '../directives/scroll.ts'
import { vTooltip } from '../directives/tooltip.ts'
import { vTouch } from '../directives/touch.ts'
import { vTouchHold } from '../directives/touch-hold.ts'

const box = 'display: grid; place-items: center; padding: 16px; border-radius: 16px; background: var(--wk-color-surface-container-high); color: var(--wk-color-on-surface); font: 14px/1.4 var(--wk-font-sans); text-align: center'
const note = 'font: 13px/1.4 var(--wk-font-sans); color: var(--wk-color-on-surface-variant); margin: 8px 0 0'

const meta = {
  title: 'Directives/Overview',
  parameters: {
    docs: {
      description: {
        component:
          'The behaviour directives: `v-click-outside`, `v-intersect`, `v-mutate`, `v-resize`, `v-scroll`, `v-tooltip`, `v-touch`, `v-touch-hold` and `v-drag` (plus `v-ripple`, `v-motion` and `v-reveal`). `createWaveKit()` registers them all, or import them one by one. Each directive swaps inline handlers in place, so a re-render never drops a gesture in progress. Each one cleans up completely on unmount and reads its theme from the nearest WThemeProvider.',
      },
    },
  },
} satisfies Meta
export default meta

export const ClickOutside: StoryObj = {
  render: () => ({
    directives: { clickOutside: vClickOutside },
    setup() {
      const open = ref(false)
      const count = ref(0)
      const close = () => {
        if (open.value) count.value++
        open.value = false
      }
      return { open, count, close }
    },
    template: `<div>
      <button type="button" class="wk-button wk-button--filled" :aria-expanded="String(open)" @click="open = !open">Toggle panel</button>
      <div v-show="open" v-click-outside="{ handler: close, enabled: () => open }" style="${box}; margin-top: 12px; inline-size: 260px">Click or tap outside to close. Dragging a selection out of here doesn't count.</div>
      <p style="${note}">Closed by an outside click: {{ count }}</p>
    </div>`,
  }),
}

export const Tooltip: StoryObj = {
  render: () => ({
    directives: { tooltip: vTooltip },
    template: `<div class="sb-row" style="gap: 16px; padding: 48px 0">
      <button type="button" class="wk-button wk-button--outlined" v-tooltip="'Saves to your drive'">Save</button>
      <button type="button" class="wk-button wk-button--outlined" v-tooltip:bottom="'Below, flips when there is no room'">Bottom</button>
      <button type="button" class="wk-button wk-button--outlined" v-tooltip="{ text: 'No delay', placement: 'right', delay: 0 }">Right, instant</button>
    </div>
    <p style="${note}">Hover, Tab to a button, or long-press on touch. Escape hides it.</p>`,
  }),
}

export const TouchSwipe: StoryObj = {
  render: () => ({
    directives: { touch: vTouch },
    setup() {
      const last = ref('—')
      const set = (d: string) => () => (last.value = d)
      return { last, handlers: { left: set('left'), right: set('right'), up: set('up'), down: set('down') } }
    },
    template: `<div>
      <div v-touch.mouse="handlers" style="${box}; block-size: 160px; inline-size: 280px; user-select: none">Swipe in any direction<br />(mouse drags count with .mouse)</div>
      <p style="${note}" aria-live="polite">Last swipe: {{ last }}</p>
    </div>`,
  }),
}

export const TouchHold: StoryObj = {
  render: () => ({
    directives: { touchHold: vTouchHold },
    setup() {
      const held = ref(0)
      const pressing = ref(false)
      return { held, pressing }
    },
    template: `<div>
      <button type="button" class="wk-button wk-button--tonal" v-touch-hold.mouse="{ handler: () => { held++; pressing = false }, start: () => (pressing = true), cancel: () => (pressing = false) }">
        {{ pressing ? 'Keep holding…' : 'Press and hold' }}
      </button>
      <p style="${note}" aria-live="polite">Long-presses: {{ held }} (the click after a hold is swallowed)</p>
    </div>`,
  }),
}

export const Drag: StoryObj = {
  render: () => ({
    directives: { drag: vDrag },
    setup() {
      const pos = ref({ x: 0, y: 0 })
      return { pos, onEnd: (p: { x: number; y: number }) => (pos.value = { x: p.x, y: p.y }) }
    },
    template: `<div style="position: relative; block-size: 260px; border: 1px dashed var(--wk-color-outline-variant); border-radius: 16px">
      <div v-drag.parent="{ grid: 8, onEnd }" tabindex="0" role="group" aria-roledescription="draggable" aria-label="Sticky note, use arrow keys to move" style="${box}; position: absolute; inline-size: 140px; block-size: 100px; touch-action: pinch-zoom; cursor: grab">Drag me<br />(or focus + arrows)</div>
      <p style="${note}; position: absolute; inset-block-end: 8px; inset-inline-start: 12px">x {{ pos.x }}, y {{ pos.y }}</p>
    </div>`,
  }),
}

export const Observers: StoryObj = {
  render: () => ({
    directives: { intersect: vIntersect, resize: vResize, scroll: vScroll, mutate: vMutate },
    setup() {
      const visible = ref(false)
      const width = ref(0)
      const y = ref(0)
      const mutations = ref(0)
      const items = ref(['one'])
      return { visible, width, y, mutations, items }
    },
    template: `<div style="display: grid; gap: 16px; max-inline-size: 420px">
      <div v-resize="({ width: w }) => (width = Math.round(w))" style="${box}; resize: horizontal; overflow: auto; min-inline-size: 160px">v-resize: {{ width }} px wide (drag the corner)</div>
      <div v-scroll.self="(e, p) => (y = Math.round(p.y))" tabindex="0" role="region" aria-label="Scroll area" style="block-size: 120px; overflow: auto; border-radius: 16px; background: var(--wk-color-surface-container-low)">
        <div style="block-size: 400px; padding: 12px; font: 14px var(--wk-font-sans)">
          v-scroll.self: scrolled {{ y }} px
          <div v-intersect="(v) => (visible = v)" style="margin-top: 260px; padding: 8px; border-radius: 8px; background: var(--wk-color-tertiary-container)">v-intersect target</div>
        </div>
      </div>
      <p style="${note}">Target in view: {{ visible ? 'yes' : 'no' }}</p>
      <div v-mutate.child="() => mutations++" style="${box}">
        <span v-for="(it, i) in items" :key="i">{{ it }} </span>
      </div>
      <button type="button" class="wk-button wk-button--text" @click="items.push('more')">Add a child (v-mutate.child: {{ mutations }})</button>
    </div>`,
  }),
}

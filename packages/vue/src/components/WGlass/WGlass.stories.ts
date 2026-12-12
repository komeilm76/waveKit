import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import WSlider from '../WSlider/WSlider.vue'
import WGlass from './WGlass.vue'

const meta = {
  title: 'Effects/Liquid Glass',
  component: WGlass,
  args: { radius: 32, bezel: 22, thickness: 32, refraction: 1, blur: 1, specular: 0.6, surface: 'convex-squircle', tint: 'light', fallback: false, minScale: 0.25, dispersion: 0, feather: 0 },
  argTypes: {
    surface: { control: 'inline-radio', options: ['convex-circle', 'convex-squircle', 'concave', 'lip'] },
    tint: { control: 'inline-radio', options: ['light', 'dark', 'none'] },
    refraction: { control: { type: 'range', min: 0, max: 1.5, step: 0.05 } },
    specular: { control: { type: 'range', min: 0, max: 1, step: 0.05 } },
    minScale: { control: { type: 'range', min: 0, max: 1, step: 0.05 } },
    dispersion: { control: { type: 'range', min: 0, max: 1, step: 0.05 } },
    feather: { control: { type: 'range', min: 0, max: 3, step: 0.1 } },
  },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component: [
          '**Physically-based Liquid Glass.** The bezel is modelled as a height function (convex squircle by default). Light',
          'bends at it following **Snell’s law** (n = 1.5), and the resulting displacement field is baked into an `feDisplacementMap`,',
          'plus a rim-light specular map. Chromium renders true refraction through `backdrop-filter: url(#…)`.',
          'Safari and Firefox get a carefully tuned frosted fallback (blur, saturation and rim light), so the page never breaks.',
          'Maps only rebuild when the size changes. Animate `refraction` freely, because it only changes the filter scale.',
          'Edge controls from the iOS 26 study: `minScale` (how hard the rim may squeeze the backdrop; the raw ray-traced',
          'profile would fold it over), `dispersion` (a red/blue split in the outer band of the rim) and `feather` (a soft',
          'outline, the highlight peaking just inside it). The tab bar’s selection bubble is the soft-edged example (see Soft bubble).',
        ].join(' '),
      },
    },
  },
} satisfies Meta<typeof WGlass>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WGlass },
    setup: () => ({ args }),
    template: `<div class="sb-backdrop" style="border-radius: 0; min-block-size: 100vh">
      <WGlass v-bind="args" style="inline-size: min(360px, 80vw); block-size: 200px; display: grid; place-items: center">
        <span style="font: 600 28px/1 var(--wk-font-sans); color: white; text-shadow: 0 1px 8px rgb(0 0 0 / .4)">Liquid Glass</span>
      </WGlass></div>`,
  }),
}

export const DraggableLens: Story = {
  name: 'Draggable lens (touch & mouse)',
  args: { radius: 80, bezel: 40, thickness: 48 },
  render: (args) => ({
    components: { WGlass },
    setup() {
      const SIZE = 160
      const area = ref<HTMLElement | null>(null)
      const pos = ref({ x: 120, y: 120 })
      const dragging = ref(false)
      /** Keep the whole lens inside the backdrop, so it can never be lost off-screen. */
      const place = (x: number, y: number) => {
        const r = area.value?.getBoundingClientRect()
        pos.value = r ? { x: Math.min(Math.max(0, x), r.width - SIZE), y: Math.min(Math.max(0, y), r.height - SIZE) } : { x, y }
      }
      let start: { x: number; y: number; px: number; py: number } | null = null
      const down = (e: PointerEvent) => {
        if (!e.isPrimary || e.button > 0) return
        ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
        start = { x: e.clientX, y: e.clientY, px: pos.value.x, py: pos.value.y }
        dragging.value = true
      }
      const move = (e: PointerEvent) => {
        if (start) place(start.px + e.clientX - start.x, start.py + e.clientY - start.y)
      }
      const up = () => {
        start = null
        dragging.value = false
      }
      /** Arrow keys move it too (Shift for bigger steps). */
      const key = (e: KeyboardEvent) => {
        const step = e.shiftKey ? 40 : 8
        const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]
        if (!d) return
        e.preventDefault()
        place(pos.value.x + d[0]!, pos.value.y + d[1]!)
      }
      const onResize = () => place(pos.value.x, pos.value.y)
      onMounted(() => window.addEventListener('resize', onResize))
      onBeforeUnmount(() => window.removeEventListener('resize', onResize))
      return { args, area, pos, dragging, down, move, up, key, SIZE }
    },
    template: `<div ref="area" class="sb-backdrop" style="position: relative; border-radius: 0; min-block-size: 100vh; place-items: start">
      <div role="group" tabindex="0" aria-label="Glass lens: drag it, or move it with the arrow keys" class="sb-lens"
        :style="{ position: 'absolute', left: pos.x + 'px', top: pos.y + 'px', inlineSize: SIZE + 'px', blockSize: SIZE + 'px', borderRadius: args.radius + 'px', cursor: dragging ? 'grabbing' : 'grab', touchAction: 'none' }"
        @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @lostpointercapture="up" @keydown="key">
        <WGlass v-bind="args" tint="none" style="inline-size: 100%; block-size: 100%" />
      </div>
      <p style="position: absolute; inset-block-end: 16px; inset-inline-start: 16px; margin: 0; color: white; font: 500 14px var(--wk-font-sans)">Drag the lens, or focus it and use the arrow keys. Chromium shows real refraction; other browsers show frosted glass.</p>
    </div>`,
  }),
}

export const AnimatedRefraction: Story = {
  render: (args) => ({
    components: { WGlass, WSlider },
    setup: () => ({ args, r: ref(1) }),
    template: `<div class="sb-backdrop" style="border-radius: 0; min-block-size: 100vh; gap: 24px">
      <WGlass v-bind="args" :refraction="r" style="inline-size: 300px; block-size: 160px" />
      <WGlass v-bind="args" tint="dark" style="padding: 12px 20px; inline-size: min(320px, 80vw)"><WSlider v-model="r" label="Refraction" :min="0" :max="1.5" :step="0.05" /></WGlass>
    </div>`,
  }),
}

export const FallbackComparison: Story = {
  render: (args) => ({
    components: { WGlass },
    setup: () => ({ args }),
    template: `<div class="sb-backdrop" style="border-radius: 0; min-block-size: 100vh"><div class="sb-row" style="gap: 32px">
      <WGlass v-bind="args" style="inline-size: 220px; block-size: 140px; display: grid; place-items: center; color: white">Refraction</WGlass>
      <WGlass v-bind="args" fallback style="inline-size: 220px; block-size: 140px; display: grid; place-items: center; color: white">Frosted fallback</WGlass>
    </div></div>`,
  }),
}

/**
 * The tab bar's lifted selection bubble, as a standalone surface: a wide convex-circle rim that only squeezes the
 * backdrop to half (`min-scale` 0.5), a 0.6 px feathered outline with the highlight just inside it, and a slight
 * red/blue split where content crosses the rim (`dispersion` 0.3). Compare with the crisp default next to it.
 */
export const SoftBubble: Story = {
  name: 'Soft bubble',
  render: () => ({
    components: { WGlass },
    template: `<div class="sb-backdrop" style="min-block-size: 100vh; border-radius: 0; display: flex; flex-wrap: wrap; gap: 32px; place-content: center; padding: 24px">
      <WGlass tint="none" :radius="999" surface="convex-circle" :bezel="24" :thickness="18" :min-scale="0.5" :blur="0" :specular="0.75" :feather="0.6" :dispersion="0.3"
        style="inline-size: 184px; block-size: 140px; display: grid; place-items: center; color: white; font-weight: 600">Soft</WGlass>
      <WGlass tint="none" :radius="999" :blur="0" style="inline-size: 184px; block-size: 140px; display: grid; place-items: center; color: white; font-weight: 600">Default</WGlass>
    </div>`,
  }),
}

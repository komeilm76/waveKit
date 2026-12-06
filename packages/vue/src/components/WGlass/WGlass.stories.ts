import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WSlider from '../WSlider/WSlider.vue'
import WGlass from './WGlass.vue'

const meta = {
  title: 'Effects/Liquid Glass',
  component: WGlass,
  args: { radius: 32, bezel: 22, thickness: 32, refraction: 1, blur: 1, specular: 0.6, surface: 'convex-squircle', tint: 'light', fallback: false },
  argTypes: {
    surface: { control: 'inline-radio', options: ['convex-circle', 'convex-squircle', 'concave', 'lip'] },
    tint: { control: 'inline-radio', options: ['light', 'dark', 'none'] },
    refraction: { control: { type: 'range', min: 0, max: 1.5, step: 0.05 } },
    specular: { control: { type: 'range', min: 0, max: 1, step: 0.05 } },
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
      const pos = ref({ x: 120, y: 120 })
      let start: { x: number; y: number; px: number; py: number } | null = null
      const down = (e: PointerEvent) => {
        ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
        start = { x: e.clientX, y: e.clientY, px: pos.value.x, py: pos.value.y }
      }
      const move = (e: PointerEvent) => {
        if (start) pos.value = { x: start.px + e.clientX - start.x, y: start.py + e.clientY - start.y }
      }
      const up = () => (start = null)
      return { args, pos, down, move, up }
    },
    template: `<div class="sb-backdrop" style="border-radius: 0; min-block-size: 100vh; place-items: start">
      <WGlass v-bind="args" tint="none" :style="{ position: 'absolute', left: pos.x + 'px', top: pos.y + 'px', inlineSize: '160px', blockSize: '160px', cursor: 'grab', touchAction: 'none' }"
        @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" />
      <p style="position: absolute; bottom: 16px; left: 16px; margin: 0; color: white; font: 500 14px var(--wk-font-sans)">Drag the lens. Chromium shows real refraction; other browsers show frosted glass.</p>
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

import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WSlider from './WSlider.vue'

const meta = {
  title: 'Components/Slider',
  component: WSlider,
  args: { label: 'Volume', min: 0, max: 100, step: 1, bubble: true, ticks: false, disabled: false },
  parameters: {
    docs: {
      description: {
        component: 'Press anywhere to jump, then drag. On touch the page still scrolls vertically. While dragging, the thumb turns into a thin pill and a value bubble appears **above the finger**, where the finger does not hide it. Keyboard: arrows, PageUp/PageDown, Home/End. Works in RTL.',
      },
    },
  },
} satisfies Meta<typeof WSlider>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({ components: { WSlider }, setup: () => ({ args, v: ref(40) }), template: `<div style="inline-size: min(420px, var(--sb-avail)); padding-top: 48px"><WSlider v-bind="args" v-model="v" /><p class="sb-label">value: {{ v }}</p></div>` }),
}

export const Stepped: Story = { ...Playground, args: { label: 'Rating', min: 0, max: 10, step: 1, ticks: true } }

export const Formatted: Story = {
  args: { label: 'Opacity', min: 0, max: 1, step: 0.05, format: (v: number) => `${Math.round(v * 100)} %` },
  render: (args) => ({ components: { WSlider }, setup: () => ({ args, v: ref(0.6) }), template: `<div style="inline-size: min(420px, var(--sb-avail)); padding-top: 48px"><WSlider v-bind="args" v-model="v" /><div :style="{ opacity: v, height: '48px', borderRadius: '12px', background: 'var(--wk-color-primary)', marginTop: '16px' }" /></div>` }),
}

export const Disabled: Story = { ...Playground, args: { disabled: true } }

export const Sizes: Story = {
  render: () => ({
    components: { WSlider },
    setup: () => ({ v: ref(40), sizes: ['xs', 'sm', 'md', 'lg', 'xl'] as const }),
    template: `<div style="display:grid;gap:16px;inline-size:min(420px, var(--sb-avail));padding-top:48px">
      <WSlider v-for="s in sizes" :key="s" v-model="v" :size="s" :label="'Size ' + s" />
    </div>`,
  }),
}

export const Centered: Story = {
  args: { label: 'Exposure', min: -2, max: 2, step: 0.1, centered: true, format: (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)} EV` },
  render: (args) => ({ components: { WSlider }, setup: () => ({ args, v: ref(0.7) }), template: `<div style="inline-size: min(420px, var(--sb-avail)); padding-top: 48px"><WSlider v-bind="args" v-model="v" /><p class="sb-label">value: {{ v }}</p></div>` }),
}

export const Vertical: Story = {
  render: () => ({
    components: { WSlider },
    setup: () => ({ a: ref(60), b: ref(30), c: ref(0) }),
    template: `<div style="display:flex;gap:40px;align-items:end;padding-block:16px;padding-inline-start:72px">
      <WSlider v-model="a" orientation="vertical" label="Volume" />
      <WSlider v-model="b" orientation="vertical" size="lg" label="Bass" />
      <WSlider v-model="c" orientation="vertical" size="md" centered :min="-12" :max="12" label="Treble" />
    </div>`,
  }),
}

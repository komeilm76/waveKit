import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WRangeSlider from './WRangeSlider.vue'

const meta = {
  title: 'Components/RangeSlider',
  component: WRangeSlider,
  args: { label: 'Price', min: 0, max: 1000, step: 10, minDistance: 0, bubble: true, ticks: false, disabled: false },
  parameters: {
    docs: {
      description: {
        component:
          'Two thumbs on one track (M3 range slider). Press the track to grab the **closer** thumb; the thumbs never cross, and `minDistance` keeps them apart. Each thumb is its own slider for assistive tech ("Minimum", "Maximum"), and its limit is the other thumb. Keyboard per thumb: arrows, PageUp/PageDown, Home/End. Works in RTL. With `name`, the form receives both values under one name.',
      },
    },
  },
} satisfies Meta<typeof WRangeSlider>
export default meta
type Story = StoryObj<typeof meta>

const price = (v: number) => `€${v}`

export const Playground: Story = {
  args: { format: price },
  render: (args) => ({
    components: { WRangeSlider },
    setup: () => ({ args, v: ref<[number, number]>([200, 650]) }),
    template: `<div style="inline-size: min(420px, var(--sb-avail)); padding-top: 48px"><WRangeSlider v-bind="args" v-model="v" /><p class="sb-label">value: {{ v }}</p></div>`,
  }),
}

export const MinimumDistance: Story = {
  // Its own value: the Playground's [200, 650] lies far outside 6–22 (both thumbs pinned at the end).
  render: (args) => ({
    components: { WRangeSlider },
    setup: () => ({ args, v: ref<[number, number]>([9, 18]) }),
    template: `<div style="inline-size: min(420px, var(--sb-avail)); padding-top: 48px"><WRangeSlider v-bind="args" v-model="v" /><p class="sb-label">value: {{ v }}</p></div>`,
  }),
  args: { label: 'Opening hours', min: 6, max: 22, step: 1, minDistance: 2, ticks: true, format: (v: number) => `${v}:00`, labels: { start: 'Opens', end: 'Closes' } },
}

export const Disabled: Story = { ...Playground, args: { disabled: true, format: price } }

/** Sizes: the same M3 Expressive track scale as WSlider (16 / 24 / 40 / 56 / 96 px). */
export const Sizes: Story = {
  render: () => ({
    components: { WRangeSlider },
    setup: () => ({ v: ref<[number, number]>([20, 70]), sizes: ['xs', 'sm', 'md', 'lg', 'xl'] as const }),
    template: `<div style="display:grid;gap:16px;inline-size:min(420px, var(--sb-avail));padding-top:48px">
      <WRangeSlider v-for="s in sizes" :key="s" v-model="v" :size="s" :label="'Size ' + s" />
    </div>`,
  }),
}

/** Marks: labelled stops; screen readers hear the label when a thumb sits on one. */
export const Marks: Story = {
  render: () => ({
    components: { WRangeSlider },
    setup: () => ({ v: ref<[number, number]>([9, 17]), hours: [0, 6, 9, 12, 17, 21, 24].map((h) => ({ value: h, label: `${String(h).padStart(2, '0')}:00` })) }),
    template: `<div style="inline-size:min(480px, var(--sb-avail));padding-top:48px">
      <WRangeSlider v-model="v" :min="0" :max="24" :marks="hours" size="sm" label="Quiet hours" :labels="{ start: 'From', end: 'Until' }" />
    </div>`,
  }),
}

/** Vertical: the range grows upward; ↑/↓ move the focused thumb (never mirrored in RTL). */
export const Vertical: Story = {
  render: () => ({
    components: { WRangeSlider },
    setup: () => ({ a: ref<[number, number]>([20, 80]), b: ref<[number, number]>([30, 60]), c: ref<[number, number]>([1, 3]) }),
    template: `<div style="display:flex;gap:48px;align-items:end;padding-block:16px;padding-inline-start:72px">
      <WRangeSlider v-model="a" orientation="vertical" label="Band" />
      <WRangeSlider v-model="b" orientation="vertical" size="md" label="Comfort" />
      <WRangeSlider v-model="c" orientation="vertical" :min="0" :max="4" :marks="[{ value: 0, label: 'Low' }, { value: 2, label: 'Mid' }, { value: 4, label: 'High' }]" label="Levels" />
    </div>`,
  }),
}


/**
 * **Liquid Glass** (`glass`, or the site-wide setting), as WSlider: a translucent track and two white
 * knobs centred on their values. The knob being dragged swells into a clear lens, so the fill (and
 * the other knob, when close) refracts through it. The track keeps half a knob of room at each end;
 * on the thick tracks the knobs are upright handles. Keyboard, marks, the bubble and the vertical
 * orientation work as on the standard range slider.
 */
export const Glass: Story = {
  args: { glass: true, format: price },
  argTypes: { glass: { control: 'inline-radio', options: [false, true, 'dark'] } },
  render: (args) => ({
    components: { WRangeSlider },
    setup: () => ({ args, a: ref<[number, number]>([200, 650]), b: ref<[number, number]>([300, 700]), c: ref<[number, number]>([20, 60]), d: ref<[number, number]>([400, 400]) }),
    template: `<section aria-label="Glass range sliders" class="sb-backdrop sb-backdrop--themed"><div class="sb-row" style="align-items: center; gap: 40px">
      <div class="sb-col" style="inline-size: min(320px, 60vw); gap: 28px">
        <WRangeSlider v-bind="args" v-model="a" label="Price" />
        <WRangeSlider v-bind="args" v-model="b" label="Price (md)" size="md" />
        <WRangeSlider v-bind="args" v-model="d" label="Collapsed" size="sm" :marks="[0, 500, 1000]" />
        <WRangeSlider v-bind="args" :model-value="[250, 750]" label="Disabled" disabled />
        <WRangeSlider v-bind="args" :model-value="[100, 900]" label="Budget" error="At most 800" />
      </div>
      <div style="block-size: 220px"><WRangeSlider v-bind="args" v-model="c" :min="0" :max="100" :step="1" :format="undefined" label="Level" orientation="vertical" /></div>
    </div></section>`,
  }),
}

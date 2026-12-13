import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { computed, ref } from 'vue'
import WScrollField from './WScrollField.vue'

const meta = {
  title: 'Components/Scroll Field',
  component: WScrollField,
  args: { label: 'Quantity', min: 0, max: 99, step: 1, loop: false, disabled: false, readonly: false },
  argTypes: { size: { control: 'inline-radio', options: [undefined, 'sm', 'md', 'lg'] } },
  parameters: {
    docs: {
      description: {
        component:
          'M3 Expressive scroll field. **Scroll**: drag or flick vertically (follows the finger, projects the fling, settles on a value; rubber band at finite ends), one value per mouse-wheel notch, tap a neighbour to select it. **Type**: focus and type; Enter/blur commits (clamped or wrapped), Escape reverts. A `spinbutton` for assistive tech: arrows, PageUp/PageDown, Home/End. Sizes follow the digits (sm 1–2, md 3, lg 4). Compose several for compound values.',
      },
    },
  },
  render: (args) => ({
    components: { WScrollField },
    setup: () => ({ args, v: ref(12) }),
    template: `<div style="display:grid;gap:12px;justify-items:center">
      <WScrollField v-bind="args" v-model="v" />
      <p style="margin:0">Value: <strong>{{ v }}</strong></p>
    </div>`,
  }),
} satisfies Meta<typeof WScrollField>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {}

export const Sizes: Story = {
  render: () => ({
    components: { WScrollField },
    setup: () => ({ a: ref(7), b: ref(120), c: ref(2026) }),
    template: `<div style="display:flex;gap:24px;align-items:end;flex-wrap:wrap;justify-content:center">
      <WScrollField v-model="a" label="Small (2 digits)" :max="99" />
      <WScrollField v-model="b" label="Medium (3 digits)" :max="999" />
      <WScrollField v-model="c" label="Large (4 digits)" :min="1900" :max="2100" />
    </div>`,
  }),
}

export const Looping: Story = {
  args: { label: 'Minutes', min: 0, max: 59, loop: true, pad: 2, suffix: 'min' },
}

export const CombinedTime: Story = {
  render: () => ({
    components: { WScrollField },
    setup: () => {
      const h = ref(9)
      const m = ref(30)
      return { h, m, out: computed(() => `${String(h.value).padStart(2, '0')}:${String(m.value).padStart(2, '0')}`) }
    },
    template: `<div style="display:grid;gap:12px;justify-items:center">
      <div role="group" aria-label="Alarm time" style="display:flex;align-items:center;gap:8px;direction:ltr">
        <WScrollField v-model="h" label="Hours" hide-label :max="23" loop :pad="2" />
        <span aria-hidden="true" style="font:400 36px/1 var(--wk-font-sans);color:var(--wk-color-on-surface-variant)">:</span>
        <WScrollField v-model="m" label="Minutes" hide-label :max="59" :step="5" loop :pad="2" />
      </div>
      <p style="margin:0">Alarm: <strong>{{ out }}</strong></p>
    </div>`,
  }),
}

export const CombinedMeasurement: Story = {
  render: () => ({
    components: { WScrollField },
    setup: () => ({ ft: ref(5), inch: ref(9) }),
    template: `<div role="group" aria-label="Height" style="display:flex;gap:16px;align-items:end">
      <WScrollField v-model="ft" label="Feet" suffix="ft" :min="3" :max="8" />
      <WScrollField v-model="inch" label="Inches" suffix="in" :max="11" loop />
    </div>`,
  }),
}

export const Decimal: Story = {
  args: { label: 'Weight', min: 40, max: 150, step: 0.5, suffix: 'kg', size: 'md' },
  render: (args) => ({
    components: { WScrollField },
    setup: () => ({ args, v: ref(72.5) }),
    template: `<div style="display:grid;gap:12px;justify-items:center"><WScrollField v-bind="args" v-model="v" /><p style="margin:0">{{ v }} kg</p></div>`,
  }),
}

export const States: Story = {
  render: () => ({
    components: { WScrollField },
    setup: () => ({ v: ref(4) }),
    template: `<div style="display:flex;gap:24px">
      <WScrollField v-model="v" label="Disabled" disabled />
      <WScrollField v-model="v" label="Read-only" readonly />
    </div>`,
  }),
}

/**
 * **Liquid Glass** (`glass`, or the site-wide setting): the wheel is a pane of glass and the selected
 * band a tinted lens. A light follows the pointer; drag the wheel: the pane gives and the lens swells,
 * settling with the value. Focus and type: an accent rim.
 */
export const Glass: Story = {
  args: { glass: true },
  argTypes: { glass: { control: 'inline-radio', options: [false, true, 'dark'] } },
  render: (args) => ({
    components: { WScrollField },
    setup: () => ({ args, h: ref(7), m: ref(30), w: ref(72) }),
    template: `<section aria-label="Glass scroll fields" :class="['sb-backdrop', args.glass === 'dark' ? '' : 'sb-backdrop--themed']"><div class="sb-row" style="gap: 24px; align-items: end">
      <WScrollField :glass="args.glass" v-model="h" label="Hours" :max="23" :pad="2" loop />
      <WScrollField :glass="args.glass" v-model="m" label="Minutes" :max="59" :pad="2" loop />
      <WScrollField :glass="args.glass" v-model="w" label="Weight" :min="30" :max="200" suffix="kg" error="Check this" />
      <WScrollField :glass="args.glass" :model-value="3" label="Locked" disabled />
    </div></section>`,
  }),
}
export const GlassDark: Story = { ...Glass, name: 'Glass (dark)', args: { glass: 'dark' } }

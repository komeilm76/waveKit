import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WNumberInput from './WNumberInput.vue'

const meta = {
  title: 'Components/Number Input',
  component: WNumberInput,
  args: { label: 'Quantity', variant: 'filled', min: 0, max: 99, step: 1, controls: 'split', disabled: false, readonly: false },
  argTypes: { variant: { control: 'inline-radio', options: ['filled', 'outlined', 'underlined'] }, size: { control: 'inline-radio', options: ['xs', 'sm', 'md', 'lg', 'xl'] }, controls: { control: 'inline-radio', options: ['split', 'end', 'none'] } },
  parameters: { docs: { description: { component: 'A spinbutton without the quirks of `type="number"`: the wheel never changes it, invalid characters are dropped and a decimal comma is accepted. Arrow, Page and Home/End keys work. The 48 px − / + buttons repeat while held. The value is clamped and rounded on blur.' } } },
} satisfies Meta<typeof WNumberInput>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({ components: { WNumberInput }, setup: () => ({ args, v: ref<number | null>(1) }), template: `<div style="max-inline-size: 280px"><WNumberInput v-bind="args" v-model="v" /><p style="font: 13px var(--wk-font-sans)">Value: {{ v }}</p></div>` }),
}
export const Decimal: Story = {
  render: () => ({ components: { WNumberInput }, setup: () => ({ v: ref<number | null>(2.5) }), template: `<div style="max-inline-size: 280px"><WNumberInput v-model="v" label="Weight" suffix="kg" :step="0.5" :min="0" controls="end" variant="outlined" helper="Steps of 0.5 kg" /></div>` }),
}

/**
 * Liquid Glass (`glass`, or the site-wide setting): the filled field on a glass container, as
 * WTextField. The rim shows the state: focused, error (a red rim and a faint red in the glass) and
 * disabled all keep the glass underneath.
 */
export const Glass: Story = {
  args: { glass: true },
  argTypes: { glass: { control: 'inline-radio', options: [false, true, 'dark'] } },
  render: (args) => ({
    components: { WNumberInput },
    setup: () => ({ args, qty: ref(2) }),
    template: `<div class="sb-backdrop sb-backdrop--themed"><div class="sb-col" style="inline-size: min(340px, 100%); gap: 20px">
      <WNumberInput v-bind="args" v-model="qty" label="Quantity" helper="1 – 12 per order" :min="1" :max="12" />
      <WNumberInput v-bind="args" :model-value="15" label="Error" :min="1" :max="12" error="At most 12 per order" />
      <WNumberInput v-bind="args" :model-value="3" label="Disabled" disabled />
    </div></div>`,
  }),
}

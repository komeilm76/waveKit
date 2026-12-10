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

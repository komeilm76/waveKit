import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WOtpInput from './WOtpInput.vue'

const meta = {
  title: 'Components/OTP Input',
  component: WOtpInput,
  args: { length: 6, type: 'number', label: 'Verification code', mask: false, split: undefined, disabled: false },
  argTypes: { type: { control: 'inline-radio', options: ['number', 'text'] } },
  parameters: { docs: { description: { component: 'One-time code in boxes. A single real input lies over the boxes, so SMS autofill (`one-time-code`), paste and undo work, and screen readers hear one labelled field. Invalid characters are dropped, and `complete` fires when the code is full.' } } },
} satisfies Meta<typeof WOtpInput>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WOtpInput },
    setup: () => ({ args, code: ref(''), done: ref('') }),
    template: `<div><WOtpInput v-bind="args" v-model="code" helper="We sent a code to your phone" @complete="done = $event" /><p style="font: 13px var(--wk-font-sans)" aria-live="polite">{{ done ? 'Complete: ' + done : '' }}</p></div>`,
  }),
}
export const SplitAndMasked: Story = { args: { split: 3, mask: true, label: 'PIN' } }
export const Letters: Story = { args: { type: 'text', length: 5, label: 'Invite code', uppercase: true } }
export const WithError: Story = {
  render: () => ({ components: { WOtpInput }, setup: () => ({ code: ref('123456') }), template: `<WOtpInput v-model="code" error="That code is not correct" />` }),
}

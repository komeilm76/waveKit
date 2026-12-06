import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WAvatar from '../WAvatar/WAvatar.vue'
import WButton from '../WButton/WButton.vue'
import WBadge from './WBadge.vue'

const bell = `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path fill="currentColor" d="M4 19v-2h2v-7q0-2.08 1.25-3.69T10.5 4.2V3.5q0-.63.44-1.06T12 2q.63 0 1.06.44.44.43.44 1.06v.7q2 .5 3.25 2.11T18 10v7h2v2Zm8 3q-.83 0-1.41-.59Q10 20.83 10 20h4q0 .83-.59 1.41Q12.83 22 12 22Z"/></svg>`

const meta = {
  title: 'Components/Badge',
  component: WBadge,
  args: { content: 3, max: 99, dot: false, showZero: false, hidden: false, color: 'error', label: '3 notifications' },
  argTypes: { color: { control: 'inline-radio', options: ['error', 'primary', 'secondary', 'tertiary'] } },
  parameters: {
    docs: {
      description: {
        component: 'Status dot or count on the top-end corner (RTL-aware). New counts **pop** with a fast spatial spring; appearing / disappearing scales from the corner. `label` gives screen readers a sentence instead of a bare number.',
      },
    },
  },
} satisfies Meta<typeof WBadge>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WBadge },
    setup: () => ({ args, bell }),
    template: `<WBadge v-bind="args"><span v-html="bell" style="display:inline-flex" /></WBadge>`,
  }),
}

export const LiveCounter: Story = {
  render: () => ({
    components: { WBadge, WButton, WAvatar },
    setup: () => ({ n: ref(1), bell }),
    template: `<div class="sb-row" style="gap: 32px; align-items: center">
      <WBadge :content="n" :label="n + ' unread'"><span v-html="bell" style="display:inline-flex" /></WBadge>
      <WBadge :content="n * 37" :max="99"><span v-html="bell" style="display:inline-flex" /></WBadge>
      <WBadge dot :hidden="n % 2 === 0" color="primary"><WAvatar name="Ada Lovelace" /></WBadge>
      <WButton variant="tonal" @click="n++">+1</WButton>
      <WButton variant="text" @click="n = 0">Clear</WButton>
    </div>`,
  }),
}

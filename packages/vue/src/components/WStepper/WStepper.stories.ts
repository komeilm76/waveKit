import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WButton from '../WButton/WButton.vue'
import WStepper from './WStepper.vue'

const steps = [
  { title: 'Account', description: 'Email and password' },
  { title: 'Profile', description: 'Optional details', optional: true },
  { title: 'Plan' },
  { title: 'Review' },
]

const meta = {
  title: 'Data/Stepper',
  component: WStepper,
  args: { steps, linear: true, orientation: 'auto' },
  argTypes: { orientation: { control: 'inline-radio', options: ['auto', 'horizontal', 'vertical'] } },
  parameters: {
    docs: {
      description: {
        component:
          'Multi-step flow. Steps are a list of buttons with `aria-current="step"` and a visually hidden state ("completed", "error", "optional"). In `linear` mode you can only jump back or to the next step. Changing step **moves focus to the panel** so screen-reader and keyboard users land on the new content; panels slide in the direction of travel (horizontal) or expand in place (vertical, the default on phones).',
      },
    },
  },
} satisfies Meta<typeof WStepper>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WStepper, WButton },
    setup: () => ({ args, step: ref(0) }),
    template: `
      <WStepper v-bind="args" v-model="step">
        <template #default="{ step: s, next, prev, isFirst, isLast }">
          <p>Content for <strong>{{ s.title }}</strong>.</p>
          <div style="display: flex; gap: 8px">
            <WButton variant="text" :disabled="isFirst" @click="prev">Back</WButton>
            <WButton @click="next">{{ isLast ? 'Finish' : 'Continue' }}</WButton>
          </div>
        </template>
      </WStepper>`,
  }),
}
export const Vertical: Story = { ...Playground, args: { orientation: 'vertical' } }
export const WithError: Story = { ...Playground, args: { steps: [{ title: 'Account', completed: true }, { title: 'Payment', error: 'Card declined' }, { title: 'Review' }] } }

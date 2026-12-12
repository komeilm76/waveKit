import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import { iconSvg, icons } from '../../stories/icons.ts'
import WSplitButton from './WSplitButton.vue'

const meta = {
  title: 'Actions/Split button',
  component: WSplitButton,
  args: {
    label: 'Send',
    variant: 'filled',
    size: 'md',
    disabled: false,
    items: [
      { value: 'schedule', label: 'Schedule send' },
      { value: 'draft', label: 'Save as draft' },
      { value: 'discard', label: 'Discard', danger: true, divider: true },
    ],
  },
  argTypes: {
    variant: { control: 'inline-radio', options: ['filled', 'tonal', 'outlined', 'elevated'] },
    size: { control: 'inline-radio', options: ['xs', 'sm', 'md', 'lg', 'xl'] },
  },
  parameters: {
    docs: {
      description: {
        component:
          'The main action plus a menu of alternatives. Opening the menu **morphs the trailing segment into a circle** and spins the chevron, so the control visibly becomes the thing that is open. ↓ / ↑ on the trailing button open the menu at the first / last item.',
      },
    },
  },
} satisfies Meta<typeof WSplitButton>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WSplitButton },
    setup: () => ({ args, log: ref('—'), send: iconSvg(icons.send) }),
    template: `<div class="sb-col" style="align-items:flex-start">
      <WSplitButton v-bind="args" @click="log = 'Sent'" @select="(v) => (log = 'Chose ' + v)">
        <template #leading><span v-html="send" style="display:inline-flex" /></template>
      </WSplitButton>
      <p>Last: <strong>{{ log }}</strong></p>
    </div>`,
  }),
}
export const Tonal: Story = { ...Playground, args: { variant: 'tonal' } }
export const Large: Story = { ...Playground, args: { size: 'lg', variant: 'elevated' } }

/** Every colour role in the default (filled) and tonal variants. */
export const Colours: Story = {
  render: (args) => ({
    components: { WSplitButton },
    setup: () => ({ args, colors: ['primary', 'secondary', 'tertiary', 'error', 'success', 'warning', 'neutral'] as const }),
    template: `<div class="sb-col" style="align-items:flex-start">
      <div v-for="c in colors" :key="c" class="sb-row">
        <WSplitButton v-bind="args" :color="c" />
        <WSplitButton v-bind="args" :color="c" variant="tonal" />
      </div>
    </div>`,
  }),
}

/** `glass`: both halves and the menu are Liquid Glass (left unset, they follow the site-wide setting). */
export const Glass: Story = {
  args: { glass: true },
  argTypes: { glass: { control: 'inline-radio', options: [false, true, 'dark'] } },
  render: (args) => ({
    components: { WSplitButton },
    setup: () => ({ args }),
    template: `<div class="sb-backdrop sb-backdrop--themed"><div class="sb-row" style="gap: 16px">
      <WSplitButton v-bind="args">Save</WSplitButton>
      <WSplitButton v-bind="args" variant="tonal">Save</WSplitButton>
    </div></div>`,
  }),
}

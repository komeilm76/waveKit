import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import { iconSvg, icons } from '../../stories/icons.ts'
import type { ButtonGroupValue } from './types.ts'
import WButtonGroup from './WButtonGroup.vue'

const meta = {
  title: 'Actions/Button group',
  component: WButtonGroup,
  args: {
    items: [
      { value: 'day', label: 'Day' },
      { value: 'week', label: 'Week' },
      { value: 'month', label: 'Month' },
      { value: 'year', label: 'Year' },
    ],
    variant: 'standard',
    buttonVariant: 'tonal',
    size: 'md',
    select: 'none',
    mandatory: false,
    label: 'Calendar range',
  },
  argTypes: {
    variant: { control: 'inline-radio', options: ['standard', 'connected'] },
    buttonVariant: { control: 'inline-radio', options: ['filled', 'tonal', 'outlined', 'elevated', 'text', 'glass'] },
    color: { control: 'inline-radio', options: ['primary', 'secondary', 'tertiary', 'error', 'success', 'warning', 'neutral'] },
    size: { control: 'inline-radio', options: ['xs', 'sm', 'md', 'lg', 'xl'] },
    select: { control: 'inline-radio', options: ['none', 'single', 'multiple'] },
  },
  parameters: {
    docs: {
      description: {
        component:
          '**Press and hold** a button in a standard group: it widens while its neighbours yield the space, all on one spring — the row feels like one physical object. **Connected** groups are segmented controls whose selected button morphs from a squircle segment to a full pill.',
      },
    },
  },
} satisfies Meta<typeof WButtonGroup>
export default meta
type Story = StoryObj<typeof meta>

export const Standard: Story = {
  render: (args) => ({
    components: { WButtonGroup },
    setup: () => ({ args, v: ref<ButtonGroupValue | ButtonGroupValue[] | null>(null) }),
    template: `<div class="sb-col" style="align-items:flex-start"><WButtonGroup v-bind="args" v-model="v" /><p>Value: <code>{{ v }}</code></p></div>`,
  }),
}

export const ConnectedSingleSelect: Story = {
  args: { variant: 'connected', select: 'single', mandatory: true, buttonVariant: 'tonal' },
  render: (args) => ({
    components: { WButtonGroup },
    setup: () => ({ args, v: ref<ButtonGroupValue | ButtonGroupValue[] | null>('week') }),
    template: `<div class="sb-col" style="align-items:flex-start"><WButtonGroup v-bind="args" v-model="v" /><p>Value: <code>{{ v }}</code></p></div>`,
  }),
}

export const IconToolbarMultiple: Story = {
  args: {
    variant: 'standard',
    select: 'multiple',
    buttonVariant: 'tonal',
    label: 'Message actions',
    items: [
      { value: 'fav', icon: iconSvg(icons.heart), ariaLabel: 'Favourite' },
      { value: 'share', icon: iconSvg(icons.share), ariaLabel: 'Share' },
      { value: 'edit', icon: iconSvg(icons.edit), ariaLabel: 'Edit' },
      { value: 'delete', icon: iconSvg(icons.delete), ariaLabel: 'Delete' },
    ],
  },
  render: Standard.render,
}

/** Every colour role, connected and single-select, so the selected (filled) segment shows each role's contrast. */
export const Colours: Story = {
  render: (args) => ({
    components: { WButtonGroup },
    setup: () => ({ args, v: ref<ButtonGroupValue | null>('week'), colors: ['primary', 'secondary', 'tertiary', 'error', 'success', 'warning', 'neutral'] as const }),
    template: `<div class="sb-col" style="align-items:flex-start">
      <WButtonGroup v-for="c in colors" :key="c" v-bind="args" :color="c" :label="c + ' range'" variant="connected" select="single" v-model="v" />
    </div>`,
  }),
}


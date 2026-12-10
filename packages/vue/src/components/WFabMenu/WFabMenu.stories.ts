import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import { iconSvg, icons } from '../../stories/icons.ts'
import WFabMenu from './WFabMenu.vue'

const meta = {
  title: 'Actions/FAB menu',
  component: WFabMenu,
  args: {
    label: 'Create',
    items: [
      { value: 'mail', label: 'Email', icon: iconSvg(icons.mail) },
      { value: 'share', label: 'Share link', icon: iconSvg(icons.share) },
      { value: 'edit', label: 'Note', icon: iconSvg(icons.edit) },
    ],
  },
  argTypes: {
    color: { control: 'inline-radio', options: ['primary-container', 'secondary-container', 'tertiary-container'] },
  },
  parameters: {
    docs: {
      description: {
        component:
          'The FAB opens a short stack of related actions: the icon cross-rotates into ✕ and the FAB rounds and turns primary while actions spring out with a 30 ms stagger (closest first) and fold back in reverse. Esc / outside press close; focus returns to the FAB.',
      },
    },
  },
} satisfies Meta<typeof WFabMenu>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WFabMenu },
    setup: () => ({ args, last: ref('—') }),
    template: `<div style="display:flex;flex-direction:column;align-items:flex-end;justify-content:flex-end;min-block-size:360px;padding:16px">
      <p style="align-self:flex-start">Last: <strong>{{ last }}</strong></p>
      <WFabMenu v-bind="args" @select="(v) => (last = v)" />
    </div>`,
  }),
}

export const Colours: Story = {
  render: (args) => ({
    components: { WFabMenu },
    setup: () => ({ args, colors: ['primary-container', 'secondary-container', 'tertiary-container'] as const }),
    template: `<div style="display:flex;gap:16px;align-items:flex-end;justify-content:center;min-block-size:120px;padding-block:16px;padding-inline:56px 16px">
      <WFabMenu v-for="c in colors" :key="c" v-bind="args" :color="c" :label="'Create (' + c + ')'" />
    </div>`,
  }),
}

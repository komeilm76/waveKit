import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import { iconSvg, icons } from '../../stories/icons.ts'
import WButton from '../WButton/WButton.vue'
import WFab from '../WFab/WFab.vue'
import WNavigationScaffold from './WNavigationScaffold.vue'
import { demoNavItems } from './nav-story-data.ts'

const meta = {
  title: 'Navigation/Adaptive scaffold',
  component: WNavigationScaffold,
  args: { items: demoNavItems, title: 'WaveKit Mail', layout: 'auto', hideBarOnScroll: true },
  argTypes: { layout: { control: 'inline-radio', options: ['auto', 'bar', 'rail', 'rail-expanded'] } },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          '**Resize the window (or use the Storybook viewport toolbar)**: phones get a bottom navigation bar, tablets a rail, desktops an expandable rail and wide screens an expanded rail — one `items` array, one `v-model`, the selection survives every switch. Includes a skip link and a `main` landmark.',
      },
    },
  },
} satisfies Meta<typeof WNavigationScaffold>
export default meta
type Story = StoryObj<typeof meta>

export const Adaptive: Story = {
  render: (args) => ({
    components: { WNavigationScaffold, WFab, WButton },
    setup: () => ({ args, v: ref<string | number | null>('inbox'), edit: iconSvg(icons.edit), search: iconSvg(icons.search) }),
    template: `<WNavigationScaffold v-bind="args" v-model="v">
      <template #rail-header><WFab :icon="edit" label="Compose" :extended="false" lowered /></template>
      <template #actions><WButton variant="text" color="neutral" icon aria-label="Search"><span v-html="search" /></WButton></template>
      <div style="padding:16px">
        <h2 style="margin-block-start:0;text-transform:capitalize">{{ v }}</h2>
        <p v-for="n in 30" :key="n">Item {{ n }} in {{ v }}.</p>
      </div>
    </WNavigationScaffold>`,
  }),
}

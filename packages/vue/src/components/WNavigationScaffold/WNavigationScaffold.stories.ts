import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import { iconSvg, icons } from '../../stories/icons.ts'
import WButton from '../WButton/WButton.vue'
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
    components: { WNavigationScaffold, WButton },
    setup: () => ({ args, v: ref<string | number | null>('inbox'), edit: iconSvg(icons.edit), search: iconSvg(icons.search) }),
    template: `<WNavigationScaffold v-bind="args" v-model="v">
      <template #rail-header><WButton variant="tonal" aria-label="Compose"><span v-html="edit" style="display:inline-flex" /></WButton></template>
      <template #actions><button class="wk-scaffold__menu" aria-label="Search"><span v-html="search" style="display:inline-flex;font-size:24px" /></button></template>
      <div style="padding:16px">
        <h2 style="margin-block-start:0;text-transform:capitalize">{{ v }}</h2>
        <p v-for="n in 30" :key="n">Item {{ n }} in {{ v }}.</p>
      </div>
    </WNavigationScaffold>`,
  }),
}

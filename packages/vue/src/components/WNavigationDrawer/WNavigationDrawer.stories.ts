import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WButton from '../WButton/WButton.vue'
import { demoNavItems } from '../WNavigationScaffold/nav-story-data.ts'
import WNavigationDrawer from './WNavigationDrawer.vue'

const meta = {
  title: 'Navigation/Navigation drawer',
  component: WNavigationDrawer,
  args: { items: demoNavItems, title: 'Mail', modal: true, closeOnSelect: true },
  parameters: {
    docs: {
      description: {
        component:
          'Modal drawer: slides in from the inline-start edge (right in RTL), traps focus on the current destination, locks page scroll and closes on Esc, the scrim, a selection or a **swipe toward the edge** (1:1 tracking, distance or flick, rubber band when pulled inward; vertical drags scroll the list). With `modal=false` it is a plain in-flow `nav`.',
      },
    },
  },
} satisfies Meta<typeof WNavigationDrawer>
export default meta
type Story = StoryObj<typeof meta>

export const Modal: Story = {
  render: (args) => ({
    components: { WNavigationDrawer, WButton },
    setup: () => ({ args, open: ref(false), v: ref<string | number | null>('inbox') }),
    template: `<div>
      <WButton variant="tonal" @click="open = true">Open drawer</WButton>
      <p>Selected: <strong>{{ v }}</strong></p>
      <WNavigationDrawer v-bind="args" v-model:open="open" v-model="v" />
    </div>`,
  }),
}

export const RightToLeft: Story = {
  render: (args) => ({
    components: { WNavigationDrawer, WButton },
    setup: () => ({ args, open: ref(false), v: ref<string | number | null>('home') }),
    template: `<div dir="rtl">
      <WButton variant="tonal" @click="open = true">فتح القائمة</WButton>
      <WNavigationDrawer v-bind="args" v-model:open="open" v-model="v" />
    </div>`,
  }),
}

export const Standard: Story = {
  args: { modal: false },
  render: (args) => ({
    components: { WNavigationDrawer },
    setup: () => ({ args, v: ref<string | number | null>('home') }),
    template: `<div style="display:flex;block-size:420px;border:1px solid var(--wk-color-outline-variant)">
      <WNavigationDrawer v-bind="args" v-model="v" />
      <div style="flex:1 0 7em;padding:16px">Selected: <strong>{{ v }}</strong></div>
    </div>`,
  }),
}

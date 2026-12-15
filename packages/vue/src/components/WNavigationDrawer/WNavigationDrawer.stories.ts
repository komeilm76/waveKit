import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import { demoNavItems } from '../WNavigationScaffold/nav-story-data.ts'
import WButton from '../WButton/WButton.vue'
import WNavigationDrawer from './WNavigationDrawer.vue'

const meta = {
  title: 'Navigation/Navigation drawer',
  component: WNavigationDrawer,
  args: { items: demoNavItems, label: 'Main', modal: true, closeOnSelect: true, tint: 'light' },
  argTypes: {
    tint: { control: 'inline-radio', options: ['light', 'dark', 'none'] },
    curvature: { control: 'select', options: ['convex', 'concave', 'lip', 'saddle', 'saddle-inverse'] },
    bubble: { control: 'inline-radio', options: ['inset', 'onset', 'outset'] },
  },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Navigation in a side sheet, **liquid glass**: a wide panel of regular glass (the glass tabs\' system). `modal` (default) teleports it over a scrim with dialog semantics and swipe-to-dismiss; `modal=false` renders it in flow as a sidebar. At rest a soft pill marks the selection; selecting lifts the lens into clear glass, springs it across and drops it; the destination under the lens magnifies and tints inside the glass. The lens is draggable. Content: `items`, then labelled `sections`, then the default slot.',
      },
    },
  },
} satisfies Meta<typeof WNavigationDrawer>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WNavigationDrawer, WButton },
    setup: () => ({ args, v: ref<string | number | null>('home'), open: ref(false) }),
    template: `<div :class="['sb-backdrop', 'sb-backdrop--themed']" :style="{ blockSize: '520px', margin: '16px', borderRadius: '24px', overflow: 'clip', position: 'relative' }">
      <WButton variant="tonal" @click="open = true">Open glass drawer</WButton>
      <WNavigationDrawer v-bind="args" v-model:open="open" v-model="v" />
    </div>`,
  }),
}

/** The standard (in-flow) drawer, as a sidebar in a large window. */
export const GlassStandard: Story = {
  args: { modal: false },
  render: (args) => ({
    components: { WNavigationDrawer },
    setup: () => ({ args, v: ref<string | number | null>('home') }),
    template: `<section
      aria-label="Glass navigation drawer"
      :class="['sb-backdrop', args.tint === 'dark' ? '' : 'sb-backdrop--themed']"
      :style="{ display: 'flex', placeItems: 'stretch', boxSizing: 'border-box', inlineSize: 'min(720px, var(--sb-avail, 100vw))', blockSize: '520px', margin: '16px', padding: '0', color: args.tint === 'dark' ? '#fff' : undefined }"
    >
      <WNavigationDrawer v-bind="args" v-model="v" title="Mail" />
      <p style="flex: 1; margin: 0; padding: 24px">Selected: <strong>{{ v }}</strong></p>
    </section>`,
  }),
}

/** Sections: labelled groups after a divider, one selection across all of them. */
export const Sections: Story = {
  args: {
    modal: false,
    title: 'Mail',
    items: [demoNavItems[0]!, demoNavItems[1]!],
    sections: [
      { label: 'Labels', items: [{ value: 'work', label: 'Work', icon: demoNavItems[2]!.icon }, { value: 'personal', label: 'Personal', icon: demoNavItems[3]!.icon }] },
      { items: [{ value: 'spam', label: 'Spam', icon: demoNavItems[1]!.icon, disabled: true }] },
    ],
  },
  render: (args) => ({
    components: { WNavigationDrawer },
    setup: () => ({ args, v: ref<string | number | null>('home') }),
    template: `<section
      aria-label="Glass navigation drawer with sections"
      :class="['sb-backdrop', 'sb-backdrop--themed']"
      :style="{ display: 'flex', placeItems: 'stretch', boxSizing: 'border-box', inlineSize: 'min(720px, var(--sb-avail, 100vw))', blockSize: '560px', margin: '16px', padding: '0' }"
    >
      <WNavigationDrawer v-bind="args" v-model="v" />
      <p style="flex: 1; margin: 0; padding: 24px">Selected: <strong>{{ v }}</strong></p>
    </section>`,
  }),
}

/** Dark glass: white destinations on the frosted selection, for photos and video. */
export const GlassDark: Story = { ...GlassStandard, name: 'Glass (dark)', args: { tint: 'dark' } }

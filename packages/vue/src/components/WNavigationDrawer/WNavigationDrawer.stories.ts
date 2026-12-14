import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WButton from '../WButton/WButton.vue'
import { iconSvg, icons } from '../../stories/icons.ts'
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
          'Modal drawer: slides in from the inline-start edge (right in RTL), traps focus on the current destination, locks page scroll and closes on Esc, the scrim, a selection or a **swipe toward the edge** (1:1 tracking, distance or flick, rubber band when pulled inward; vertical drags scroll the list). With `modal=false` it is a plain in-flow `nav`. `sections` add labelled groups (a divider and a headline each) under one `v-model`; an item with `to` renders a `RouterLink` / `NuxtLink` when the app has one (a Ctrl/⌘-click opens a tab without changing the selection).',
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

/** `sections`: further groups after a divider and a headline — one `v-model` across all of them. */
/** Liquid Glass: the drawer is a clear panel (as the rail); the capsule springs between rows. */
export const Glass: Story = {
  args: { glass: true },
  argTypes: { glass: { control: 'inline-radio', options: [true, 'dark'] } },
  render: (args) => ({
    components: { WNavigationDrawer, WButton },
    setup: () => ({ args, open: ref(false), v: ref<string | number | null>('inbox') }),
    template: `<div :class="['sb-backdrop', args.glass === 'dark' ? '' : 'sb-backdrop--themed']" :style="{ blockSize: '520px', margin: '16px', borderRadius: '24px', overflow: 'clip', position: 'relative', color: args.glass === 'dark' ? '#fff' : undefined }">
      <WButton variant="tonal" @click="open = true">Open glass drawer</WButton>
      <WNavigationDrawer v-bind="args" v-model:open="open" v-model="v" :glass="args.glass === 'dark' ? 'dark' : true" />
    </div>`,
  }),
}

/** Liquid Glass, dark: white content on the dark glass panel (as a dark glass rail). */
export const GlassDark: Story = {
  args: { glass: 'dark' },
  argTypes: { glass: { control: 'inline-radio', options: [true, 'dark'] } },
  render: (args) => ({
    components: { WNavigationDrawer, WButton },
    setup: () => ({ args, open: ref(false), v: ref<string | number | null>('inbox') }),
    template: `<div class="sb-backdrop" :style="{ blockSize: '520px', margin: '16px', borderRadius: '24px', overflow: 'clip', position: 'relative', color: '#fff' }">
      <WButton variant="tonal" @click="open = true">Open glass drawer</WButton>
      <WNavigationDrawer v-bind="args" v-model:open="open" v-model="v" glass="dark" />
    </div>`,
  }),
}

/** The standard (in-flow) drawer on glass, as a sidebar in a large window. */
export const GlassStandard: Story = {
  args: { glass: true, modal: false },
  render: (args) => ({
    components: { WNavigationDrawer },
    setup: () => ({ args, v: ref<string | number | null>('home') }),
    template: `<div :class="['sb-backdrop', 'sb-backdrop--themed']" :style="{ display: 'flex', blockSize: '420px', borderRadius: '24px', overflow: 'clip', margin: '16px' }">
      <WNavigationDrawer v-bind="args" v-model="v" />
      <div style="flex:1 0 7em;padding:16px">Selected: <strong>{{ v }}</strong></div>
    </div>`,
  }),
}

export const Sections: Story = {
  args: { modal: false },
  render: (args) => ({
    components: { WNavigationDrawer },
    setup: () => ({
      args,
      v: ref<string | number | null>('inbox'),
      sections: [
        {
          label: 'Folders',
          items: [
            { value: 'sent', label: 'Sent', icon: iconSvg(icons.send) },
            { value: 'archive', label: 'Archive', icon: iconSvg(icons.archive), badge: 12, badgeLabel: '12 archived' },
            { value: 'trash', label: 'Trash', icon: iconSvg(icons.delete) },
          ],
        },
        {
          label: 'Labels',
          items: [
            { value: 'favourites', label: 'Favourites', icon: iconSvg(icons.heart) },
            { value: 'shared', label: 'Shared with me', icon: iconSvg(icons.share), disabled: true },
          ],
        },
        { items: [{ value: 'settings', label: 'Settings', icon: iconSvg(icons.settings) }] },
      ],
    }),
    template: `<div style="display:flex;block-size:640px;border:1px solid var(--wk-color-outline-variant)">
      <WNavigationDrawer v-bind="args" :sections="sections" v-model="v" />
      <div style="flex:1 0 7em;padding:16px">Selected: <strong>{{ v }}</strong></div>
    </div>`,
  }),
}

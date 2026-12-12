import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { computed, ref } from 'vue'
import { iconSvg, icons } from '../../stories/icons.ts'
import WButton from '../WButton/WButton.vue'
import WMenu from './WMenu.vue'

const items = [
  { value: 'cut', label: 'Cut', shortcut: '⌘X' },
  { value: 'copy', label: 'Copy', shortcut: '⌘C' },
  { value: 'paste', label: 'Paste', shortcut: '⌘V', disabled: true },
  { value: 'share', label: 'Share…', divider: true },
  { value: 'delete', label: 'Delete', danger: true },
]

const meta = {
  title: 'Components/Menu',
  component: WMenu,
  args: { items, placement: 'bottom-start', keepOpen: false, disabled: false },
  argTypes: {
    glassMotion: { control: 'inline-radio', options: ['grow', 'drop'] },
    placement: { control: 'select', options: ['bottom-start', 'bottom', 'bottom-end', 'top-start', 'top', 'top-end', 'left-start', 'left', 'left-end', 'right-start', 'right', 'right-end'] },
  },
  parameters: {
    docs: {
      description: {
        component:
          'WAI-ARIA **menu button**. Opens from its trigger with a fast spatial spring and *grows out of the side it is attached to* (transform-origin follows the resolved placement). Flips when there is no room, shifts to stay on screen, caps its height and scrolls on short viewports, and follows the visual viewport when the mobile keyboard opens.\n\nKeyboard: ↓/Enter/Space open on the first item, ↑ on the last; ↑ ↓ Home End move (skipping disabled), letters jump (type-ahead), Esc closes and returns focus. Mouse hover moves focus so there is never a "keyboard item" and a "mouse item" at the same time. Rows are 48 px on touch screens and 40 px with a mouse.',
      },
    },
  },
} satisfies Meta<typeof WMenu>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WMenu, WButton },
    setup: () => ({ args, last: ref('—') }),
    template: `<div class="sb-col" style="align-items: flex-start">
      <WMenu v-bind="args" @select="(v) => (last = v)">
        <template #activator="{ props }"><WButton v-bind="props" variant="tonal">Edit</WButton></template>
      </WMenu>
      <p>Last action: <strong>{{ last }}</strong></p>
    </div>`,
  }),
}

export const CheckableItems: Story = {
  args: { keepOpen: true },
  render: (args) => ({
    components: { WMenu, WButton },
    setup() {
      const view = ref({ grid: true, ruler: false, wrap: true })
      const menuItems = computed(() => [
        { value: 'grid', label: 'Show grid', checked: view.value.grid },
        { value: 'ruler', label: 'Show ruler', checked: view.value.ruler },
        { value: 'wrap', label: 'Word wrap', checked: view.value.wrap },
      ])
      const toggle = (v: 'grid' | 'ruler' | 'wrap') => (view.value[v] = !view.value[v])
      return { args, menuItems, toggle }
    },
    template: `<WMenu v-bind="args" :items="menuItems" @select="toggle">
      <template #activator="{ props }"><WButton v-bind="props" variant="outlined">View</WButton></template>
    </WMenu>`,
  }),
}

export const EdgeAware: Story = {
  render: (args) => ({
    components: { WMenu, WButton },
    setup: () => ({ args }),
    template: `<div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; block-size: 70vh; align-content: space-between">
      <WMenu v-bind="args"><template #activator="{ props }"><WButton v-bind="props">Top left</WButton></template></WMenu>
      <WMenu v-bind="args" placement="bottom-end" style="justify-self: end"><template #activator="{ props }"><WButton v-bind="props">Top right</WButton></template></WMenu>
      <WMenu v-bind="args"><template #activator="{ props }"><WButton v-bind="props">Bottom left (flips up)</WButton></template></WMenu>
      <WMenu v-bind="args" placement="bottom-end" style="justify-self: end"><template #activator="{ props }"><WButton v-bind="props">Bottom right</WButton></template></WMenu>
    </div>`,
  }),
}

export const Submenus: Story = {
  args: {
    items: [
      { value: 'new', label: 'New file', shortcut: '⌘N' },
      { value: 'open', label: 'Open recent', children: [
        { value: 'r1', label: 'roadmap.md' },
        { value: 'r2', label: 'motion-system.md' },
        { value: 'more', label: 'More…', children: [{ value: 'r3', label: 'liquid-glass.md' }, { value: 'r4', label: 'architecture.md' }] },
      ] },
      { value: 'share', label: 'Share', children: [
        { value: 'email', label: 'Email' },
        { value: 'link', label: 'Copy link', shortcut: '⌘L' },
        { value: 'qr', label: 'QR code', disabled: true },
      ] },
      { value: 'close', label: 'Close', divider: true },
    ],
  },
  parameters: {
    docs: {
      description: {
        story:
          'Cascading submenus: → (← in RTL) or Enter opens and focuses the first child, ← returns. With a mouse, submenus open after a 120 ms hover intent and survive a 300 ms diagonal trip toward them. On touch, tap toggles. Selecting anywhere closes the whole chain and refocuses the trigger. Near the screen edge a submenu flips to the other side.',
      },
    },
  },
  render: (args) => ({
    components: { WMenu, WButton },
    setup: () => ({ args, last: ref('—') }),
    template: `<div class="sb-col" style="align-items: flex-start">
      <WMenu v-bind="args" @select="(v) => (last = v)">
        <template #activator="{ props }"><WButton v-bind="props" variant="tonal">File</WButton></template>
      </WMenu>
      <p>Last action: <strong>{{ last }}</strong></p>
    </div>`,
  }),
}

const glassItems = [
  { value: 'edit', label: 'Edit', icon: iconSvg(icons.edit) },
  { value: 'share', label: 'Share', icon: iconSvg(icons.share) },
  { value: 'archive', label: 'Archive', icon: iconSvg(icons.archive) },
  { value: 'more', label: 'More', icon: iconSvg(icons.more), children: [
    { value: 'mail', label: 'Mail a copy', icon: iconSvg(icons.mail) },
    { value: 'search', label: 'Find in file', icon: iconSvg(icons.search) },
  ] },
  { value: 'delete', label: 'Delete', icon: iconSvg(icons.delete), danger: true, divider: true },
]

/**
 * Liquid Glass menu (`glass`), as on iOS 26: the button's glass becomes the menu. The panel opens **over** the button,
 * morphing out of its shape (the button hides meanwhile), and folds back into it when dismissed. `bottom-start` pins the
 * panel's top-start corner to the button's, `bottom-end` its top-end corner; near the bottom of the screen it grows
 * upwards instead. A highlight slides between the rows. **Press and slide:** press a button, slide onto an item without
 * lifting, and let go to choose it. A tap or a still press just opens the menu.
 */
export const Glass: Story = {
  args: { items: glassItems, glass: true },
  parameters: { layout: 'fullscreen' },
  render: (args) => ({
    components: { WMenu, WButton },
    setup: () => ({ args, last: ref('—'), ic: iconSvg(icons.more) }),
    template: `<div class="sb-backdrop" style="border-radius: 0; box-sizing: border-box; min-block-size: 100vh; display: flex; flex-direction: column; align-items: stretch; gap: 24px; padding: 24px">
      <div style="display: flex; gap: 16px; justify-content: space-between">
        <WMenu v-bind="args" label="Actions" @select="(v) => (last = v)">
          <template #activator="{ props }"><WButton v-bind="props" variant="glass">Actions</WButton></template>
        </WMenu>
        <WMenu v-bind="args" glass="dark" placement="bottom-end" label="More" @select="(v) => (last = v)">
          <template #activator="{ props }"><WButton v-bind="props" variant="glass" icon aria-label="More"><span v-html="ic" /></WButton></template>
        </WMenu>
      </div>
      <p style="color: white; margin: 0">Last action: <strong>{{ last }}</strong></p>
      <div style="margin-block-start: auto; align-self: start">
        <WMenu v-bind="args" label="Sort" @select="(v) => (last = v)">
          <template #activator="{ props }"><WButton v-bind="props" variant="glass">Sort</WButton></template>
        </WMenu>
      </div>
    </div>`,
  }),
}

/**
 * The **drop** motion (`glass-motion="drop"`), the iOS opening as Glisse measured it frame by frame. The button's glass
 * draws in, falls away as a drop leaning back towards the button (an egg, narrow towards it) and fills out into the
 * card, squaring its corners up last. The button's icon goes with it and is lost in the glass, and the rows come into
 * focus inside. Closing runs it back, slower, and is over as it reaches the button. The menu at the foot rises the same
 * way. Each pair compares the two motions, so you can open them side by side.
 */
export const GlassDrop: Story = {
  args: { items: glassItems, glass: true, glassMotion: 'drop' },
  parameters: { layout: 'fullscreen' },
  render: (args) => ({
    components: { WMenu, WButton },
    setup: () => ({ args, last: ref('—'), ic: iconSvg(icons.more) }),
    template: `<div class="sb-backdrop" style="border-radius: 0; box-sizing: border-box; min-block-size: 100vh; display: flex; flex-direction: column; align-items: stretch; gap: 24px; padding: 24px">
      <div style="display: flex; gap: 16px; justify-content: space-between">
        <WMenu v-bind="args" label="Actions" @select="(v) => (last = v)">
          <template #activator="{ props }"><WButton v-bind="props" variant="glass">Actions</WButton></template>
        </WMenu>
        <div style="display: flex; gap: 16px">
          <WMenu v-bind="args" glass-motion="grow" glass="dark" placement="bottom-end" label="More (grow)" @select="(v) => (last = v)">
            <template #activator="{ props }"><WButton v-bind="props" variant="glass" glass="dark" icon aria-label="More (grow)"><span v-html="ic" /></WButton></template>
          </WMenu>
          <WMenu v-bind="args" glass="dark" placement="bottom-end" label="More" @select="(v) => (last = v)">
            <template #activator="{ props }"><WButton v-bind="props" variant="glass" glass="dark" icon aria-label="More"><span v-html="ic" /></WButton></template>
          </WMenu>
        </div>
      </div>
      <p style="color: white; margin: 0">Last action: <strong>{{ last }}</strong> · right: grow, then drop</p>
      <div style="margin-block-start: auto; display: flex; gap: 16px; align-self: start">
        <WMenu v-bind="args" label="Sort" @select="(v) => (last = v)">
          <template #activator="{ props }"><WButton v-bind="props" variant="glass" icon aria-label="Sort"><span v-html="ic" /></WButton></template>
        </WMenu>
      </div>
    </div>`,
  }),
}

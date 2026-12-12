import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import { iconSvg, icons } from '../../stories/icons.ts'
import WButton from '../WButton/WButton.vue'
import WFab from '../WFab/WFab.vue'
import WToolbar from './WToolbar.vue'

const ic = {
  edit: iconSvg(icons.edit),
  share: iconSvg(icons.share),
  archive: iconSvg(icons.archive),
  del: iconSvg(icons.delete),
  more: iconSvg(icons.more),
  mail: iconSvg(icons.mail),
  heart: iconSvg(icons.heart),
  search: iconSvg(icons.search),
  add: iconSvg(icons.add),
}

const meta = {
  title: 'Actions/Toolbar',
  component: WToolbar,
  args: { type: 'floating', color: 'standard', orientation: 'horizontal', position: 'static', label: 'Message actions' },
  argTypes: {
    type: { control: 'inline-radio', options: ['docked', 'floating'] },
    color: { control: 'inline-radio', options: ['standard', 'vibrant'] },
    orientation: { control: 'inline-radio', options: ['horizontal', 'vertical'] },
    position: { control: 'inline-radio', options: ['static', 'fixed'] },
  },
  parameters: {
    docs: {
      description: {
        component: [
          'M3 Expressive toolbars hold the actions of the current page. **Docked** spans the bottom of the window (it replaces',
          'the bottom app bar) for global actions; **floating** hovers above the content for contextual ones, can stand vertically on',
          'larger windows and pairs with a FAB. `standard` colours keep attention on the content; `vibrant` draws it to the controls',
          '(e.g. an edit mode). One tab stop, arrow keys between items (RTL-aware).',
        ].join(' '),
      },
    },
  },
} satisfies Meta<typeof WToolbar>

export default meta
type Story = StoryObj<typeof meta>

const actions = `
  <WButton variant="text" color="neutral" icon aria-label="Edit"><span v-html="ic.edit" /></WButton>
  <WButton variant="text" color="neutral" icon aria-label="Share"><span v-html="ic.share" /></WButton>
  <WButton variant="text" color="neutral" icon aria-label="Archive"><span v-html="ic.archive" /></WButton>
  <WButton variant="text" color="neutral" icon aria-label="Delete"><span v-html="ic.del" /></WButton>
  <WButton variant="text" color="neutral" icon aria-label="More"><span v-html="ic.more" /></WButton>`

export const Playground: Story = {
  render: (args) => ({
    components: { WToolbar, WButton },
    setup: () => ({ args, ic }),
    template: `<WToolbar v-bind="args">${actions}</WToolbar>`,
  }),
}

export const Variants: Story = {
  render: () => ({
    components: { WToolbar, WButton },
    setup: () => ({ ic }),
    template: `<div style="display:grid;gap:24px;inline-size:min(560px, var(--sb-avail, 100%))">
      <WToolbar type="floating" color="standard" label="Floating, standard">${actions}</WToolbar>
      <WToolbar type="floating" color="vibrant" label="Floating, vibrant">${actions}</WToolbar>
      <WToolbar type="docked" color="standard" label="Docked, standard">${actions}</WToolbar>
      <WToolbar type="docked" color="vibrant" label="Docked, vibrant">${actions}</WToolbar>
    </div>`,
  }),
  parameters: { docs: { description: { story: 'Floating and docked, each in the standard and vibrant colour schemes.' } } },
}

export const WithFab: Story = {
  render: () => ({
    components: { WToolbar, WButton, WFab },
    setup: () => ({ ic }),
    template: `<div style="display:grid;gap:24px">
      <WToolbar label="Message actions">
        ${actions}
        <template #fab><WFab :icon="ic.add" aria-label="Compose" color="secondary-container" /></template>
      </WToolbar>
      <WToolbar color="vibrant" label="Message actions (vibrant)">
        ${actions}
        <template #fab><WFab :icon="ic.add" aria-label="Compose" color="tertiary-container" /></template>
      </WToolbar>
    </div>`,
  }),
  parameters: { docs: { description: { story: 'A floating toolbar paired with a FAB (the FAB is its own tab stop). With vibrant toolbars, pick a contrasting FAB colour.' } } },
}

export const Vertical: Story = {
  args: { orientation: 'vertical', label: 'Canvas tools' },
  render: (args) => ({
    components: { WToolbar, WButton, WFab },
    setup: () => ({ args, ic }),
    template: `<div class="sb-row" style="align-items:flex-start;gap:32px">
      <WToolbar v-bind="args">${actions}</WToolbar>
      <WToolbar v-bind="args" color="vibrant" label="Canvas tools (vibrant)">
        ${actions}
        <template #fab><WFab :icon="ic.add" aria-label="Add layer" color="tertiary-container" /></template>
      </WToolbar>
    </div>`,
  }),
  parameters: { docs: { description: { story: 'On larger windows a floating toolbar can stand vertically at the side of a pane; ↑/↓ move between its items.' } } },
}

export const WithToggles: Story = {
  render: () => ({
    components: { WToolbar, WButton },
    setup() {
      const view = ref<'inbox' | 'starred' | 'search'>('inbox')
      return { ic, view }
    },
    template: `<WToolbar label="Views">
      <WButton variant="text" color="neutral" icon aria-label="Inbox" :selected="view === 'inbox'" @click="view = 'inbox'"><span v-html="ic.mail" /></WButton>
      <WButton variant="text" color="neutral" icon aria-label="Starred" :selected="view === 'starred'" @click="view = 'starred'"><span v-html="ic.heart" /></WButton>
      <WButton variant="text" color="neutral" icon aria-label="Search" :selected="view === 'search'" @click="view = 'search'"><span v-html="ic.search" /></WButton>
    </WToolbar>`,
  }),
  parameters: { docs: { description: { story: 'Toggle buttons in a floating toolbar can switch between related views (M3 uses this for day / week / month switchers).' } } },
}

export const FixedWithHideOnScroll: Story = {
  render: () => ({
    components: { WToolbar, WButton, WFab },
    setup: () => ({ ic }),
    template: `<div id="toolbar-scroll" style="block-size:420px;overflow:auto;border-radius:16px;background:var(--wk-color-surface-container-lowest);position:relative;transform:translateZ(0)">
      <p v-for="n in 30" :key="n" style="margin:0;padding:12px 16px">Message {{ n }}: scroll down to hide the toolbar, up to bring it back.</p>
      <WToolbar position="fixed" hide-on-scroll scroll-target="#toolbar-scroll" label="Message actions">
        ${actions}
        <template #fab><WFab :icon="ic.add" aria-label="Compose" color="secondary-container" /></template>
      </WToolbar>
    </div>`,
  }),
  parameters: { docs: { description: { story: '`position="fixed"` pins a floating toolbar to the bottom centre above the safe area; `hide-on-scroll` slides it away while reading. (The frame uses `transform` so the fixed toolbar stays inside it.)' } } },
}

/**
 * **Liquid Glass** (`glass`, or the site-wide setting): the bar is glass, the regular material of
 * bars; `vibrant` tints it with the primary container. Its actions sit on the glass and stay plain.
 * WGlassToolbar is a deprecated alias of this.
 */
export const Glass: Story = {
  args: { glass: true },
  argTypes: { glass: { control: 'inline-radio', options: [false, true, 'dark'] } },
  render: (args) => ({
    components: { WToolbar, WButton },
    setup: () => ({ args, icons: { edit: iconSvg(icons.edit), del: iconSvg(icons.delete), share: iconSvg(icons.share) } }),
    template: `<div class="sb-backdrop sb-backdrop--themed"><div class="sb-col" style="align-items: center">
      <WToolbar :glass="args.glass" label="Photo">
        <WButton variant="text" icon aria-label="Edit"><template #leading><span v-html="icons.edit" /></template></WButton>
        <WButton variant="text" icon aria-label="Delete"><template #leading><span v-html="icons.del" /></template></WButton>
        <WButton variant="text">Done</WButton>
      </WToolbar>
      <WToolbar :glass="args.glass" color="vibrant" label="Selection">
        <WButton variant="text" icon aria-label="Share"><template #leading><span v-html="icons.share" /></template></WButton>
        <WButton variant="text">Select all</WButton>
      </WToolbar>
    </div></div>`,
  }),
}

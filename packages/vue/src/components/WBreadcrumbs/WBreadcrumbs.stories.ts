import type { Meta, StoryObj } from '@storybook/vue3-vite'
import WBreadcrumbs from './WBreadcrumbs.vue'

const items = [
  { title: 'Home', href: '#home' },
  { title: 'Documentation', href: '#docs' },
  { title: 'Components', href: '#components' },
  { title: 'Inputs and selection controls', href: '#inputs' },
  { title: 'Rating' },
]
const home = '<svg viewBox="0 0 24 24"><path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/></svg>'
const folder = '<svg viewBox="0 0 24 24"><path d="M10 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8z"/></svg>'
const deep = [
  { title: 'Home', href: '#home', icon: home, hideTitle: true },
  { title: 'Projects', href: '#projects', icon: folder },
  { title: 'WaveKit', href: '#wavekit', icon: folder },
  { title: 'packages', href: '#packages', icon: folder },
  { title: 'vue', href: '#vue', icon: folder },
  { title: 'src', href: '#src', icon: folder },
  { title: 'components', href: '#components', icon: folder },
  { title: 'WBreadcrumbs.vue' },
]
const meta = {
  title: 'Components/Breadcrumbs',
  component: WBreadcrumbs,
  args: { items, maxItems: undefined },
  parameters: { docs: { description: { component: 'Hierarchy trail in a `nav` landmark with an ordered list. Separators are drawn in CSS, so they are never read out, and they mirror in RTL. The current page is marked with `aria-current`.\n\n- **Links**: `href`, or `to` for client-side routing (rendered with `NuxtLink` / `RouterLink` when the app registers one).\n- **Icons**: `icon` (inline SVG) before the title; `hideTitle` makes an icon-only crumb whose title stays the accessible name. The `prepend` slot renders before the trail.\n- **Collapsing**: `maxItems` (a number) collapses the middle into "…"; `maxItems="auto"` collapses only as many crumbs as needed to fit one line, and re-fits on resize. `collapse="expand"` reveals the whole trail and moves focus; `collapse="menu"` opens a menu of the hidden crumbs as real links.\n- **Long titles** truncate at `maxItemWidth` (default `24ch`); a truncated link shows its full title while it has keyboard focus.' } } },
} satisfies Meta<typeof WBreadcrumbs>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {}
export const Collapsed: Story = { args: { maxItems: 3 } }
export const CustomSeparator: Story = { args: { separator: '/' } }
export const RightToLeft: Story = {
  render: (args) => ({ components: { WBreadcrumbs }, setup: () => ({ args }), template: `<div dir="rtl"><WBreadcrumbs v-bind="args" /></div>` }),
}

export const WithIcons: Story = {
  args: { items: deep.slice(0, 4) },
  render: (args) => ({
    components: { WBreadcrumbs },
    setup: () => ({ args }),
    template: `<WBreadcrumbs v-bind="args"><template #prepend><span style="font-weight: 500">You are here</span></template></WBreadcrumbs>`,
  }),
}
export const CollapseToMenu: Story = { args: { items: deep, maxItems: 4, itemsAfterCollapse: 2, collapse: 'menu' } }
export const AutoFit: Story = {
  args: { items: deep, maxItems: 'auto', collapse: 'menu' },
  parameters: { docs: { description: { story: 'Drag the corner of the box: crumbs collapse into the menu only when they no longer fit on one line.' } } },
  render: (args) => ({
    components: { WBreadcrumbs },
    setup: () => ({ args }),
    template: `<div style="resize: horizontal; overflow: hidden; inline-size: 520px; max-inline-size: 100%; min-inline-size: 160px; padding: 12px; border: 1px dashed var(--wk-color-outline-variant)"><WBreadcrumbs v-bind="args" /></div>`,
  }),
}
export const LongTitles: Story = {
  args: {
    items: [
      { title: 'Home', href: '#home' },
      { title: 'Quarterly reports and financial statements for the fiscal year', href: '#reports' },
      { title: 'Q3 summary' },
    ],
    maxItemWidth: '16ch',
  },
  parameters: { docs: { description: { story: 'Tab to the long crumb: it shows its full title while focused.' } } },
}

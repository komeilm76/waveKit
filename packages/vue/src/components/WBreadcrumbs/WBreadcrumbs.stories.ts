import type { Meta, StoryObj } from '@storybook/vue3-vite'
import WBreadcrumbs from './WBreadcrumbs.vue'

const items = [
  { title: 'Home', href: '#home' },
  { title: 'Documentation', href: '#docs' },
  { title: 'Components', href: '#components' },
  { title: 'Inputs and selection controls', href: '#inputs' },
  { title: 'Rating' },
]
const meta = {
  title: 'Components/Breadcrumbs',
  component: WBreadcrumbs,
  args: { items, maxItems: undefined },
  parameters: { docs: { description: { component: 'Hierarchy trail in a `nav` landmark with an ordered list. Separators are drawn in CSS, so they are never read out, and they mirror in RTL. The current page is marked with `aria-current`. `maxItems` collapses the middle into a "…" button that expands and moves focus.' } } },
} satisfies Meta<typeof WBreadcrumbs>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {}
export const Collapsed: Story = { args: { maxItems: 3 } }
export const CustomSeparator: Story = { args: { separator: '/' } }
export const RightToLeft: Story = {
  render: (args) => ({ components: { WBreadcrumbs }, setup: () => ({ args }), template: `<div dir="rtl"><WBreadcrumbs v-bind="args" /></div>` }),
}

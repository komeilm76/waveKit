import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { iconSvg, icons } from '../../stories/icons.ts'
import WButton from '../WButton/WButton.vue'
import WAppBar from './WAppBar.vue'

const meta = {
  title: 'Navigation/App bar',
  component: WAppBar,
  args: { title: 'Inbox', variant: 'small', scroll: 'elevate', position: 'sticky' },
  argTypes: {
    variant: { control: 'inline-radio', options: ['small', 'center', 'medium', 'large'] },
    scroll: { control: 'inline-radio', options: ['none', 'elevate', 'hide', 'collapse'] },
    position: { control: 'inline-radio', options: ['sticky', 'fixed', 'static'] },
  },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Top app bar. **elevate**: flat until content scrolls under it. **hide**: slides away while scrolling down and returns on the first deliberate scroll up (direction-aware, never flickers). **collapse** (medium/large): the large headline shrinks into the small bar as you scroll — pure CSS reading a 0→1 progress variable. Respects the notch safe area.',
      },
    },
  },
} satisfies Meta<typeof WAppBar>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WAppBar, WButton },
    setup: () => ({ args, back: iconSvg(icons.arrowBack), search: iconSvg(icons.search), more: iconSvg(icons.more) }),
    template: `<div id="appbar-scroller" style="block-size:460px;overflow:auto;border:1px solid var(--wk-color-outline-variant)">
      <WAppBar v-bind="args" scroll-target="#appbar-scroller">
        <template #leading><WButton variant="text" color="neutral" icon aria-label="Back"><span v-html="back" /></WButton></template>
        <template #actions>
          <WButton variant="text" color="neutral" icon aria-label="Search"><span v-html="search" /></WButton>
          <WButton variant="text" color="neutral" icon aria-label="More"><span v-html="more" /></WButton>
        </template>
      </WAppBar>
      <p v-for="n in 40" :key="n" style="margin:0;padding:12px 16px">Message {{ n }}</p>
    </div>`,
  }),
}
export const CenterAligned: Story = { ...Playground, args: { variant: 'center', title: 'Photos' } }
export const LargeCollapsing: Story = { ...Playground, args: { variant: 'large', scroll: 'collapse', title: 'Good morning' } }
export const MediumHideOnScroll: Story = { ...Playground, args: { variant: 'medium', scroll: 'hide', title: 'Library' } }
export const WithSubtitle: Story = { ...Playground, args: { variant: 'small', title: 'Inbox', subtitle: '12 unread' } }
export const FlexibleMedium: Story = { ...Playground, args: { variant: 'medium', scroll: 'collapse', title: 'Weekend trip to Saxon Switzerland and the Elbe Sandstone Mountains', subtitle: '3 travellers · 14–16 March', titleLines: 2 } }
export const FlexibleLarge: Story = { ...Playground, args: { variant: 'large', scroll: 'collapse', title: 'Good morning', subtitle: 'Saturday, 6 December' } }

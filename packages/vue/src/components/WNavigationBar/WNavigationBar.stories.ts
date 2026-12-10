import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import { demoNavItems } from '../WNavigationScaffold/nav-story-data.ts'
import WNavigationBar from './WNavigationBar.vue'

const meta = {
  title: 'Navigation/Navigation bar',
  component: WNavigationBar,
  args: { items: demoNavItems, labels: 'always', hideOnScroll: false, position: 'static', label: 'Main' },
  argTypes: { labels: { control: 'inline-radio', options: ['always', 'selected'] }, position: { control: 'inline-radio', options: ['static', 'fixed'] } },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Bottom navigation for phones (3–5 destinations). The active pill **grows from the centre** on a fast spatial spring and the icon switches outlined → filled. Respects the home-indicator safe area. Tapping the active destination again emits `reselect` (convention: scroll to top). With `hideOnScroll` it slides away while reading and returns on the first deliberate scroll up.',
      },
    },
  },
} satisfies Meta<typeof WNavigationBar>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WNavigationBar },
    setup: () => ({ args, v: ref<string | number | null>('home'), log: ref('') }),
    template: `<div style="display:flex;flex-direction:column;min-block-size:320px;justify-content:flex-end">
      <p style="padding:16px">Selected: <strong>{{ v }}</strong> <span>{{ log }}</span></p>
      <WNavigationBar v-bind="args" v-model="v" @reselect="(i) => (log = 'reselected ' + i.label + ' → scroll to top')" />
    </div>`,
  }),
}

export const SelectedLabelsOnly: Story = { ...Playground, args: { labels: 'selected' } }

export const HideOnScroll: Story = {
  args: { hideOnScroll: true },
  render: (args) => ({
    components: { WNavigationBar },
    setup: () => ({ args, v: ref<string | number | null>('inbox') }),
    template: `<div style="position:relative;block-size:420px;overflow:hidden;border:1px solid var(--wk-color-outline-variant)">
      <div id="nav-bar-scroller" tabindex="0" role="region" aria-label="Scrollable content" style="block-size:100%;overflow:auto">
        <p v-for="n in 40" :key="n" style="margin:0;padding:12px 16px">Message {{ n }} — scroll down to hide the bar, up to bring it back.</p>
      </div>
      <WNavigationBar v-bind="args" v-model="v" position="static" scroll-target="#nav-bar-scroller" style="position:absolute;inset-inline:0;inset-block-end:0" />
    </div>`,
  }),
}

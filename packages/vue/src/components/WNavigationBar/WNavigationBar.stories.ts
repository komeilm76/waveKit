import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import { demoNavItems } from '../WNavigationScaffold/nav-story-data.ts'
import WNavigationBar from './WNavigationBar.vue'

const meta = {
  title: 'Navigation/Navigation bar',
  component: WNavigationBar,
  args: { items: demoNavItems, label: 'Main', glass: true, tint: 'light', position: 'static' },
  argTypes: {
    glass: { control: 'boolean' },
    tint: { control: 'inline-radio', options: ['light', 'dark', 'none'] },
    curvature: { control: 'select', options: ['convex', 'concave', 'lip', 'saddle', 'saddle-inverse'] },
    bubble: { control: 'inline-radio', options: ['inset', 'onset', 'outset'] },
    iconLayout: { control: 'inline-radio', options: ['stacked', 'inline'] },
    align: { control: 'inline-radio', options: ['center', 'start', 'stretch'] },
    position: { control: 'inline-radio', options: ['static', 'fixed'] },
  },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Bottom navigation for phones (3–5 destinations), DUAL-MODE on the shared `glass` contract. Material (the default): the M3 bottom bar — a surface-container strip of equal destinations, the pill, the state layer and the kit\'s ripple. Liquid Glass (`glass`): a floating capsule of regular glass above the bottom edge, built on the glass tabs\' system — at rest a soft pill marks the selection; selecting lifts the lens into clear glass, springs it across (stretching with its speed) and drops it; the destination under the lens magnifies and tints inside the glass; the lens is draggable. Both modes: one roving tab stop, ←/→, Home/End; tapping the active destination again emits `reselect` (convention: scroll to top); with `hideOnScroll` the bar slides away while reading and returns on the first deliberate scroll up; safe-area aware.',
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
    template: `<section
      aria-label="Glass navigation bar"
      :class="['sb-backdrop', args.tint === 'dark' ? '' : 'sb-backdrop--themed']"
      :style="{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', boxSizing: 'border-box', inlineSize: 'min(640px, var(--sb-avail, 100vw))', minBlockSize: '420px', margin: '16px', padding: '0', color: args.tint === 'dark' ? '#fff' : undefined }"
    >
      <p style="margin: 0; padding: 24px">Selected: <strong>{{ v }}</strong> <span>{{ log }}</span></p>
      <WNavigationBar v-bind="args" v-model="v" @reselect="(i) => (log = 'reselected ' + i.label + ' → scroll to top')" />
    </section>`,
  }),
}

/** The Material default: the M3 bottom bar — a surface strip of equal destinations, the pill, the
    state layer and the kit's ripple; no glass knobs apply. */
export const Material: Story = {
  args: { glass: false },
  render: (args) => ({
    components: { WNavigationBar },
    setup: () => ({ args, v: ref<string | number | null>('home'), log: ref('') }),
    template: `<div
      :style="{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', boxSizing: 'border-box', blockSize: '420px', background: 'var(--wk-color-surface-container-low)' }"
    >
      <p style="margin: 0; padding: 24px">Selected: <strong>{{ v }}</strong> <span>{{ log }}</span></p>
      <WNavigationBar v-bind="args" v-model="v" @reselect="(i) => (log = 'reselected ' + i.label + ' → scroll to top')" />
    </div>`,
  }),
}

/** Dark glass: white destinations (idle a little dimmer) on the frosted selection, for photos and video. */
export const GlassDark: Story = { ...Playground, name: 'Glass (dark)', args: { tint: 'dark' } }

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

/** The lifted lens's profiles, exactly as the glass tabs' `curvature`: convex dome (default), concave
    dish, the switch's lip, and the two saddles. */
export const Curvature: Story = {
  args: { curvature: 'saddle' },
  render: (args) => ({
    components: { WNavigationBar },
    setup: () => ({ args, v: ref<string | number | null>('explore') }),
    template: `<section
      aria-label="Curvature of the glass navigation bar"
      :class="['sb-backdrop', 'sb-backdrop--themed']"
      :style="{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', boxSizing: 'border-box', inlineSize: 'min(640px, var(--sb-avail, 100vw))', minBlockSize: '420px', margin: '16px', padding: '0' }"
    >
      <p style="margin: 0; padding: 24px">Curvature: <strong>{{ args.curvature }}</strong> — tap a destination or drag the bubble.</p>
      <WNavigationBar v-bind="args" v-model="v" />
    </section>`,
  }),
}

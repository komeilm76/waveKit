import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import { iconSvg, icons } from '../../stories/icons.ts'
import WButton from '../WButton/WButton.vue'
import WFab from '../WFab/WFab.vue'
import { demoNavItems } from '../WNavigationScaffold/nav-story-data.ts'
import WNavigationRail from './WNavigationRail.vue'

const meta = {
  title: 'Navigation/Navigation rail',
  component: WNavigationRail,
  args: { items: demoNavItems, expanded: false, align: 'start', label: 'Main', glass: true, tint: 'light' },
  argTypes: {
    glass: { control: 'boolean' },
    align: { control: 'inline-radio', options: ['start', 'center'] },
    tint: { control: 'inline-radio', options: ['light', 'dark', 'none'] },
    curvature: { control: 'select', options: ['convex', 'concave', 'lip', 'saddle', 'saddle-inverse'] },
    bubble: { control: 'inline-radio', options: ['inset', 'onset', 'outset'] },
    iconLayout: { control: 'inline-radio', options: ['stacked', 'inline'] },
  },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Vertical navigation for tablets and desktops, DUAL-MODE on the shared `glass` contract. Material (the default): the M3 rail — a 96px surface column of centred destinations; `expanded` widens it to 240px and turns the destinations into inline rows, both phases at once. Liquid Glass (`glass`): a capsule of regular glass inset 8 px from the edges, as an iPadOS sidebar, built on the glass tabs\' system — at rest a soft pill marks the selection; selecting lifts the lens into clear glass, springs it across and drops it; the destination under the lens magnifies and tints inside the glass; the lens is draggable; `expanded` morphs in two phases (the width first, the inline rows after a slight delay; collapsing reverses the order); the header\'s buttons and FAB carry their own glass.',
      },
    },
  },
} satisfies Meta<typeof WNavigationRail>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WNavigationRail, WFab, WButton },
    setup: () => ({ args, v: ref<string | number | null>('home'), expanded: ref(Boolean(args.expanded)), menu: iconSvg(icons.menu), edit: iconSvg(icons.edit) }),
    template: `<div style="display:flex;block-size:520px">
      <WNavigationRail v-bind="args" v-model="v" :expanded="expanded">
        <template #header>
          <WButton
            variant="text"
            color="neutral"
            icon
            :glass="args.tint === 'dark' ? 'dark' : true"
            :aria-expanded="expanded ? 'true' : 'false'"
            aria-label="Toggle labels"
            @click="expanded = !expanded"
          ><span v-html="menu" /></WButton>
          <!-- The system sidebar carries its own glass FAB and bar buttons — no plain surfaces inside
               the glass panel. -->
          <WFab :icon="edit" label="Compose" :extended="expanded" lowered :glass="args.tint === 'dark' ? 'dark' : true" />
        </template>
      </WNavigationRail>
      <div style="flex:1;padding:24px;background:var(--wk-color-surface-container-low)">Selected: <strong>{{ v }}</strong></div>
    </div>`,
  }),
}

/** The Material default: the M3 rail — a 96px surface column; `expanded` widens it and turns the
    destinations into inline rows, both phases at once (no two-phase morph). */
export const Material: Story = {
  args: { glass: false },
  render: (args) => ({
    components: { WNavigationRail, WFab, WButton },
    setup: () => ({ args, v: ref<string | number | null>('home'), expanded: ref(Boolean(args.expanded)), menu: iconSvg(icons.menu), edit: iconSvg(icons.edit) }),
    template: `<div style="display:flex;block-size:520px">
      <WNavigationRail v-bind="args" v-model="v" :expanded="expanded">
        <template #header>
          <WButton
            variant="text"
            color="neutral"
            icon
            :aria-expanded="expanded ? 'true' : 'false'"
            aria-label="Toggle labels"
            @click="expanded = !expanded"
          ><span v-html="menu" /></WButton>
          <WFab :icon="edit" label="Compose" :extended="expanded" lowered />
        </template>
      </WNavigationRail>
      <div style="flex:1;padding:24px;background:var(--wk-color-surface-container-low)">Selected: <strong>{{ v }}</strong></div>
    </div>`,
  }),
}

/** Liquid Glass: the rail on a wallpaper, as an iPadOS sidebar. */
export const Glass: Story = {
  args: { tint: 'light' },
  render: (args) => ({
    components: { WNavigationRail, WFab, WButton },
    setup: () => ({ args, v: ref<string | number | null>('home'), expanded: ref(false), menu: iconSvg(icons.menu), edit: iconSvg(icons.edit) }),
    template: `<section
      aria-label="Glass navigation rail"
      :class="['sb-backdrop', 'sb-backdrop--themed']"
      :style="{ display: 'flex', placeItems: 'stretch', boxSizing: 'border-box', inlineSize: 'min(640px, var(--sb-avail, 100vw))', blockSize: '520px', margin: '16px', padding: '0' }"
    >
      <WNavigationRail v-bind="args" v-model="v" :expanded="expanded">
        <template #header>
          <WButton
            variant="text"
            color="neutral"
            icon
            :glass="args.tint === 'dark' ? 'dark' : true"
            :aria-expanded="expanded ? 'true' : 'false'"
            aria-label="Toggle labels"
            @click="expanded = !expanded"
          ><span v-html="menu" /></WButton>
          <WFab :icon="edit" label="Compose" :extended="expanded" lowered :glass="args.tint === 'dark' ? 'dark' : true" />
        </template>
      </WNavigationRail>
      <p style="flex: 1; margin: 0; padding: 24px">Selected: <strong>{{ v }}</strong></p>
    </section>`,
  }),
}

/** Dark glass: white destinations on the frosted selection, for photos and video. */
export const GlassDark: Story = { ...Glass, name: 'Glass (dark)', args: { tint: 'dark' } }

/** The expanded rail: the panel widens first, the inline rows follow (collapsing narrows the rows first). */
export const Expanded: Story = { ...Glass, args: { expanded: true } }

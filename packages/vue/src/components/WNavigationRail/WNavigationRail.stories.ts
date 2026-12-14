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
  args: { items: demoNavItems, expanded: false, align: 'start', label: 'Main' },
  argTypes: { align: { control: 'inline-radio', options: ['start', 'center'] } },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Vertical navigation for tablets and desktops. The M3 Expressive rail **morphs** between collapsed (80 px, labels under icons) and expanded (labels inline in full-width pills) — the width animates on a spatial spring and labels fade in, so it reads as one object changing shape rather than a drawer appearing.',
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
          <WButton variant="text" color="neutral" icon :aria-expanded="expanded ? 'true' : 'false'" aria-label="Toggle labels" @click="expanded = !expanded"><span v-html="menu" /></WButton>
          <WFab :icon="edit" label="Compose" :extended="expanded" lowered />
        </template>
      </WNavigationRail>
      <div style="flex:1;padding:24px;background:var(--wk-color-surface-container-low)">Selected: <strong>{{ v }}</strong></div>
    </div>`,
  }),
}

/**
 * Liquid Glass: the rail is a panel of regular glass inset 8 px from the edges, as an iPadOS sidebar.
 * The header's buttons stay plain (content of a glass surface); toggle it to see the panel morph.
 */
export const Glass: Story = {
  args: { glass: true },
  argTypes: { glass: { control: 'inline-radio', options: [true, 'dark'] } },
  render: (args) => ({
    components: { WNavigationRail, WFab, WButton },
    setup: () => ({ args, v: ref<string | number | null>('home'), expanded: ref(false), menu: iconSvg(icons.menu), edit: iconSvg(icons.edit) }),
    template: `<section
      aria-label="Glass navigation rail"
      :class="['sb-backdrop', args.glass === 'dark' ? '' : 'sb-backdrop--themed']"
      :style="{ display: 'flex', placeItems: 'stretch', boxSizing: 'border-box', inlineSize: 'min(640px, var(--sb-avail, 100vw))', blockSize: '520px', margin: '16px', padding: '0', color: args.glass === 'dark' ? '#fff' : undefined }"
    >
      <WNavigationRail v-bind="args" v-model="v" :expanded="expanded">
        <template #header>
          <WButton
            variant="text"
            color="neutral"
            icon
            :glass="args.glass === 'dark' ? 'dark' : true"
            :aria-expanded="expanded ? 'true' : 'false'"
            aria-label="Toggle labels"
            @click="expanded = !expanded"
          ><span v-html="menu" /></WButton>
          <!-- The system sidebar carries its own glass FAB and bar buttons — no plain Material
               surfaces inside the glass panel. -->
          <WFab :icon="edit" label="Compose" :extended="expanded" lowered :glass="args.glass === 'dark' ? 'dark' : true" />
        </template>
      </WNavigationRail>
      <p style="flex: 1; margin: 0; padding: 24px">Selected: <strong>{{ v }}</strong></p>
    </section>`,
  }),
}

/** Dark glass: white destinations on a frosted white pill, for photos and video. */
export const GlassDark: Story = { ...Glass, name: 'Glass (dark)', args: { glass: 'dark' } }

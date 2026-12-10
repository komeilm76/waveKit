import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import { iconSvg, icons } from '../../stories/icons.ts'
import WButton from '../WButton/WButton.vue'
import WFab from './WFab.vue'

const meta = {
  title: 'Actions/FAB',
  component: WFab,
  args: { icon: iconSvg(icons.edit), label: 'Compose', size: 'md', color: 'primary-container', extended: true, lowered: false, disabled: false, visible: true },
  argTypes: {
    size: { control: 'inline-radio', options: ['sm', 'md', 'lg', 'xl'] },
    color: { control: 'select', options: ['primary-container', 'secondary-container', 'tertiary-container', 'primary', 'secondary', 'tertiary', 'surface'] },
  },
  parameters: {
    docs: {
      description: {
        component:
          'Floating action button in M3 Expressive sizes (40 / 56 / 80 / 96 px) and as an **extended FAB**. Toggle `extended`: the label unrolls from behind the icon on a spatial spring (a `0fr → 1fr` grid track — no measuring). `collapseOnScroll` folds it while you read and unfolds it when you scroll back up. `visible` springs it in with a little rotation.',
      },
    },
  },
} satisfies Meta<typeof WFab>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WFab, WButton },
    setup: () => ({ args }),
    template: `<WFab v-bind="args" />`,
  }),
}

export const Sizes: Story = {
  render: () => ({
    components: { WFab },
    setup: () => ({ add: iconSvg(icons.add) }),
    template: `<div class="sb-row" style="align-items:center;gap:24px">
      <WFab :icon="add" size="sm" aria-label="Small FAB" />
      <WFab :icon="add" size="md" aria-label="FAB" />
      <WFab :icon="add" size="lg" aria-label="Medium FAB" />
      <WFab :icon="add" size="xl" aria-label="Large FAB" />
    </div>`,
  }),
}

export const ExtendToggle: Story = {
  render: (args) => ({
    components: { WFab, WButton },
    setup: () => ({ args, ext: ref(true), shown: ref(true) }),
    template: `<div class="sb-col" style="align-items:flex-start;min-block-size:180px">
      <div class="sb-row"><WButton variant="tonal" @click="ext = !ext">Toggle label</WButton><WButton variant="text" @click="shown = !shown">Toggle visible</WButton></div>
      <WFab v-bind="args" :extended="ext" :visible="shown" />
    </div>`,
  }),
}

export const CollapseOnScroll: Story = {
  render: (args) => ({
    components: { WFab },
    setup: () => ({ args }),
    template: `<div style="position:relative;block-size:420px;border:1px solid var(--wk-color-outline-variant)">
      <div id="fab-scroller" tabindex="0" role="region" aria-label="Scrollable content" style="block-size:100%;overflow:auto">
        <p v-for="n in 40" :key="n" style="margin:0;padding:12px 16px">Paragraph {{ n }} — scroll down to fold the FAB, up to unfold it.</p>
      </div>
      <WFab v-bind="args" collapse-on-scroll scroll-target="#fab-scroller" style="position:absolute;inset-inline-end:16px;inset-block-end:16px" />
    </div>`,
  }),
}

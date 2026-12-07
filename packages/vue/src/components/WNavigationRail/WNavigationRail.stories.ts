import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import { iconSvg, icons } from '../../stories/icons.ts'
import WButton from '../WButton/WButton.vue'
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
    components: { WNavigationRail, WButton },
    setup: () => ({ args, v: ref<string | number | null>('home'), expanded: ref(Boolean(args.expanded)), menu: iconSvg(icons.menu), edit: iconSvg(icons.edit) }),
    template: `<div style="display:flex;block-size:520px">
      <WNavigationRail v-bind="args" v-model="v" :expanded="expanded">
        <template #header>
          <button type="button" class="wk-scaffold__menu" :aria-expanded="expanded ? 'true' : 'false'" aria-label="Toggle labels" @click="expanded = !expanded"><span v-html="menu" style="display:inline-flex;font-size:24px" /></button>
          <WButton variant="tonal" :aria-label="expanded ? undefined : 'Compose'"><span v-html="edit" style="display:inline-flex" /><span v-if="expanded">Compose</span></WButton>
        </template>
      </WNavigationRail>
      <div style="flex:1;padding:24px;background:var(--wk-color-surface-container-low)">Selected: <strong>{{ v }}</strong></div>
    </div>`,
  }),
}

import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import { iconSvg, icons } from '../../stories/icons.ts'
import WFabMenu from './WFabMenu.vue'

const meta = {
  title: 'Actions/FAB menu',
  component: WFabMenu,
  args: {
    label: 'Create',
    items: [
      { value: 'mail', label: 'Email', icon: iconSvg(icons.mail) },
      { value: 'share', label: 'Share link', icon: iconSvg(icons.share) },
      { value: 'edit', label: 'Note', icon: iconSvg(icons.edit) },
    ],
  },
  argTypes: {
    color: { control: 'inline-radio', options: ['primary-container', 'secondary-container', 'tertiary-container'] },
  },
  parameters: {
    docs: {
      description: {
        component:
          'The FAB opens a short stack of related actions: the icon cross-rotates into ✕ and the FAB rounds and turns primary while actions spring out with a 30 ms stagger (closest first) and fold back in reverse. Esc / outside press close; focus returns to the FAB.',
      },
    },
  },
} satisfies Meta<typeof WFabMenu>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WFabMenu },
    setup: () => ({ args, last: ref('—') }),
    template: `<div style="display:flex;flex-direction:column;align-items:flex-end;justify-content:flex-end;min-block-size:360px;padding:16px">
      <p style="align-self:flex-start">Last: <strong>{{ last }}</strong></p>
      <WFabMenu v-bind="args" @select="(v) => (last = v)" />
    </div>`,
  }),
}

export const Colours: Story = {
  render: (args) => ({
    components: { WFabMenu },
    setup: () => ({ args, colors: ['primary-container', 'secondary-container', 'tertiary-container'] as const }),
    template: `<div style="display:flex;gap:16px;align-items:flex-end;justify-content:center;min-block-size:120px;padding-block:16px;padding-inline:56px 16px">
      <WFabMenu v-for="c in colors" :key="c" v-bind="args" :color="c" :label="'Create (' + c + ')'" />
    </div>`,
  }),
}

/**
 * **Liquid Glass** (`glass`, or the site-wide setting): the FAB is prominent glass, tinted with its
 * colour (primary while open), and every action is a capsule of clear glass. Opening, each action
 * buds off as a round drop — closest first, 45 ms apart — rises into place with a small bob and
 * flows out sideways from the FAB's edge into its capsule, its icon and label coming into focus inside
 * it; closing sinks them back, farthest first. The glass is never stretched: the drop is cut out of
 * the full-size capsule, so its corners are always half its height. Reduced motion: a 150 ms fade.
 */
export const Glass: Story = {
  args: {
    glass: true,
    items: [
      { value: 'mail', label: 'Email', icon: iconSvg(icons.mail) },
      { value: 'share', label: 'Share link', icon: iconSvg(icons.share) },
      { value: 'edit', label: 'Note', icon: iconSvg(icons.edit) },
      { value: 'off', label: 'Archive (disabled)', disabled: true },
    ],
  },
  argTypes: { glass: { control: 'inline-radio', options: [true, 'light', 'dark'] } },
  render: (args) => ({
    components: { WFabMenu },
    setup: () => ({ args, last: ref('—') }),
    template: `<section aria-label="Glass FAB menu" :class="['sb-backdrop', args.glass === 'dark' ? '' : 'sb-backdrop--themed']" style="place-items:end;inline-size:min(92vw, 560px);box-sizing:border-box;min-block-size:440px">
      <p :style="{ position: 'absolute', insetBlockStart: '16px', insetInlineStart: '24px', margin: 0, color: args.glass === 'dark' ? '#fff' : undefined }">Last: <strong>{{ last }}</strong></p>
      <WFabMenu v-bind="args" @select="(v) => (last = v)" />
    </section>`,
  }),
}

/** Glass in every colour, and right to left (the actions flow out from the FAB's edge, now the left). */
export const GlassColoursRtl: Story = {
  name: 'Glass colours and RTL',
  args: { glass: true },
  argTypes: { glass: { control: 'inline-radio', options: [true, 'dark'] } },
  render: (args) => ({
    components: { WFabMenu },
    setup: () => ({ args, colors: ['primary-container', 'secondary-container', 'tertiary-container'] as const }),
    template: `<section aria-label="Glass FAB menus" class="sb-col" style="gap:16px;inline-size:min(92vw, 720px)">
      <div class="sb-backdrop sb-backdrop--themed" style="min-block-size:300px;place-items:end center">
        <div style="display:flex;gap:24px;padding-inline-start:120px"><WFabMenu v-for="c in colors" :key="c" v-bind="args" :color="c" :label="'Create (' + c + ')'" /></div>
      </div>
      <div dir="rtl" class="sb-backdrop sb-backdrop--themed" style="min-block-size:300px;place-items:end">
        <WFabMenu v-bind="args" label="إنشاء" :items="[{ value: 'mail', label: 'البريد' }, { value: 'share', label: 'مشاركة الرابط' }, { value: 'edit', label: 'ملاحظة' }]" />
      </div>
    </section>`,
  }),
}

/** `glass="dark"`: dark glass with white content, for photos and video in either colour mode. */
export const GlassDark: Story = {
  name: 'Glass (dark)',
  args: { ...Glass.args, glass: 'dark' },
  render: Glass.render,
}

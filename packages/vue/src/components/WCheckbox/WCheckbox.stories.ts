import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { computed, ref } from 'vue'
import WCheckbox from './WCheckbox.vue'

const meta = {
  title: 'Components/Checkbox',
  component: WCheckbox,
  args: { label: 'Accept terms', disabled: false, error: false, indeterminate: false },
  parameters: {
    docs: {
      description: {
        component: 'Built on a real `<input type="checkbox">` (forms, autofill and screen readers just work). The check mark draws itself with a stroke animation; the whole row is a 48 px target.',
      },
    },
  },
} satisfies Meta<typeof WCheckbox>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({ components: { WCheckbox }, setup: () => ({ args, v: ref(false) }), template: `<WCheckbox v-bind="args" v-model="v" />` }),
}

export const SelectAll: Story = {
  render: () => ({
    components: { WCheckbox },
    setup() {
      const all = ['Email', 'SMS', 'Push']
      const picked = ref<Array<string | number>>(['Email'])
      const allOn = computed({
        get: () => picked.value.length === all.length,
        set: (v: boolean) => (picked.value = v ? [...all] : []),
      })
      const some = computed(() => picked.value.length > 0 && picked.value.length < all.length)
      return { all, picked, allOn, some }
    },
    template: `<fieldset class="sb-col" style="border: 0; padding: 0; gap: 0">
      <legend class="sb-label">Notifications</legend>
      <WCheckbox v-model="allOn" :indeterminate="some" label="All channels" />
      <div style="padding-inline-start: 32px">
        <WCheckbox v-for="c in all" :key="c" v-model="picked" :value="c" :label="c" />
      </div>
    </fieldset>`,
  }),
}

export const Error: Story = { ...Playground, args: { error: true, label: 'You must accept the terms' } }
export const Disabled: Story = { ...Playground, args: { disabled: true } }

/**
 * **Liquid Glass** (`glass`, or the site-wide setting): the box is a glass bead with a lit rim,
 * filled with tinted glass when checked. Press and hold: a clear convex lens swells over the box
 * and springs back on release. Hover lifts the bead. `glass="dark"` carries white text over photos.
 */
export const Glass: Story = {
  args: { glass: true },
  argTypes: { glass: { control: 'inline-radio', options: [false, true, 'dark'] } },
  render: (args) => ({
    components: { WCheckbox },
    setup: () => ({ args, s: ref({ a: true, b: false, c: true }), mixed: ref(true) }),
    template: `<section aria-label="Glass checkboxes" :class="['sb-backdrop', args.glass === 'dark' ? '' : 'sb-backdrop--themed']"><div class="sb-col" style="gap: 0">
      <WCheckbox :glass="args.glass" v-model="s.a" label="Wi-Fi calling" />
      <WCheckbox :glass="args.glass" v-model="s.b" label="Share analytics" />
      <WCheckbox :glass="args.glass" v-model="s.c" v-model:indeterminate="mixed" label="Some selected" />
      <WCheckbox :glass="args.glass" :model-value="false" label="Accept the terms" error="Required" />
      <WCheckbox :glass="args.glass" :model-value="true" label="Checked error" :error="true" />
      <WCheckbox :glass="args.glass" :model-value="true" label="Disabled, on" disabled />
      <WCheckbox :glass="args.glass" :model-value="false" label="Disabled, off" disabled />
    </div></section>`,
  }),
}
export const GlassDark: Story = { ...Glass, name: 'Glass (dark)', args: { glass: 'dark' } }

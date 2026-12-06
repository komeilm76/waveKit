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

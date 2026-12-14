import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WSelect from './WSelect.vue'

const fruits = [
  { value: 'apple', label: 'Apple' },
  { value: 'apricot', label: 'Apricot' },
  { value: 'banana', label: 'Banana', disabled: true },
  { value: 'blueberry', label: 'Blueberry' },
  { value: 'cherry', label: 'Cherry', description: 'Seasonal — June to August' },
  { value: 'grape', label: 'Grape' },
  { value: 'mango', label: 'Mango' },
  { value: 'orange', label: 'Orange' },
  { value: 'peach', label: 'Peach' },
  { value: 'pear', label: 'Pear' },
]

const meta = {
  title: 'Components/Select',
  component: WSelect,
  args: { options: fruits, label: 'Fruit', variant: 'filled', multiple: false, sheet: 'auto', disabled: false, required: false, helper: 'Type a letter to jump', error: '' },
  argTypes: {
    variant: { control: 'inline-radio', options: ['filled', 'outlined', 'underlined'] }, size: { control: 'inline-radio', options: ['xs', 'sm', 'md', 'lg', 'xl'] },
    sheet: { control: 'inline-radio', options: ['auto', 'always', 'never'] },
  },
  parameters: {
    docs: {
      description: {
        component:
          'Select-only **combobox** (WAI-ARIA APG). Focus stays on the field; the highlighted option is announced through `aria-activedescendant`. Works like a native select from the keyboard (type a letter while closed to change the value), adds Home/End/PageUp/PageDown, and becomes a **bottom sheet with 56 px rows on phones**, where a tiny dropdown under the finger is the worst possible UI. Hidden inputs keep native form submission working.',
      },
    },
  },
} satisfies Meta<typeof WSelect>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WSelect },
    setup: () => ({ args, v: ref<string | null>(null) }),
    template: `<div style="inline-size: min(320px, 100%)"><WSelect v-bind="args" v-model="v" /><p>Value: <code>{{ v }}</code></p></div>`,
  }),
}
export const Outlined: Story = { ...Playground, args: { variant: 'outlined' } }

export const Multiple: Story = {
  args: { multiple: true, label: 'Toppings', helper: 'Choose any' },
  render: (args) => ({
    components: { WSelect },
    setup: () => ({ args, v: ref<string[]>(['cherry']) }),
    template: `<div style="inline-size: min(320px, 100%)"><WSelect v-bind="args" v-model="v" /><p>Value: <code>{{ v }}</code></p></div>`,
  }),
}
export const AsBottomSheet: Story = { ...Playground, args: { sheet: 'always' } }
export const WithError: Story = { ...Playground, args: { error: 'Please choose a fruit', required: true } }
/** Focusable, announced as read-only and submitted, but the list never opens. */
export const ReadOnly: Story = { ...Playground, args: { readonly: true, helper: 'Set by your administrator' } }
/** `loading` (options on their way): a spinner before the chevron and `aria-busy`; the list still opens. */
export const Loading: Story = { ...Playground, args: { loading: true, helper: 'Fetching the latest prices…' } }

export const ThousandOptions: Story = {
  args: {
    label: 'Ticket',
    helper: '1 000 options — only the visible rows are rendered',
    options: Array.from({ length: 1000 }, (_, i) => ({ value: i + 1, label: `Ticket #${String(i + 1).padStart(4, '0')}` })),
  },
  render: Playground.render,
}

/** `glass`: a Liquid Glass field over a busy backdrop; the option list opens on a matching frosted
 *  panel (light, or `'dark'` with white text). */
export const Glass: Story = {
  args: { glass: true, helper: 'The list opens on frosted glass' },
  argTypes: { glass: { control: 'inline-radio', options: [false, true, 'dark'] } },
  render: (args) => ({
    components: { WSelect },
    setup: () => ({ args, v: ref<string | null>('cherry') }),
    template: `<div class="sb-backdrop sb-backdrop--themed" style="align-content: start"><section aria-label="Glass select" style="inline-size: min(320px, 100%); display: grid; gap: 20px">
      <WSelect v-bind="args" v-model="v" />
      <WSelect v-bind="args" model-value="cherry" label="Error" error="Out of stock" />
      <WSelect v-bind="args" model-value="cherry" label="Disabled" disabled />
    </section></div>`,
  }),
}
export const GlassDark: Story = { ...Glass, name: 'Glass (dark)', args: { ...Glass.args, glass: 'dark' } }

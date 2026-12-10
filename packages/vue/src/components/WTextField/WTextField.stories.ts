import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { computed, ref } from 'vue'
import { iconSvg, icons } from '../../stories/icons.ts'
import WTextField from './WTextField.vue'

const meta = {
  title: 'Components/TextField',
  component: WTextField,
  args: { label: 'Email', variant: 'filled', helper: 'We will never share it', clearable: true, disabled: false, required: false },
  argTypes: { variant: { control: 'inline-radio', options: ['filled', 'outlined'] } },
  parameters: {
    docs: {
      description: {
        component: [
          'Floating-label text field with filled and outlined (notched) styles. Input text is never smaller than 16 px,',
          'so iOS Safari does not zoom the page on focus. Errors are announced through a live region and the field',
          'gives a short shake (removed under reduced motion). Attributes such as `inputmode`, `autocomplete` and `enterkeyhint`',
          'are forwarded to the native input so the right mobile keyboard appears.',
        ].join(' '),
      },
    },
  },
} satisfies Meta<typeof WTextField>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({ components: { WTextField }, setup: () => ({ args, v: ref('') }), template: `<div style="inline-size: min(360px, 100%)"><WTextField v-bind="args" v-model="v" /></div>` }),
}

export const Outlined: Story = { ...Playground, args: { variant: 'outlined' } }

export const Validation: Story = {
  render: (args) => ({
    components: { WTextField },
    setup() {
      const v = ref('hello@')
      const touched = ref(true)
      const error = computed(() => (touched.value && !/^\S+@\S+\.\S+$/.test(v.value) ? 'Enter a valid email address' : undefined))
      return { args, v, error, touched }
    },
    template: `<div style="inline-size: min(360px, 100%)"><WTextField v-bind="args" v-model="v" type="email" inputmode="email" autocomplete="email" :error="error" @blur="touched = true" /></div>`,
  }),
}

export const Password: Story = {
  args: { label: 'Password', helper: 'At least 12 characters', clearable: false, variant: 'outlined' },
  render: (args) => ({ components: { WTextField }, setup: () => ({ args, v: ref('') }), template: `<div style="inline-size: min(360px, 100%)"><WTextField v-bind="args" v-model="v" type="password" autocomplete="new-password" /></div>` }),
}

export const PrefixSuffixCounter: Story = {
  render: () => ({
    components: { WTextField },
    setup: () => ({ price: ref('49'), handle: ref('wavekit'), bio: ref('') }),
    template: `<div class="sb-col" style="inline-size: min(360px, 100%)">
      <WTextField v-model="price" label="Price" prefix="€" suffix="/ month" inputmode="decimal" />
      <WTextField v-model="handle" label="Username" prefix="@" :maxlength="20" counter variant="outlined" />
      <WTextField v-model="bio" label="Bio" multiline :rows="3" :maxlength="160" counter helper="Tell people about yourself" />
    </div>`,
  }),
}

export const WithIcons: Story = {
  render: () => ({
    components: { WTextField },
    setup: () => ({ v: ref(''), search: iconSvg(icons.search), mail: iconSvg(icons.mail) }),
    template: `<div class="sb-col" style="inline-size: min(360px, 100%)">
      <WTextField v-model="v" label="Search" type="search" enterkeyhint="search" clearable><template #leading><span v-html="search" /></template></WTextField>
      <WTextField label="Newsletter" variant="outlined" type="email"><template #leading><span v-html="mail" /></template></WTextField>
    </div>`,
  }),
}

export const Disabled: Story = { ...Playground, args: { disabled: true } }

/** Native date / time / colour inputs always show their own mask, so the label stays floated above it. */
export const NativeDateAndTime: Story = {
  render: (args) => ({
    components: { WTextField },
    setup: () => ({ args, d: ref(''), t: ref(''), c: ref('#6750a4') }),
    template: `<div style="display:grid;gap:16px;inline-size:min(360px,100%)">
      <WTextField v-bind="args" v-model="d" type="date" label="Birthday" helper="" />
      <WTextField v-bind="args" v-model="t" type="time" label="Alarm" variant="outlined" helper="" />
      <WTextField v-bind="args" v-model="c" type="color" label="Accent" helper="" :clearable="false" />
    </div>`,
  }),
}

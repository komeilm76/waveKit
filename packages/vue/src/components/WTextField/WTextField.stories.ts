import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { computed, ref } from 'vue'
import { iconSvg, icons } from '../../stories/icons.ts'
import WTextField from './WTextField.vue'

const meta = {
  title: 'Components/TextField',
  component: WTextField,
  args: { label: 'Email', variant: 'filled', size: 'md', helper: 'We will never share it', clearable: true, disabled: false, required: false, loading: false },
  argTypes: {
    variant: { control: 'inline-radio', options: ['filled', 'outlined', 'underlined'] },
    size: { control: 'inline-radio', options: ['xs', 'sm', 'md', 'lg', 'xl'] },
  },
  parameters: {
    docs: {
      description: {
        component: [
          'Floating-label text field with filled, outlined (notched) and underlined styles in five sizes (`xs`–`xl`: 40–72 px;',
          'WSelect, WCombobox, WNumberInput and the date and time pickers take the same `variant` and `size`). Input text is never smaller than 16 px,',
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

/** Five heights (40 / 48 / 56 / 64 / 72 px) in each style. The value stays 16 px; padding, icons and the label's room scale. */
export const Sizes: Story = {
  render: () => ({
    components: { WTextField },
    setup: () => ({ sizes: ['xs', 'sm', 'md', 'lg', 'xl'], variants: ['filled', 'outlined', 'underlined'], search: iconSvg(icons.search), v: ref('Ada Lovelace') }),
    template: `<div style="display: grid; grid-template-columns: repeat(3, minmax(0, 220px)); gap: 20px 16px; align-items: start; max-inline-size: var(--sb-avail)">
      <template v-for="s in sizes" :key="s">
        <WTextField v-for="vr in variants" :key="vr + s" :variant="vr" :size="s" :label="'Name · ' + s" v-model="v" clearable>
          <template #leading><span v-html="search" /></template>
        </WTextField>
      </template>
    </div>`,
  }),
}

/** `underlined`: a bottom line and the floating label, no container — for dense forms and inline editing. */
export const Underlined: Story = {
  render: () => ({
    components: { WTextField },
    setup: () => ({ name: ref('Ada Lovelace'), mail: ref('ada@'), note: ref(''), search: iconSvg(icons.search) }),
    template: `<div style="display: grid; gap: 12px; inline-size: min(360px, 100%)">
      <WTextField v-model="name" variant="underlined" label="Name" clearable>
        <template #leading><span v-html="search" /></template>
      </WTextField>
      <WTextField v-model="mail" variant="underlined" label="Email" error="Enter a complete address" clearable />
      <WTextField v-model="note" variant="underlined" size="sm" label="Note" helper="Optional" multiline :rows="2" />
    </div>`,
  }),
}

/** `loading` (async validation, a lookup): a spinner at the end and `aria-busy` on the input. */
export const Loading: Story = {
  render: () => ({
    components: { WTextField },
    setup: () => ({ v: ref('ada'), busy: ref(true) }),
    template: `<div style="display: grid; gap: 16px; inline-size: min(360px, 100%)">
      <WTextField v-model="v" label="Username" helper="Checking availability…" :loading="busy" />
      <WTextField v-model="v" label="Username" variant="outlined" :loading="busy" />
    </div>`,
  }),
}

/**
 * **Liquid Glass** (`glass`, or the site-wide setting): the filled layout on a rounded glass
 * container whose rim lights up on focus (red in error); the variant's own container gives way.
 * `glass="dark"` carries white text over photos. Support text gets a small backing, as it sits
 * over whatever is behind the field. Every field built on the field styles (WSelect, WCombobox,
 * WNumberInput, the pickers) takes the same prop.
 */
export const Glass: Story = {
  args: { label: 'Search', glass: true },
  argTypes: { glass: { control: 'inline-radio', options: [false, true, 'dark'] } },
  render: (args) => ({
    components: { WTextField },
    setup: () => ({ args, q: ref('Lisbon'), email: ref('ada@'), search: iconSvg(icons.search) }),
    template: `<div class="sb-backdrop sb-backdrop--themed"><div class="sb-col" style="inline-size: min(360px, 100%)">
      <WTextField v-bind="args" v-model="q" clearable><template #leading><span v-html="search" /></template></WTextField>
      <WTextField :glass="args.glass" v-model="email" label="E-mail" error="Enter a valid e-mail address" />
      <WTextField :glass="args.glass" label="Notes" helper="Shown to your team" />
      <WTextField :glass="args.glass" label="Disabled" model-value="Read me" disabled />
    </div></div>`,
  }),
}

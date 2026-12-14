import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WMaskInput from './WMaskInput.vue'

const meta = {
  title: 'Components/Mask Input',
  component: WMaskInput,
  args: {
    mask: '(###) ###-####',
    label: 'Phone',
    variant: 'filled',
    size: 'md',
    helper: 'US number',
    returnMasked: false,
    formatHint: true,
    allowIncomplete: false,
    clearable: true,
    disabled: false,
    readonly: false,
    required: false,
    loading: false,
    autocomplete: 'tel-national',
  },
  argTypes: {
    variant: { control: 'inline-radio', options: ['filled', 'outlined', 'underlined'] },
    size: { control: 'inline-radio', options: ['xs', 'sm', 'md', 'lg', 'xl'] },
    mask: { control: 'select', options: ['(###) ###-####', 'credit-card', 'iso-date', 'time', 'postal-code-ca', 'AA-####'] },
  },
  parameters: {
    docs: {
      description: {
        component: [
          'A text field that formats as you type (Vuetify `v-mask-input`). Tokens: `#` digit, `A` / `a` letter (upper / lower), `N` / `n` letter or digit,',
          '`X` letter or digit as typed, `*` any visible character; everything else is written by the mask, and a backslash escapes a token. Presets: `credit-card`,',
          '`phone`, `date`, `iso-date`, `time`, `time-seconds`, `postal-code-ca`; several masks grow into each other by length. Characters that fit no slot are',
          'dropped, pasted text in either shape is taken, and Backspace next to a literal removes the nearest typed character. The model holds the typed',
          'characters (or the formatted text with `returnMasked`); `complete` fires when every slot is filled. While focused, the rest of the shape shows',
          'dimmed after the text. Leaving a partly filled field shows an error unless `allowIncomplete`. Values read left to right, also in RTL pages.',
        ].join(' '),
      },
    },
  },
} satisfies Meta<typeof WMaskInput>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WMaskInput },
    setup: () => ({ args, value: ref(''), done: ref('') }),
    template: `<div class="sb-col" style="inline-size: min(320px, 100%)">
      <WMaskInput v-bind="args" v-model="value" @complete="(v) => (done = v)" />
      <code>value = {{ JSON.stringify(value) }} · complete = {{ JSON.stringify(done) }}</code>
    </div>`,
  }),
}

export const Presets: Story = {
  parameters: { docs: { description: { story: 'Built-in shapes by name. A digit-only mask brings up a numeric keyboard on phones; pass `autocomplete` (`cc-number`, `tel`) for autofill.' } } },
  render: () => ({
    components: { WMaskInput },
    setup: () => ({ card: ref('4242424242424242'), date: ref(''), time: ref('0930'), postal: ref('') }),
    template: `<div class="sb-col" style="inline-size: min(320px, 100%)">
      <WMaskInput v-model="card" mask="credit-card" label="Card number" autocomplete="cc-number" />
      <WMaskInput v-model="date" mask="iso-date" label="Date (YYYY-MM-DD)" return-masked />
      <WMaskInput v-model="time" mask="time" label="Time" />
      <WMaskInput v-model="postal" mask="postal-code-ca" label="Postal code (Canada)" autocomplete="postal-code" />
    </div>`,
  }),
}

export const States: Story = {
  parameters: { docs: { description: { story: 'Enabled, focused with the format hint (click in), incomplete after leaving it, read-only (focusable, not editable), loading and disabled.' } } },
  render: () => ({
    components: { WMaskInput },
    setup: () => ({ a: ref('555'), b: ref('5551234567'), c: ref('5551234567'), d: ref('5551234567') }),
    template: `<div class="sb-col" style="inline-size: min(320px, 100%)">
      <WMaskInput v-model="a" mask="phone" label="Enabled" helper="Click in: the rest of the shape shows" />
      <WMaskInput v-model="b" mask="phone" label="Read-only" readonly />
      <WMaskInput v-model="c" mask="phone" label="Checking…" loading helper="Looking the number up" />
      <WMaskInput v-model="d" mask="phone" label="Disabled" disabled />
      <WMaskInput model-value="555" mask="phone" label="Error" error="This number is not reachable" />
    </div>`,
  }),
}

export const GrowingMask: Story = {
  name: 'Growing mask',
  parameters: { docs: { description: { story: 'Several masks: `[\'#####\', \'#####-####\']` (US ZIP and ZIP+4). The shape grows into the longer one with the sixth digit.' } } },
  render: () => ({
    components: { WMaskInput },
    setup: () => ({ zip: ref(''), masks: ['#####', '#####-####'] }),
    template: `<div class="sb-col" style="inline-size: min(320px, 100%)">
      <WMaskInput v-model="zip" :mask="masks" label="ZIP code" allow-incomplete autocomplete="postal-code" />
      <code>value = {{ JSON.stringify(zip) }}</code>
    </div>`,
  }),
}

export const CustomTokens: Story = {
  name: 'Custom tokens',
  parameters: { docs: { description: { story: 'A token of your own: `H` for a hex digit, upper-cased, and an escaped `\\#` literal. Letters keep their own script: a plate mask `AA-####` also takes Persian letters.' } } },
  render: () => ({
    components: { WMaskInput },
    setup: () => ({
      hex: ref('#6750A4'),
      plate: ref(''),
      tokens: { H: { pattern: /[0-9a-f]/i, transform: (c: string) => c.toUpperCase() } },
      // `\#` in the mask: a literal hash (template attributes would need double escaping).
      hexMask: '\\#HHHHHH',
    }),
    template: `<div class="sb-col" style="inline-size: min(320px, 100%)">
      <WMaskInput v-model="hex" :mask="hexMask" :tokens="tokens" label="Colour" return-masked>
        <template #leading><span :style="{ display: 'inline-block', inlineSize: '20px', blockSize: '20px', borderRadius: '50%', background: hex.length === 7 ? hex : 'transparent', outline: '1px solid var(--wk-color-outline)' }" /></template>
      </WMaskInput>
      <WMaskInput v-model="plate" mask="AA-####" label="Plate" placeholder-char="•" />
    </div>`,
  }),
}

export const RightToLeft: Story = {
  name: 'Right to left',
  parameters: { docs: { description: { story: 'In an RTL page the label and icons mirror; the number still reads left to right and sits at the start (right) of the field, with the hint after it.' } } },
  render: () => ({
    components: { WMaskInput },
    setup: () => ({ phone: ref('912'), card: ref('6037991234') }),
    template: `<div dir="rtl" class="sb-col" style="inline-size: min(320px, 100%)">
      <WMaskInput v-model="phone" mask="####-###-####" label="شماره همراه" helper="مثلاً ۰۹۱۲-۳۴۵-۶۷۸۹" clearable />
      <WMaskInput v-model="card" mask="credit-card" label="شماره کارت" variant="outlined" :labels="{ incomplete: 'شماره کارت ۱۶ رقم است' }" />
    </div>`,
  }),
}

export const Glass: Story = {
  args: { glass: true },
  argTypes: { glass: { control: 'inline-radio', options: [false, true, 'dark'] } },
  render: (args) => ({
    components: { WMaskInput },
    setup: () => ({ args, phone: ref('5551234'), card: ref('') }),
    template: `<div class="sb-backdrop sb-backdrop--themed"><div class="sb-col" style="inline-size: min(360px, 100%)">
      <WMaskInput :glass="args.glass" v-model="phone" mask="phone" label="Phone" clearable />
      <WMaskInput :glass="args.glass" v-model="card" mask="credit-card" label="Card number" />
      <WMaskInput :glass="args.glass" model-value="5551234567" mask="phone" label="Disabled" disabled />
      <WMaskInput :glass="args.glass" model-value="55512" mask="phone" label="Error" error="The number is incomplete" />
    </div></div>`,
  }),
}

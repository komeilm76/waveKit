import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WButton from '../WButton/WButton.vue'
import WPopover from '../WPopover/WPopover.vue'
import WColorPicker from './WColorPicker.vue'

const palette = ['#6750a4', '#b3261e', '#e8590c', '#f2c94c', '#2e7d32', '#00838f', '#1565c0', '#4a148c', '#000000', '#ffffff']

const meta = {
  title: 'Components/Color Picker',
  component: WColorPicker,
  args: { format: 'hex', alpha: false, eyeDropper: true, hideArea: false, hideSliders: false, hideInputs: false, disabled: false, readonly: false, loading: false },
  argTypes: { format: { control: 'inline-radio', options: ['hex', 'rgb', 'hsl'] } },
  parameters: {
    docs: {
      description: {
        component: [
          'Choose a colour: a saturation × brightness square, a hue slider, an optional alpha slider, a hex field, an eyedropper (where the browser has one) and swatches.',
          'The model is a CSS colour in `format` (`hex`, `rgb`, `hsl`); any CSS colour is accepted in. `update:modelValue` follows every drag step and `change` fires once at the end.',
          'The square is a 2D slider: ←/→ saturation, ↑/↓ brightness (Shift ×10, Page Up / Down, Home / End); the sliders take the same keys. Every axis runs from the inline start, so it mirrors in RTL.',
          'Greys keep their hue, so the hue slider never jumps. Swatches are a listbox with one tab stop. Disabled, read-only (focusable, announced, unchanged) and loading (still usable) states.',
        ].join(' '),
      },
    },
  },
} satisfies Meta<typeof WColorPicker>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WColorPicker },
    setup: () => ({ args, color: ref<string | null>('#6750a4'), last: ref<string | null>(null) }),
    template: `<div class="sb-col" style="inline-size: min(320px, 100%)">
      <WColorPicker v-bind="args" v-model="color" @change="(v) => (last = v)" />
      <code>value = {{ JSON.stringify(color) }} · change = {{ JSON.stringify(last) }}</code>
    </div>`,
  }),
}

export const AlphaAndFormats: Story = {
  name: 'Alpha and formats',
  parameters: { docs: { description: { story: '`alpha` adds an alpha slider over a checkerboard; translucent colours keep their alpha in every format (`#rrggbbaa`, `rgb(… / a)`, `hsl(… / a)`).' } } },
  render: () => ({
    components: { WColorPicker },
    setup: () => ({ a: ref<string | null>('#6750a480'), b: ref<string | null>('rgb(0 131 143 / 0.6)'), c: ref<string | null>('hsl(30 90% 50%)') }),
    template: `<div class="sb-row" style="gap: 32px; align-items: start; flex-wrap: wrap">
      <div class="sb-col" style="inline-size: 280px"><WColorPicker v-model="a" alpha label="Hex with alpha" /><code>{{ a }}</code></div>
      <div class="sb-col" style="inline-size: 280px"><WColorPicker v-model="b" alpha format="rgb" label="RGB" /><code>{{ b }}</code></div>
      <div class="sb-col" style="inline-size: 280px"><WColorPicker v-model="c" format="hsl" label="HSL" /><code>{{ c }}</code></div>
    </div>`,
  }),
}

export const Swatches: Story = {
  parameters: { docs: { description: { story: 'Preset colours as a listbox: Tab enters at the selected swatch, arrows move, Enter / Space choose. `{ value, label }` names a swatch for screen readers.' } } },
  render: () => ({
    components: { WColorPicker },
    setup: () => ({ color: ref<string | null>('#2e7d32'), swatches: [...palette.slice(0, 8), { value: '#000000', label: 'Black' }, { value: '#ffffff', label: 'White' }] }),
    template: `<div class="sb-col" style="inline-size: min(320px, 100%)"><WColorPicker v-model="color" :swatches="swatches" /><code>{{ color }}</code></div>`,
  }),
}

export const SwatchesOnly: Story = {
  name: 'Swatches only',
  parameters: { docs: { description: { story: '`hide-area`, `hide-sliders` and `hide-inputs`: a compact choice from a fixed palette.' } } },
  render: () => ({
    components: { WColorPicker },
    setup: () => ({ color: ref<string | null>('#1565c0'), palette }),
    template: `<div class="sb-col" style="inline-size: 240px"><WColorPicker v-model="color" :swatches="palette" hide-area hide-sliders hide-inputs label="Label colour" /><code>{{ color }}</code></div>`,
  }),
}

export const States: Story = {
  parameters: { docs: { description: { story: 'Read-only (focusable, announced, nothing changes), loading (a progress line and `aria-busy`; still usable) and disabled.' } } },
  render: () => ({
    components: { WColorPicker },
    setup: () => ({ color: ref<string | null>('#00838f'), swatches: palette.slice(0, 5) }),
    template: `<div class="sb-row" style="gap: 32px; align-items: start; flex-wrap: wrap">
      <div class="sb-col" style="inline-size: 260px"><strong>Read-only</strong><WColorPicker v-model="color" readonly :swatches="swatches" label="Read-only colour" /></div>
      <div class="sb-col" style="inline-size: 260px"><strong>Loading</strong><WColorPicker v-model="color" loading :swatches="swatches" label="Saving colour" /></div>
      <div class="sb-col" style="inline-size: 260px"><strong>Disabled</strong><WColorPicker v-model="color" disabled :swatches="swatches" label="Disabled colour" /></div>
    </div>`,
  }),
}

export const InAPopover: Story = {
  name: 'In a popover',
  parameters: { docs: { description: { story: 'A button opens the picker in a WPopover. The `actions` slot holds Cancel / Apply: the draft only becomes the value on Apply.' } } },
  render: () => ({
    components: { WColorPicker, WPopover, WButton },
    setup: () => {
      const color = ref('#b3261e')
      const draft = ref<string | null>(color.value)
      const open = ref(false)
      const start = () => (draft.value = color.value)
      const apply = () => {
        if (draft.value) color.value = draft.value
        open.value = false
      }
      return { color, draft, open, start, apply, palette }
    },
    template: `<WPopover v-model:open="open" label="Accent colour" @update:open="(v) => v && start()">
      <template #activator="{ props }">
        <WButton v-bind="props" variant="outlined">
          <span :style="{ display: 'inline-block', inlineSize: '18px', blockSize: '18px', borderRadius: '50%', background: color, boxShadow: 'inset 0 0 0 1px rgb(0 0 0 / .2)' }" />
          Accent colour
        </WButton>
      </template>
      <div style="padding: 16px">
        <WColorPicker v-model="draft" :swatches="palette.slice(0, 8)" label="Accent colour">
          <template #actions>
            <WButton variant="text" @click="open = false">Cancel</WButton>
            <WButton @click="apply">Apply</WButton>
          </template>
        </WColorPicker>
      </div>
    </WPopover>`,
  }),
}

export const RightToLeft: Story = {
  name: 'Right to left',
  parameters: { docs: { description: { story: 'Saturation grows to the left and the sliders run from the right; ←/→ follow the screen. The hex value still reads left to right.' } } },
  render: () => ({
    components: { WColorPicker },
    setup: () => ({ color: ref<string | null>('#e8590c80'), swatches: palette.slice(0, 6) }),
    template: `<div dir="rtl" class="sb-col" style="inline-size: min(320px, 100%)">
      <WColorPicker v-model="color" alpha :swatches="swatches" label="انتخاب رنگ" :labels="{ area: 'اشباع و روشنایی', saturation: 'اشباع', brightness: 'روشنایی', hue: 'فام', alpha: 'شفافیت', hex: 'کد هگز', swatches: 'نمونه‌ها' }" />
      <code dir="ltr">{{ color }}</code>
    </div>`,
  }),
}

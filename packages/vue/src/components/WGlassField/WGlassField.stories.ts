import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { computed, ref } from 'vue'
import WButton from '../WButton/WButton.vue'
import WGlassToolbar from '../WGlassToolbar/WGlassToolbar.vue'
import WGlassField from './WGlassField.vue'

const meta = {
  title: 'Effects/Glass field',
  component: WGlassField,
  args: { label: 'Search', type: 'search', size: 'md', tint: 'light', placeholder: undefined, clearable: true, disabled: false, loading: false },
  argTypes: {
    type: { control: 'select', options: ['text', 'search', 'email', 'url', 'tel', 'password', 'number'] },
    size: { control: 'inline-radio', options: ['sm', 'md'] },
    tint: { control: 'inline-radio', options: ['light', 'dark', 'none'] },
  },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component: [
          'A text field on Liquid Glass, like the iOS 26 search field: a glass capsule with a leading icon, the text, and a clear button while there is text.',
          'Use it for fields that float over content (a search field over a map or photo, in a bottom toolbar); in a form on a plain page, use a text field.',
          '`label` is always a real label (visually hidden unless `showLabel`). A search field clears on Esc and emits `submit` on Enter.',
          'Inside a glass alert it draws a faint fill instead of glass.',
        ].join(' '),
      },
      story: { inline: false, height: '300px' },
    },
  },
} satisfies Meta<typeof WGlassField>
export default meta
type Story = StoryObj<typeof meta>

const scene = (inner: string, themed = true) =>
  `<div class="sb-backdrop ${themed ? 'sb-backdrop--themed' : ''}" style="border-radius: 0; min-block-size: 100vh; align-content: center">${inner}</div>`

export const Playground: Story = {
  render: (args) => ({
    components: { WGlassField },
    setup: () => ({ args, q: ref(''), submitted: ref('') }),
    template: scene(`<div style="inline-size: min(360px, 90vw); display: grid; gap: 12px">
      <WGlassField v-bind="args" v-model="q" @submit="(v) => (submitted = v)" />
      <output aria-live="polite" style="min-block-size: 1.5em; padding-inline: 16px">{{ submitted && 'Searched for “' + submitted + '”' }}</output>
    </div>`),
  }),
}

/**
 * The iOS 26 bottom bar: the search field in its own capsule between two glass buttons, over the
 * page it filters. Dark glass suits dark content in either colour mode.
 */
export const BottomBar: Story = {
  args: { tint: 'dark', label: 'Search photos' },
  render: (args) => ({
    components: { WGlassField, WGlassToolbar, WButton },
    setup: () => {
      const q = ref('')
      const all = ['Beach', 'Mountains', 'City at night', 'Forest', 'Desert', 'Lake', 'Snow', 'Sunset']
      const shown = computed(() => all.filter((p) => p.toLowerCase().includes(q.value.trim().toLowerCase())))
      return { args, q, shown }
    },
    template: `<div class="sb-backdrop" style="border-radius: 0; min-block-size: 100vh; display: block; padding: 24px 16px 96px">
      <ul style="list-style: none; margin: 0; padding: 0; inline-size: 100%; display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); justify-items: stretch; gap: 8px">
        <li v-for="p in shown" :key="p" style="block-size: 120px; border-radius: 16px; display: grid; place-items: end start; padding: 12px; color: white; font: 600 15px var(--wk-font-sans); background: linear-gradient(135deg, rgb(255 255 255 / 0.25), rgb(0 0 0 / 0.35))">{{ p }}</li>
        <li v-if="!shown.length" style="color: white; font: 500 17px var(--wk-font-sans)">No photos match “{{ q }}”.</li>
      </ul>
      <div style="position: fixed; inset-inline: 16px; inset-block-end: 16px; display: flex; gap: 12px; align-items: center">
        <WGlassField v-bind="args" v-model="q" style="flex: 1" />
        <WGlassToolbar label="Actions" tint="dark">
          <WButton variant="text" icon aria-label="Add photo"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M11 13H5v-2h6V5h2v6h6v2h-6v6h-2Z" /></svg></WButton>
        </WGlassToolbar>
      </div>
    </div>`,
  }),
  parameters: { docs: { story: { inline: false, height: '420px' } } },
}

/** States: helper text, an error (announced, `aria-invalid`), loading, disabled, small, and a visible label. */
export const States: Story = {
  render: () => ({
    components: { WGlassField },
    setup: () => ({ email: ref('ana@'), city: ref('Lisbon'), code: ref('') }),
    template: scene(`<div style="inline-size: min(360px, 90vw); display: grid; gap: 20px">
      <WGlassField v-model="email" label="Email" type="email" autocomplete="email" show-label :error="email.includes('.') ? false : 'Enter an address like ana@example.com'" />
      <WGlassField v-model="city" label="City" helper="Used to show local times." show-label />
      <WGlassField model-value="Searching" label="Search" type="search" loading />
      <WGlassField label="Promo code" disabled />
      <WGlassField v-model="code" label="Filter" size="sm" type="search" />
    </div>`),
  }),
  parameters: { docs: { story: { inline: false, height: '520px' } } },
}

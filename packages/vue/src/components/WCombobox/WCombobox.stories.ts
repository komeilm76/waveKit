import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WCombobox from './WCombobox.vue'

const cities = [
  'Amsterdam', 'Athens', 'Barcelona', 'Bergen', 'Berlin', 'Bern', 'Bratislava', 'Brussels', 'Bucharest', 'Budapest',
  'Chemnitz', 'Copenhagen', 'Dresden', 'Dublin', 'Falkenstein', 'Frankfurt', 'Genève', 'Hamburg', 'Heidelberg', 'Helsinki',
  'İstanbul', 'Kraków', 'Leipzig', 'Lisbon', 'Ljubljana', 'London', 'Luxembourg', 'Madrid', 'Malmö', 'München', 'Oslo',
  'Paris', 'Plauen', 'Porto', 'Prague', 'Reykjavík', 'Riga', 'Rome', 'São Paulo', 'Sevilla', 'Stockholm', 'Tallinn',
  'Vienna', 'Vilnius', 'Warsaw', 'Zagreb', 'Zürich',
]

const meta = {
  title: 'Components/Combobox',
  component: WCombobox,
  args: { options: cities, label: 'City', variant: 'filled', allowCustom: false, clearable: true, disabled: false, helper: 'Try “zur”, “sao”, “munch” or “ber”', placeholder: '' },
  argTypes: { variant: { control: 'inline-radio', options: ['filled', 'outlined', 'underlined'] }, size: { control: 'inline-radio', options: ['xs', 'sm', 'md', 'lg', 'xl'] } },
  parameters: {
    docs: {
      description: {
        component:
          'Editable combobox with list autocomplete. Matching is **accent- and case-insensitive and ranked** (exact > prefix > word prefix > substring) with the matched part in bold; the best match is pre-highlighted so Enter accepts it. Esc closes, then cancels the edit; blur commits (or reverts when free text is not allowed). The result count is announced politely. Supports server search (`:filter="false"`, `@search`, `loading`) and virtualises long result lists.',
      },
    },
  },
} satisfies Meta<typeof WCombobox>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WCombobox },
    setup: () => ({ args, v: ref<string | null>(null) }),
    template: `<div style="inline-size: min(340px, 100%)"><WCombobox v-bind="args" v-model="v" /><p>Value: <code>{{ v }}</code></p></div>`,
  }),
}

export const FreeText: Story = { ...Playground, args: { allowCustom: true, label: 'Tag', helper: 'Pick a suggestion or type your own' } }

/** `readonly`: focusable, selectable and submitted; the list never opens, there is no clear button
 * and chips lose their remove buttons. */
export const ReadOnly: Story = {
  render: () => ({
    components: { WCombobox },
    setup: () => ({ cities, one: ref<string | null>('Dresden'), many: ref<string[]>(['Plauen', 'Leipzig']) }),
    template: `<div style="display: grid; gap: 16px; inline-size: min(340px, 100%)">
      <WCombobox v-model="one" :options="cities" label="City" readonly helper="Set by your administrator" />
      <WCombobox v-model="many" :options="cities" label="Cities" multiple readonly />
    </div>`,
  }),
}

export const Multiple: Story = {
  args: { label: 'Cities to visit', multiple: true, helper: 'Backspace or ← moves to the chips; ←/→ walk them, Backspace removes' },
  render: (args) => ({
    components: { WCombobox },
    setup: () => ({ args, v: ref<string[]>(['Falkenstein', 'Plauen']) }),
    template: `<div style="inline-size: min(420px, var(--sb-avail))"><WCombobox v-bind="args" v-model="v" /><p class="sb-label">value: {{ v }}</p></div>`,
  }),
}

export const Tags: Story = {
  ...Multiple,
  args: { label: 'Tags', multiple: true, allowCustom: true, options: ['vue', 'react', 'css', 'a11y', 'motion'], helper: 'Pick suggestions or type your own and press Enter' },
}

export const ServerSearch: Story = {
  render: () => ({
    components: { WCombobox },
    setup() {
      const v = ref<string | null>(null)
      const results = ref<string[]>([])
      const loading = ref(false)
      let seq = 0
      async function search(q: string) {
        const mine = ++seq
        loading.value = true
        await new Promise((r) => setTimeout(r, 600)) // simulated network
        if (mine !== seq) return // drop stale responses
        const n = q.toLowerCase()
        results.value = cities.filter((c) => c.toLowerCase().includes(n)).slice(0, 8)
        loading.value = false
      }
      return { v, results, loading, search }
    },
    template: `<div style="inline-size: min(340px, 100%)">
      <WCombobox v-model="v" :options="results" :filter="false" :loading="loading" label="City (server)" helper="600 ms simulated latency; stale responses are dropped" @search="search" />
    </div>`,
  }),
}

export const TenThousand: Story = {
  ...Playground,
  args: { label: 'Product SKU', helper: '10 000 options, virtualised', options: Array.from({ length: 10000 }, (_, i) => `SKU-${String(i).padStart(5, '0')}`) },
}

/** `glass`: a Liquid Glass field over a busy backdrop; the suggestions open on a matching frosted
 *  panel (light, or `'dark'` with white text). */
export const Glass: Story = {
  args: { glass: true },
  argTypes: { glass: { control: 'inline-radio', options: [false, true, 'dark'] } },
  render: (args) => ({
    components: { WCombobox },
    setup: () => ({ args, v: ref<string | null>(null) }),
    template: `<div class="sb-backdrop sb-backdrop--themed" style="align-content: start"><section aria-label="Glass combobox" style="inline-size: min(340px, 100%); display: grid; gap: 20px">
      <WCombobox v-bind="args" v-model="v" />
      <WCombobox v-bind="args" model-value="Amsterdam" label="Error" error="Choose a served city" />
      <WCombobox v-bind="args" model-value="Amsterdam" label="Disabled" disabled />
    </section></div>`,
  }),
}
export const GlassDark: Story = { ...Glass, name: 'Glass (dark)', args: { ...Glass.args, glass: 'dark' } }

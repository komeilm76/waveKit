import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { computed, ref } from 'vue'
import WAvatar from '../WAvatar/WAvatar.vue'
import WList from '../WList/WList.vue'
import WListItem from '../WListItem/WListItem.vue'
import WSearch from './WSearch.vue'

const cities = [
  'Amsterdam', 'Athens', 'Barcelona', 'Berlin', 'Bern', 'Brussels', 'Chemnitz', 'Copenhagen', 'Dresden', 'Falkenstein',
  'Frankfurt', 'Genève', 'Hamburg', 'Kraków', 'Leipzig', 'Lisbon', 'London', 'Madrid', 'Malmö', 'München', 'Oslo',
  'Paris', 'Plauen', 'Prague', 'Reykjavík', 'Rome', 'São Paulo', 'Stockholm', 'Vienna', 'Zürich',
]

const meta = {
  title: 'Components/Search',
  component: WSearch,
  args: { placeholder: 'Search cities', suggestions: cities, view: 'auto', disabled: false, loading: false, closeOnSubmit: true },
  argTypes: { view: { control: 'inline-radio', options: ['auto', 'docked', 'fullscreen'] } },
  parameters: {
    docs: {
      description: {
        component:
          'M3 search: a pill-shaped bar (a `role="search"` landmark). On medium windows and up the bar is a **docked** combobox whose suggestions drop down attached to it; on compact windows it opens a **full-screen search view** (modal, focus-trapped, back button). ↓/↑ highlight a suggestion while the field keeps focus, Enter submits the text or picks the highlighted suggestion, Esc closes the suggestions and then clears the text. Matching is accent- and case-insensitive with the match in bold; pass `:filter="false"` with `@search` and `loading` for server suggestions. The result count is announced politely.',
      },
    },
  },
} satisfies Meta<typeof WSearch>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WSearch },
    setup: () => {
      const q = ref('')
      const log = ref<string[]>([])
      return { args, q, log }
    },
    template: `<div style="inline-size: min(420px, var(--sb-avail, 100vw)); min-block-size: 420px">
      <WSearch v-bind="args" v-model="q" @submit="log.unshift('submit: ' + $event)" @select="log.unshift('select: ' + $event)" />
      <p>Query: <code>{{ q }}</code></p>
      <ul><li v-for="(l, i) in log.slice(0, 5)" :key="i"><code>{{ l }}</code></li></ul>
    </div>`,
  }),
}

export const WithAvatar: Story = {
  args: { placeholder: 'Search mail' },
  render: (args) => ({
    components: { WSearch, WAvatar },
    setup: () => ({ args, q: ref('') }),
    template: `<div style="inline-size: min(420px, var(--sb-avail, 100vw)); min-block-size: 420px"><WSearch v-bind="args" v-model="q"><template #trailing><WAvatar name="Komeil M" size="sm" /></template></WSearch></div>`,
  }),
}

/** `view="fullscreen"` forces the mobile search view on every window size. */
export const FullScreen: Story = { ...Playground, args: { view: 'fullscreen' } }

/** Server suggestions: `:filter="false"` + debounced `@search` + `loading`. */
export const ServerSuggestions: Story = {
  args: { filter: false, noResultsText: 'No cities found' },
  render: (args) => ({
    components: { WSearch },
    setup: () => {
      const q = ref('')
      const loading = ref(false)
      const results = ref<string[]>([])
      let t: ReturnType<typeof setTimeout> | undefined
      const onSearch = (query: string) => {
        clearTimeout(t)
        if (!query.trim()) return (results.value = [])
        loading.value = true
        t = setTimeout(() => {
          const needle = query.toLowerCase()
          results.value = cities.filter((c) => c.toLowerCase().includes(needle)).slice(0, 6)
          loading.value = false
        }, 600)
      }
      return { args, q, loading, results, onSearch }
    },
    template: `<div style="inline-size: min(420px, var(--sb-avail, 100vw)); min-block-size: 420px"><WSearch v-bind="args" v-model="q" :suggestions="results" :loading="loading" @search="onSearch" /></div>`,
  }),
}

/** The default slot renders under the suggestions — recent searches, or results with `close-on-submit="false"`. */
export const RecentSearches: Story = {
  args: { suggestions: [] },
  render: (args) => ({
    components: { WSearch, WList, WListItem },
    setup: () => {
      const q = ref('')
      const recent = ref(['Falkenstein', 'Plauen', 'Leipzig'])
      const shown = computed(() => recent.value.filter((r) => r.toLowerCase().includes(q.value.toLowerCase())))
      const submit = (v: string) => {
        if (v) recent.value = [v, ...recent.value.filter((r) => r !== v)].slice(0, 5)
      }
      return { args, q, shown, submit }
    },
    template: `<div style="inline-size: min(420px, var(--sb-avail, 100vw)); min-block-size: 420px">
      <WSearch v-bind="args" v-model="q" @submit="submit">
        <template #default="{ close }">
          <WList v-if="shown.length" aria-label="Recent searches">
            <WListItem v-for="r in shown" :key="r" :headline="r" interactive @click="q = r; submit(r); close()" />
          </WList>
        </template>
      </WSearch>
    </div>`,
  }),
}

/**
 * **Liquid Glass** (`glass`, or the site-wide setting): the docked bar is a glass capsule (iOS 26's
 * search field); the suggestions float under it on a frosted panel. The full-screen view on compact
 * windows stays opaque.
 */
export const Glass: Story = {
  args: { glass: true },
  argTypes: { glass: { control: 'inline-radio', options: [false, true, 'dark'] } },
  render: (args) => ({
    components: { WSearch },
    setup: () => ({ args, q: ref(''), cities: ['Amsterdam', 'Barcelona', 'Berlin', 'Lisbon', 'London', 'Paris', 'Prague', 'Vienna'] }),
    template: `<div class="sb-backdrop sb-backdrop--themed" style="align-content: start">
      <WSearch v-bind="args" v-model="q" view="docked" label="Search cities" placeholder="Search cities" :suggestions="cities" />
      <WSearch v-bind="args" model-value="ams" view="docked" label="Disabled" disabled style="margin-block-start: 16px" />
    </div>`,
  }),
}

import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WButton from '../WButton/WButton.vue'
import WChip from '../WChip/WChip.vue'
import WImg from '../WImg/WImg.vue'
import WSlideGroup from './WSlideGroup.vue'
import WSlideGroupItem from './WSlideGroupItem.vue'

const categories = ['All', 'Music', 'Podcasts', 'Live', 'Gaming', 'News', 'Comedy', 'Sports', 'Cooking', 'Travel', 'Science', 'History', 'Design', 'Fashion', 'Nature']
const art = (hue: number) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200" viewBox="0 0 320 200"><rect width="320" height="200" fill="hsl(${hue} 70% 72%)"/><circle cx="230" cy="60" r="24" fill="hsl(${(hue + 180) % 360} 90% 92%)"/><path d="M0 200 L90 90 L160 160 L230 110 L320 200Z" fill="hsl(${hue} 45% 32%)"/></svg>`)}`
const places = ['Lisbon', 'Kyoto', 'Oaxaca', 'Reykjavík', 'Marrakesh', 'Hobart', 'Tbilisi', 'Valparaíso', 'Hanoi', 'Bergen'].map((name, i) => ({ name, src: art((i * 36) % 360) }))

const meta = {
  title: 'Components/Slide Group',
  component: WSlideGroup,
  args: { showArrows: 'auto', centerActive: false, multiple: false, mandatory: false, direction: 'horizontal', gap: 8, label: 'Categories' },
  argTypes: {
    showArrows: { control: 'inline-radio', options: ['auto', 'always', 'never'] },
    direction: { control: 'inline-radio', options: ['horizontal', 'vertical'] },
    mandatory: { control: 'inline-radio', options: [false, true, 'force'] },
  },
  parameters: {
    docs: {
      description: {
        component:
          'A row (or column) of items that scrolls when it does not fit. Native scrolling with a fade on the edge that has more; arrows page by whole items (pointer devices); focus brings items into view. Optional selection through WSlideGroupItem: `v-model`, `multiple`, `mandatory`, `max`, `centerActive`.',
      },
    },
  },
} satisfies Meta<typeof WSlideGroup>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WSlideGroup, WSlideGroupItem, WChip },
    setup: () => ({ args, categories, value: ref<string | string[] | null>('All') }),
    template: `<div style="max-width: 640px">
      <WSlideGroup v-bind="args" v-model="value">
        <WSlideGroupItem v-for="c in categories" :key="c" :value="c" v-slot="{ selected, select }">
          <WChip variant="filter" :label="c" :selected="selected" @update:selected="select" />
        </WSlideGroupItem>
      </WSlideGroup>
      <p style="font: var(--wk-type-body-md-size) / 1.5 var(--wk-font-sans)">Selected: {{ value ?? 'none' }}</p>
    </div>`,
  }),
}

/** Plain content, no selection: the group only scrolls and pages. */
export const Cards: Story = {
  render: () => ({
    components: { WSlideGroup, WImg },
    setup: () => ({ places }),
    template: `<WSlideGroup label="Destinations" :gap="12" style="max-width: 720px">
      <a v-for="p in places" :key="p.name" href="#" style="display: block; inline-size: 168px; color: inherit; text-decoration: none; font-family: var(--wk-font-sans)" @click.prevent>
        <WImg :src="p.src" alt="" aspect-ratio="16/10" rounded="md" />
        <span style="display: block; padding: 6px 2px; font-size: var(--wk-type-title-sm-size)">{{ p.name }}</span>
      </a>
    </WSlideGroup>`,
  }),
}

/** Up to three; the selected item is centred. */
export const MultipleCentered: Story = {
  render: () => ({
    components: { WSlideGroup, WSlideGroupItem, WButton },
    setup: () => ({ categories, value: ref<string[]>(['Science']) }),
    template: `<div style="max-width: 560px">
      <WSlideGroup v-model="value" multiple :max="3" center-active label="Interests (up to 3)">
        <WSlideGroupItem v-for="c in categories" :key="c" :value="c" v-slot="{ selected, toggle }">
          <WButton :variant="selected ? 'filled' : 'outlined'" :aria-pressed="selected" @click="toggle">{{ c }}</WButton>
        </WSlideGroupItem>
      </WSlideGroup>
      <p style="font: var(--wk-type-body-md-size) / 1.5 var(--wk-font-sans)">{{ value.join(', ') || 'none' }}</p>
    </div>`,
  }),
}

export const Vertical: Story = {
  render: () => ({
    components: { WSlideGroup, WSlideGroupItem, WChip },
    setup: () => ({ categories, value: ref('Travel') }),
    template: `<div style="block-size: 300px; inline-size: 180px">
      <WSlideGroup v-model="value" direction="vertical" mandatory show-arrows="always" label="Categories">
        <WSlideGroupItem v-for="c in categories" :key="c" :value="c" v-slot="{ selected, select }">
          <WChip variant="filter" :label="c" :selected="selected" @update:selected="select" />
        </WSlideGroupItem>
      </WSlideGroup>
    </div>`,
  }),
}

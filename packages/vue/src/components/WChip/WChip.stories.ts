import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WChipGroup from '../WChipGroup/WChipGroup.vue'
import WTransition from '../WTransition/WTransition.vue'
import { iconSvg, icons } from '../../stories/icons.ts'
import WChip from './WChip.vue'

const meta = {
  title: 'Components/Chip',
  component: WChip,
  args: { label: 'Add to calendar', variant: 'assist', elevated: false, disabled: false, size: 'md' },
  argTypes: {
    variant: { control: 'inline-radio', options: ['assist', 'filter', 'input', 'suggestion'] },
    size: { control: 'inline-radio', options: ['xs', 'sm', 'md', 'lg', 'xl'] },
    color: { control: 'select', options: [undefined, 'primary', 'secondary', 'tertiary', 'error', 'success', 'warning'] },
  },
  parameters: {
    docs: {
      description: {
        component:
          'Assist, filter, input and suggestion chips. Filter chips are toggle buttons (`aria-pressed`); the check mark grows in and the label **slides** over instead of jumping. Input chips remove with their × or Backspace/Delete. Five sizes (`xs`–`xl`: 24–48 px, `md` is M3\'s 32 px; a group can set the size for all its chips), always with a 48 px touch target, and an optional `color` for tags and statuses. In a `WChipGroup` they share one v-model and, on phones, sit on one swipeable line with scroll-snap and edge fades.',
      },
    },
  },
} satisfies Meta<typeof WChip>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {}

export const FilterGroup: Story = {
  render: () => ({
    components: { WChip, WChipGroup },
    setup: () => ({ v: ref<string[]>(['vegan']), tags: ['Vegetarian', 'Vegan', 'Gluten-free', 'Nut-free', 'Halal', 'Kosher', 'Low-carb', 'Spicy'] }),
    template: `<div class="sb-col" style="max-inline-size: var(--sb-avail)">
      <WChipGroup v-model="v" multiple label="Dietary filters">
        <WChip v-for="t in tags" :key="t" variant="filter" :value="t.toLowerCase()" :label="t" />
      </WChipGroup>
      <p>Selected: <code>{{ v }}</code></p>
    </div>`,
  }),
}

export const InputChips: Story = {
  render: () => ({
    components: { WChip, WTransition },
    setup: () => ({ people: ref(['ada@example.com', 'grace@example.com', 'linus@example.com']) }),
    // A transition group as the container: removed chips scale out, neighbours glide (FLIP).
    template: `<WTransition group name="scale" tag="div" class="wk-chip-group wk-chip-group--wrap" role="group" aria-label="Recipients">
      <WChip v-for="p in people" :key="p" variant="input" :label="p" @remove="people = people.filter((x) => x !== p)" />
    </WTransition>`,
  }),
}

export const Suggestions: Story = {
  render: () => ({
    components: { WChip, WChipGroup },
    template: `<WChipGroup label="Suggested replies"><WChip variant="suggestion" label="Sounds good!" /><WChip variant="suggestion" label="On my way" /><WChip variant="suggestion" label="Can we talk later?" /></WChipGroup>`,
  }),
}

/** `layout="scroll"` — the single-line row phones use by default (`auto`), forced here at every width. */
export const ScrollRow: Story = {
  render: () => ({
    components: { WChip, WChipGroup },
    setup: () => ({ v: ref<string[]>([]), tags: ['Today', 'This week', 'Free entry', 'Outdoors', 'Family', 'Accessible', 'Late night', 'Live music'] }),
    template: `<div class="sb-col" style="inline-size: min(360px, var(--sb-avail))">
      <WChipGroup v-model="v" multiple layout="scroll" label="Event filters">
        <WChip v-for="t in tags" :key="t" variant="filter" :value="t" :label="t" />
      </WChipGroup>
      <p>Selected: <code>{{ v }}</code></p>
    </div>`,
  }),
}


/** `layout="wrap"` — chips wrap onto several lines at every width (phones too), e.g. for a settings sheet. */
export const WrapAlways: Story = {
  render: () => ({
    components: { WChip, WChipGroup },
    setup: () => ({ v: ref<string[]>(['Outdoors']), tags: ['Today', 'This week', 'Free entry', 'Outdoors', 'Family', 'Accessible', 'Late night', 'Live music'] }),
    template: `<div class="sb-col" style="inline-size: min(360px, var(--sb-avail))">
      <WChipGroup v-model="v" multiple layout="wrap" label="Event filters">
        <WChip v-for="t in tags" :key="t" variant="filter" :value="t" :label="t" />
      </WChipGroup>
      <p>Selected: <code>{{ v }}</code></p>
    </div>`,
  }),
}

const sizes = ['xs', 'sm', 'md', 'lg', 'xl'] as const
const avatar = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="#7c4dff"/><text x="20" y="26" font-family="sans-serif" font-size="16" fill="#fff" text-anchor="middle">AL</text></svg>')}`

/** Every variant in every size. Icons, the avatar, padding and the label scale; the touch target stays 48 px. */
export const Sizes: Story = {
  render: () => ({
    components: { WChip },
    setup: () => ({ sizes, avatar, add: iconSvg(icons.add), on: ref(true) }),
    template: `<div class="sb-col">
      <div v-for="s in sizes" :key="s" class="sb-row" style="align-items: center">
        <code style="inline-size: 2em">{{ s }}</code>
        <WChip :size="s" label="Assist"><template #leading><span v-html="add" /></template></WChip>
        <WChip :size="s" variant="filter" v-model:selected="on" label="Filter" />
        <WChip :size="s" variant="filter" label="Filter" />
        <WChip :size="s" variant="input" label="Ada Lovelace"><template #leading><img :src="avatar" alt="" /></template></WChip>
        <WChip :size="s" variant="suggestion" elevated label="Suggestion" />
      </div>
    </div>`,
  }),
}

/** `color` for tags and statuses: a tint with readable on-container text; unselected filter chips are outlined in the colour and selected ones take its solid container. */
export const Colors: Story = {
  render: () => ({
    components: { WChip, WChipGroup },
    setup: () => ({ colors: ['primary', 'secondary', 'tertiary', 'error', 'success', 'warning'], picked: ref<string[]>(['success']) }),
    template: `<div class="sb-col">
      <div class="sb-row"><WChip v-for="c in colors" :key="c" :color="c" :label="c" /></div>
      <WChipGroup v-model="picked" multiple label="Status filter">
        <WChip v-for="c in colors" :key="c" variant="filter" :color="c" :value="c" :label="c" />
      </WChipGroup>
      <div class="sb-row"><WChip v-for="c in colors" :key="c" :color="c" elevated :label="c" /></div>
    </div>`,
  }),
}

/** A filter chip with its own leading icon keeps it while unselected and shows the check in its place when selected. */
export const FilterWithIcon: Story = {
  render: () => ({
    components: { WChip, WChipGroup },
    setup: () => ({ v: ref<string[]>(['mail']), mail: iconSvg(icons.mail), heart: iconSvg(icons.heart) }),
    template: `<WChipGroup v-model="v" multiple label="Show" size="lg">
      <WChip variant="filter" value="mail" label="Mail"><template #leading><span v-html="mail" /></template></WChip>
      <WChip variant="filter" value="fav" label="Favourites"><template #leading><span v-html="heart" /></template></WChip>
      <WChip variant="filter" value="plain" label="No icon" />
    </WChipGroup>`,
  }),
}

/**
 * **Liquid Glass** (`glass`, the chip group's `glass`, or the site-wide setting): thin clear glass,
 * the chip's shape kept. Selected chips are tinted glass (the selected container, see-through);
 * coloured chips carry a light tint of their colour, and an unselected coloured filter chip keeps
 * its coloured outline. Disabled stays glass, untinted. A scrolling row of glass chips drops its
 * edge fade (a mask would hide the page from the glass). `glass="dark"` carries white over photos.
 */
export const Glass: Story = {
  args: { glass: true },
  argTypes: { glass: { control: 'inline-radio', options: [true, 'dark'] } },
  render: (args) => ({
    components: { WChip, WChipGroup },
    setup: () => ({
      args,
      sizes,
      avatar,
      add: iconSvg(icons.add),
      mail: iconSvg(icons.mail),
      amenities: ref<string[]>(['wifi', 'pool']),
      status: ref<string[]>(['success']),
      people: ref(['ada@example.com', 'grace@example.com']),
      events: ref<string[]>(['Outdoors']),
      colors: ['primary', 'secondary', 'tertiary', 'error', 'success', 'warning'] as const,
    }),
    template: `<section aria-label="Glass chips" :class="['sb-backdrop', args.glass === 'dark' ? '' : 'sb-backdrop--themed']"><div class="sb-col" style="gap: 18px; inline-size: min(600px, 100%)">
      <WChipGroup v-model="amenities" multiple layout="wrap" label="Amenities" :glass="args.glass">
        <WChip variant="filter" value="wifi" label="Wi-Fi" />
        <WChip variant="filter" value="pool" label="Pool" />
        <WChip variant="filter" value="parking" label="Parking" />
        <WChip variant="filter" value="mail" label="Mail room"><template #leading><span v-html="mail" /></template></WChip>
        <WChip variant="filter" value="pets" label="Pets" disabled />
      </WChipGroup>
      <div class="sb-row">
        <WChip :glass="args.glass" label="Add to calendar"><template #leading><span v-html="add" /></template></WChip>
        <WChip :glass="args.glass" variant="suggestion" label="On my way" />
        <WChip :glass="args.glass" elevated label="Elevated" />
        <WChip :glass="args.glass" label="Disabled" disabled />
        <WChip v-for="p in people" :key="p" :glass="args.glass" variant="input" :label="p" @remove="people = people.filter((x) => x !== p)" />
        <WChip :glass="args.glass" variant="input" label="Ada Lovelace"><template #leading><img :src="avatar" alt="" /></template></WChip>
      </div>
      <div class="sb-row"><WChip v-for="c in colors" :key="c" :glass="args.glass" :color="c" :label="c" /></div>
      <WChipGroup v-model="status" multiple layout="wrap" label="Status filter" :glass="args.glass">
        <WChip v-for="c in colors" :key="c" variant="filter" :color="c" :value="c" :label="c" />
      </WChipGroup>
      <div class="sb-row" style="align-items: center">
        <WChip v-for="s in sizes" :key="s" :size="s" :glass="args.glass" variant="filter" :selected="s === 'md' || s === 'xl'" :label="'Size ' + s" />
      </div>
      <WChipGroup v-model="events" multiple layout="scroll" label="Event filters" :glass="args.glass" style="inline-size: min(360px, 100%)">
        <WChip v-for="t in ['Today', 'This week', 'Free entry', 'Outdoors', 'Family', 'Accessible', 'Late night']" :key="t" variant="filter" :value="t" :label="t" />
      </WChipGroup>
    </div></section>`,
  }),
}

/** Dark glass: white text over the photo; selected and coloured chips keep their tints. */
export const GlassDark: Story = { ...Glass, name: 'Glass (dark)', args: { glass: 'dark' } }

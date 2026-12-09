import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WChipGroup from '../WChipGroup/WChipGroup.vue'
import WTransition from '../WTransition/WTransition.vue'
import WChip from './WChip.vue'

const meta = {
  title: 'Components/Chip',
  component: WChip,
  args: { label: 'Add to calendar', variant: 'assist', elevated: false, disabled: false },
  argTypes: { variant: { control: 'inline-radio', options: ['assist', 'filter', 'input', 'suggestion'] } },
  parameters: {
    docs: {
      description: {
        component:
          'Assist, filter, input and suggestion chips. Filter chips are toggle buttons (`aria-pressed`); the check mark grows in and the label **slides** over instead of jumping. Input chips remove with their × or Backspace/Delete. 32 px visual, 48 px touch target. In a `WChipGroup` they share one v-model and, on phones, sit on one swipeable line with scroll-snap and edge fades.',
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

/** \`layout="scroll"\` — the single-line row phones use by default (\`auto\`), forced here at every width. */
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


/** \`layout="wrap"\` — chips wrap onto several lines at every width (phones too), e.g. for a settings sheet. */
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

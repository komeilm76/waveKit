import type { Meta, StoryObj } from '@storybook/vue3-vite'
import WButton from '../components/WButton/WButton.vue'
import WChip from '../components/WChip/WChip.vue'
import WList from '../components/WList/WList.vue'
import WListItem from '../components/WListItem/WListItem.vue'
import WPagination from '../components/WPagination/WPagination.vue'
import WTabs from '../components/WTabs/WTabs.vue'
import WTextField from '../components/WTextField/WTextField.vue'

const meta = { title: 'Foundations/Density', parameters: { layout: 'padded' } } satisfies Meta
export default meta

const icons = { WButton, WChip, WList, WListItem, WPagination, WTabs, WTextField }

/**
 * **The density axis.** One vocabulary (`default` → `comfortable` → `compact`), one token set
 * (`--wk-density-height/padding/gap/row`), cascading from any `[data-density]` ancestor — nothing
 * here passes a per-component prop: every control in a column inherits the column's attribute.
 * The deltas compose at full strength on coarse ladders (buttons, fields, rows, the pager) and at
 * half strength on fine-grained ones (chips 24–48 px, tabs 32–48), so compact `md` lands on the
 * next rung down — a compact md chip *is* the xs chip — instead of collapsing below the smallest
 * size. Every composition is floored and the 48 px touch targets survive (insets, not size).
 */
export const Ladder: StoryObj = {
  render: () => ({
    components: { ...icons },
    setup() {
      const levels = [
        { key: 'default', note: 'the roomiest (Material: default is largest)', attr: undefined },
        { key: 'comfortable', note: '−8 px height · −4 px padding', attr: 'comfortable' },
        { key: 'compact', note: '−16 · −8; chips/tabs at half strength', attr: 'compact' },
      ] as const
      const tabs = [
        { value: 'one', label: 'One' },
        { value: 'two', label: 'Two' },
        { value: 'three', label: 'Three' },
      ]
      return { levels, tabs }
    },
    template: `<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 24px">
      <section v-for="l in levels" :key="l.key" :data-density="l.attr" style="display: grid; gap: 16px; align-content: start">
        <p class="sb-label" style="margin: 0">{{ l.key }} — {{ l.note }}</p>
        <div class="sb-row">
          <WButton>Filled</WButton>
          <WButton variant="text">Text</WButton>
          <WButton variant="outlined" icon aria-label="Settings" />
        </div>
        <div class="sb-row">
          <WChip label="Assist" />
          <WChip variant="filter" label="Filter" :selected="true" />
          <WChip variant="input" label="jane@doe.com" />
        </div>
        <WTabs :items="tabs" size="md" />
        <WList :dividers="true">
          <WListItem headline="Inbox" supporting="12 unread" />
          <WListItem headline="Archive" />
        </WList>
        <WTextField label="Email" helper="The field family composes at full strength" />
        <WPagination :page-count="5" :aria-label="'Example pager (' + l.key + ')'" />
      </section>
    </div>`,
  }),
}

/**
 * **Per component.** The same axis as a prop, for the two patterns: a component setting its own
 * density against the context (the `comfortable` chip inside a `compact` group keeps its bulk),
 * and a container cascading to children that don't set their own (the group, like WList).
 */
export const PerComponent: StoryObj = {
  render: () => ({
    components: { WChip, WList, WListItem },
    setup() {
      return {
        chips: [
          { value: 'ssl', label: 'SSL' },
          { value: 'http', label: 'HTTP' },
        ],
      }
    },
    template: `<div style="display: grid; gap: 24px">
      <div class="sb-row" data-density="compact" style="align-items: center">
        <WChip label="Inherits compact" />
        <WChip label="Own comfortable" density="comfortable" />
        <WChip label="Own compact" density="compact" />
      </div>
      <WList :density="'compact'" :dividers="true">
        <WListItem headline="Cascaded compact row" supporting="The list sets density; items without their own follow" />
        <WListItem headline="Own comfortable row" density="comfortable" />
      </WList>
    </div>`,
  }),
}

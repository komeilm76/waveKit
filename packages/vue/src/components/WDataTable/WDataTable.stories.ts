import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref, type DefineComponent } from 'vue'
import type { DataTableColumn } from './types.ts'
import WButton from '../WButton/WButton.vue'
import Table from './WDataTable.vue'

/** Generic SFCs don't fit Storybook's component typing; the stories use it untyped. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const WDataTable = Table as unknown as DefineComponent<any>

interface Person {
  id: number
  name: string
  city: string
  role: string
  joined: string
  salary: number
}
const cities = ['Zürich', 'Berlin', 'Tehran', 'Kyoto', 'São Paulo', 'Lagos', 'Toronto', 'Århus']
const roles = ['Designer', 'Engineer', 'Researcher', 'Manager', 'Writer']
const names = ['Ada', 'Grace', 'Alan', 'Maryam', 'Linus', 'Hedy', 'Kenji', 'Chioma', 'Søren', 'Lucía', 'Omar', 'Mei']
export const people: Person[] = Array.from({ length: 64 }, (_, i) => ({
  id: i + 1,
  name: `${names[i % names.length]} ${String.fromCharCode(65 + ((i * 7) % 26))}.`,
  city: cities[(i * 5) % cities.length]!,
  role: roles[(i * 3) % roles.length]!,
  joined: `20${String(10 + (i % 16)).padStart(2, '0')}-${String(1 + (i % 12)).padStart(2, '0')}-${String(1 + ((i * 3) % 28)).padStart(2, '0')}`,
  salary: 42000 + ((i * 7919) % 90000),
}))
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })
const columns: DataTableColumn<Person>[] = [
  { key: 'name', title: 'Name', sortable: true, primary: true },
  { key: 'role', title: 'Role', sortable: true },
  { key: 'city', title: 'City', sortable: true },
  { key: 'joined', title: 'Joined', sortable: true, format: (v) => new Date(`${v}T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', dateStyle: 'medium' }) },
  { key: 'salary', title: 'Salary', sortable: true, align: 'end', format: (v) => money.format(v as number) },
]

const meta = {
  title: 'Data/Data Table',
  component: WDataTable,
  args: { columns, rows: people, caption: 'Team members', selectable: true, searchable: true, pageSize: 10, density: 'comfortable', cardMode: 'auto', loading: false, grid: false },
  argTypes: {
    density: { control: 'inline-radio', options: ['comfortable', 'compact'] },
    cardMode: { control: 'inline-radio', options: ['auto', 'always', 'never'] },
  },
  parameters: {
    docs: {
      description: {
        component:
          'Semantic `<table>` with `aria-sort`, natural locale-aware sorting (**Shift+click** for multi-sort), accent-insensitive search ("zurich" → Zürich), tri-state page selection with Shift-range, pagination or **virtual scrolling**, skeleton loading, and server mode. On phones each row becomes a **card** with a "Sort by" control — no sideways scrolling on touch. `grid` turns the table into a WAI-ARIA **data grid**: one tab stop, arrow keys between cells, Enter activates the row (`row-activate`), Space selects it.',
      },
    },
  },
} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WDataTable },
    setup: () => ({ args, selected: ref<number[]>([]) }),
    template: `<div><WDataTable v-bind="args" v-model:selected="selected" /><p>Selected ids: {{ selected.join(', ') || 'none' }}</p></div>`,
  }),
}
export const Cards: Story = { ...Playground, args: { cardMode: 'always' } }
export const Loading: Story = { ...Playground, args: { loading: true } }
export const Empty: Story = { ...Playground, args: { rows: [] } }

const many: Person[] = Array.from({ length: 5000 }, (_, i) => ({ ...people[i % people.length]!, id: i + 1, name: `${people[i % people.length]!.name} #${i + 1}` }))
export const Virtual10k: Story = {
  name: 'Virtual (5,000 rows)',
  render: () => ({
    components: { WDataTable },
    setup: () => ({ columns, many }),
    template: `<div style="max-inline-size: var(--sb-avail)"><WDataTable :columns="columns" :rows="many" caption="5,000 rows, virtualised" virtual height="480px" density="compact" :row-height="40" card-mode="never" searchable /></div>`,
  }),
}

export const CustomCell: Story = {
  render: () => ({
    components: { WDataTable },
    setup: () => ({ columns, people: people.slice(0, 8) }),
    template: `
      <WDataTable :columns="columns" :rows="people" caption="Custom cells" :page-size="0">
        <template #cell-role="{ value }">
          <span style="padding: 2px 10px; border-radius: 999px; background: var(--wk-color-secondary-container); color: var(--wk-color-on-secondary-container)">{{ value }}</span>
        </template>
      </WDataTable>`,
  }),
}

/**
 * `grid`: one tab stop for the table. Arrow keys move between cells (← / → mirrored in RTL), Home / End
 * to the row's ends, Ctrl+Home / End to the corners, PageUp / PageDown by a screenful. Enter on a cell
 * activates its row (`row-activate`, also fired by a click) and Space selects it (Shift: a range). The
 * sort buttons, checkboxes and the name links are focused directly; the "Actions" cell has two
 * buttons, so the cell takes focus — Enter or F2 go in, Esc comes back.
 */
export const KeyboardGrid: Story = {
  name: 'Keyboard grid',
  render: () => ({
    components: { WDataTable, WButton },
    setup: () => {
      const activated = ref('nothing yet')
      const selected = ref<number[]>([])
      const gridColumns: DataTableColumn<Person>[] = [...columns.slice(0, 3), { key: 'actions', title: 'Actions', hideInCard: true }]
      return { gridColumns, rows: people.slice(0, 8), activated, selected }
    },
    template: `<div style="display: grid; gap: 12px; max-inline-size: var(--sb-avail)">
      <WDataTable :columns="gridColumns" :rows="rows" caption="Team members (keyboard grid)" grid selectable :page-size="0" card-mode="never"
        v-model:selected="selected" @row-activate="(row, e) => (activated = row.name + ' (' + e.type + ')')">
        <template #cell-name="{ row }"><a :href="'#person-' + row.id">{{ row.name }}</a></template>
        <template #cell-actions="{ row }">
          <span style="display: inline-flex; gap: 4px">
            <WButton variant="text" size="xs" @click.stop="activated = 'edit ' + row.name">Edit</WButton>
            <WButton variant="text" size="xs" @click.stop="activated = 'archive ' + row.name">Archive</WButton>
          </span>
        </template>
      </WDataTable>
      <p>Activated: <strong>{{ activated }}</strong> · Selected ids: {{ selected.join(', ') || 'none' }}</p>
    </div>`,
  }),
}

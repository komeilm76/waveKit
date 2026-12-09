import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref, type DefineComponent } from 'vue'
import Tree, { type TreeNode } from './WTreeView.vue'

// Generic SFC: erase the type parameter for Storybook's component typing.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const WTreeView = Tree as unknown as DefineComponent<any>

const files: TreeNode[] = [
  { id: 'src', title: 'src', children: [
    { id: 'components', title: 'components', children: [{ id: 'btn', title: 'WButton.vue' }, { id: 'tree', title: 'WTreeView.vue' }] },
    { id: 'main', title: 'main.ts' },
  ] },
  { id: 'docs', title: 'docs', children: [{ id: 'readme', title: 'README.md' }, { id: 'roadmap', title: 'ROADMAP.md', disabled: true }] },
  { id: 'pkg', title: 'package.json' },
]
const meta = {
  title: 'Components/Tree View',
  component: WTreeView,
  parameters: { docs: { description: { component: 'A WAI-ARIA tree with levels, set sizes, a roving tab stop, arrow keys (mirrored in RTL), Home/End, `*` and type-ahead. Supports single or multiple selection (`v-model:selected`), `v-model:opened` and lazy children through `load`.' } } },
} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

export const Files: Story = {
  render: () => ({
    components: { WTreeView },
    setup: () => ({ files, opened: ref(['src']), selected: ref<Array<string | number>>([]) }),
    template: `<div style="max-inline-size: 360px"><WTreeView v-model:opened="opened" v-model:selected="selected" :items="files" selectable="single" label="Project files" /><p style="font: 13px var(--wk-font-sans)">Selected: {{ selected.join(', ') || '—' }}</p></div>`,
  }),
}

export const MultipleSelection: Story = {
  render: () => ({
    components: { WTreeView },
    setup: () => ({ files, selected: ref<Array<string | number>>(['main']) }),
    template: `<div style="max-inline-size: 360px"><WTreeView v-model:selected="selected" :items="files" selectable="multiple" label="Files to commit" :opened="['src', 'components', 'docs']" /></div>`,
  }),
}

export const LazyLoading: Story = {
  render: () => ({
    components: { WTreeView },
    setup() {
      const items = ref<TreeNode[]>([{ id: 'remote', title: 'Remote folder', children: [] }])
      const load = (node: TreeNode) =>
        new Promise<void>((r) =>
          setTimeout(() => {
            node.children!.push({ id: `${node.id}-a`, title: 'Loaded file A' }, { id: `${node.id}-b`, title: 'Loaded folder', children: [] })
            r()
          }, 700),
        )
      return { items, load }
    },
    template: `<div style="max-inline-size: 360px"><WTreeView :items="items" :load="load" label="Remote files" /></div>`,
  }),
}

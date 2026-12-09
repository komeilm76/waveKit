import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { computed, ref, type DefineComponent } from 'vue'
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
  parameters: {
    docs: {
      description: {
        component:
          'A WAI-ARIA tree with levels, set sizes, a roving tab stop, arrow keys (mirrored in RTL), Home/End, `*` and type-ahead. Selection (`single`/`multiple`) with `select-strategy` `independent`, `leaf`, `classic` (cascading tri-state checkboxes) or `trunk`; separate activation (`activatable`, `v-model:activated`); search with highlighting; indent guides (`lines`); single-open (accordion) mode; any data shape via `item-value`/`item-title`/`item-children`/`item-disabled`; lazy children with error + retry.',
      },
    },
  },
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

const icon = (d: string) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="${d}"/></svg>`
const folderIcon = icon('M4 20q-.83 0-1.41-.59T2 18V6q0-.83.59-1.41T4 4h6l2 2h8q.83 0 1.41.59T22 8v10q0 .83-.59 1.41T20 20Z')
const fileIcon = icon('M6 22q-.83 0-1.41-.59T4 20V4q0-.83.59-1.41T6 2h8l6 6v12q0 .83-.59 1.41T18 22Zm7-13h5l-5-5Z')

export const CascadingCheckboxes: Story = {
  name: 'Cascading checkboxes (classic / trunk)',
  render: () => ({
    components: { WTreeView },
    setup: () => {
      const perms: TreeNode[] = [
        { id: 'content', title: 'Content', children: [
          { id: 'posts', title: 'Posts', children: [{ id: 'posts.read', title: 'Read' }, { id: 'posts.write', title: 'Write' }, { id: 'posts.delete', title: 'Delete' }] },
          { id: 'media', title: 'Media', children: [{ id: 'media.upload', title: 'Upload' }, { id: 'media.purge', title: 'Purge (owner only)', disabled: true }] },
        ] },
        { id: 'billing', title: 'Billing', children: [{ id: 'billing.view', title: 'View invoices' }, { id: 'billing.pay', title: 'Pay' }] },
      ]
      const strategy = ref<'classic' | 'trunk'>('classic')
      return { perms, strategy, selected: ref<Array<string | number>>(['posts.read', 'billing.view']), opened: ref(['content', 'posts', 'media', 'billing']) }
    },
    template: `<div style="max-inline-size: 380px; display: grid; gap: 12px">
      <label style="font: 13px var(--wk-font-sans)">Strategy:
        <select v-model="strategy"><option>classic</option><option>trunk</option></select></label>
      <WTreeView v-model:selected="selected" v-model:opened="opened" :items="perms" selectable="multiple" :select-strategy="strategy" label="Permissions" lines />
      <p style="margin: 0; font: 13px var(--wk-font-sans)">Model: <code>{{ JSON.stringify(selected) }}</code></p>
    </div>`,
  }),
}

export const SearchAndHighlight: Story = {
  name: 'Search',
  render: () => ({
    components: { WTreeView },
    setup: () => ({ files, q: ref('vue') }),
    template: `<div style="max-inline-size: 360px; display: grid; gap: 12px">
      <input v-model="q" placeholder="Filter files…" aria-label="Filter files" style="font: 15px var(--wk-font-sans); padding: 8px 12px; border-radius: 8px; border: 1px solid var(--wk-color-outline)" />
      <WTreeView :items="files" :search="q" label="Project files" no-data-text="No files match" />
    </div>`,
  }),
}

export const NavigationTree: Story = {
  name: 'Activatable navigation (icons, lines)',
  render: () => ({
    components: { WTreeView },
    setup: () => ({ files, folderIcon, fileIcon, active: ref<string | number | null>('btn'), opened: ref(['src', 'components']) }),
    template: `<div style="max-inline-size: 360px">
      <WTreeView v-model:activated="active" v-model:opened="opened" :items="files" activatable lines label="Explorer">
        <template #prepend="{ leaf }"><span v-html="leaf ? fileIcon : folderIcon" /></template>
      </WTreeView>
      <p style="font: 13px var(--wk-font-sans)">Open file: <strong>{{ active ?? '—' }}</strong></p>
    </div>`,
  }),
}

export const Accordion: Story = {
  name: 'Single-open (accordion)',
  render: () => ({
    components: { WTreeView },
    setup: () => ({ files }),
    template: `<div style="max-inline-size: 360px"><WTreeView :items="files" open-strategy="single" label="Accordion tree" /></div>`,
  }),
}

export const CustomDataShape: Story = {
  name: 'Any data shape (item-* mapping)',
  render: () => ({
    components: { WTreeView },
    setup: () => {
      type Unit = { code: string; name: string; units?: Unit[]; closed?: boolean }
      const org: Unit[] = [{ code: 'hq', name: 'Headquarters', units: [{ code: 'eng', name: 'Engineering', units: [{ code: 'web', name: 'Web' }, { code: 'ml', name: 'ML' }] }, { code: 'ops', name: 'Operations (closed)', closed: true }] }]
      const title = (u: Unit) => `${u.name} · ${u.code.toUpperCase()}`
      return { org, title, selected: ref<string[]>([]) }
    },
    template: `<div style="max-inline-size: 380px">
      <WTreeView v-model:selected="selected" :items="org" item-value="code" :item-title="title" item-children="units" item-disabled="closed" selectable="single" :opened="['hq', 'eng']" label="Organisation" />
      <p style="font: 13px var(--wk-font-sans)">Selected: {{ selected.join(', ') || '—' }}</p>
    </div>`,
  }),
}

export const LazyWithErrors: Story = {
  name: 'Lazy loading with errors + retry',
  render: () => ({
    components: { WTreeView },
    setup() {
      let attempts = 0
      const items = ref<TreeNode[]>([{ id: 'flaky', title: 'Flaky server (fails first)', children: [] }, { id: 'ok', title: 'Healthy server', children: [] }])
      const log = ref('')
      const load = (node: TreeNode) =>
        new Promise<void>((resolve, reject) =>
          setTimeout(() => {
            if (node.id === 'flaky' && attempts++ === 0) return reject(new Error('503 Service Unavailable'))
            node.children!.push({ id: `${node.id}-1`, title: 'report.pdf' }, { id: `${node.id}-2`, title: 'archive', children: [] })
            resolve()
          }, 600),
        )
      const onError = (n: TreeNode, e: unknown) => (log.value = `${n.title}: ${(e as Error).message}`)
      return { items, load, onError, log, hint: computed(() => (log.value ? 'Open it again to retry.' : '')) }
    },
    template: `<div style="max-inline-size: 360px">
      <WTreeView :items="items" :load="load" label="Servers" @load-error="onError" />
      <p style="font: 13px var(--wk-font-sans)" role="status">{{ log }} {{ hint }}</p>
    </div>`,
  }),
}

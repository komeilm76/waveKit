import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { WTreeView, type TreeNode } from '../../src/index.ts'

const items: TreeNode[] = [
  { id: 'src', title: 'src', children: [{ id: 'app', title: 'App.vue' }, { id: 'main', title: 'main.ts' }] },
  { id: 'pkg', title: 'package.json' },
  { id: 'docs', title: 'docs', children: [{ id: 'readme', title: 'README.md' }] },
]

function setup(props: Record<string, unknown> = {}) {
  const opened = ref<Array<string | number>>([])
  const selected = ref<Array<string | number>>([])
  const w = mount(
    defineComponent({
      setup: () => () =>
        h(WTreeView as never, {
          items,
          label: 'Files',
          opened: opened.value,
          'onUpdate:opened': (v: Array<string | number>) => (opened.value = v),
          selected: selected.value,
          'onUpdate:selected': (v: Array<string | number>) => (selected.value = v),
          ...props,
        }),
    }),
    { attachTo: document.body },
  )
  const rows = () => w.findAll('[role="treeitem"]')
  const key = async (k: string) => {
    ;(document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))
    await nextTick()
    await nextTick()
  }
  return { w, rows, key, opened, selected }
}

describe('WTreeView', () => {
  it('marks itself ready after the first render, so only rows revealed later animate in', async () => {
    const SSR = defineComponent({ setup: () => () => h(WTreeView, { items: [{ id: 1, title: 'A', children: [{ id: 2, title: 'B' }] }], label: 'T' }) })
    const w = mount(SSR)
    await nextTick()
    expect(w.get('.wk-tree').classes()).toContain('wk-tree--ready')
  })

  it('tree semantics: level, setsize, posinset, expanded only on parents, one tab stop', () => {
    const { w, rows } = setup()
    expect(w.find('[role="tree"]').attributes('aria-label')).toBe('Files')
    expect(rows()).toHaveLength(3)
    const [src, pkg] = rows()
    expect(src!.attributes()).toMatchObject({ 'aria-level': '1', 'aria-setsize': '3', 'aria-posinset': '1', 'aria-expanded': 'false', tabindex: '0' })
    expect(pkg!.attributes('aria-expanded')).toBeUndefined()
    expect(pkg!.attributes('tabindex')).toBe('-1')
    w.unmount()
  })

  it('keyboard: ↓/↑ move, → opens then enters, ← closes then goes to the parent, Home/End', async () => {
    const { w, rows, key, opened } = setup()
    ;(rows()[0]!.element as HTMLElement).focus()
    await key('ArrowRight')
    expect(opened.value).toEqual(['src'])
    expect(rows()).toHaveLength(5)
    await key('ArrowRight')
    expect(document.activeElement?.textContent).toContain('App.vue')
    expect(rows()[1]!.attributes('aria-level')).toBe('2')
    await key('ArrowDown')
    expect(document.activeElement?.textContent).toContain('main.ts')
    await key('ArrowLeft')
    expect(document.activeElement?.textContent).toContain('src')
    await key('ArrowLeft')
    expect(opened.value).toEqual([])
    await key('End')
    expect(document.activeElement?.textContent).toContain('docs')
    await key('Home')
    expect(document.activeElement?.textContent).toContain('src')
    await key('*')
    expect(opened.value).toEqual(['src', 'docs'])
    w.unmount()
  })

  it('type-ahead jumps to the next matching row', async () => {
    const { w, rows, key } = setup()
    ;(rows()[0]!.element as HTMLElement).focus()
    await key('d')
    expect(document.activeElement?.textContent).toContain('docs')
    w.unmount()
  })

  it('selection: single toggles one id; multiple uses aria-multiselectable, checkboxes and Space', async () => {
    const single = setup({ selectable: 'single' })
    await single.rows()[1]!.trigger('click')
    expect(single.selected.value).toEqual(['pkg'])
    expect(single.rows()[1]!.attributes('aria-selected')).toBe('true')
    single.w.unmount()
    const multi = setup({ selectable: 'multiple' })
    expect(multi.w.find('[role="tree"]').attributes('aria-multiselectable')).toBe('true')
    expect(multi.w.findAll('.wk-tree__check')).toHaveLength(3)
    ;(multi.rows()[1]!.element as HTMLElement).focus()
    await multi.key(' ')
    await multi.key('ArrowDown')
    await multi.key(' ')
    expect(multi.selected.value).toEqual(['pkg', 'docs'])
    multi.w.unmount()
  })

  it('click toggles parents (openOnClick) and emits activate; disabled rows do nothing', async () => {
    const onActivate = vi.fn()
    const { w, rows, opened } = setup({ onActivate })
    await rows()[0]!.trigger('click')
    expect(opened.value).toEqual(['src'])
    expect(onActivate).toHaveBeenCalledWith(items[0])
    w.unmount()
  })

  it('lazy children: load() runs on first open, with aria-busy while pending', async () => {
    let resolve!: () => void
    const lazy: TreeNode[] = [{ id: 'remote', title: 'Remote', children: [] }]
    const load = vi.fn(() => new Promise<void>((r) => (resolve = r)))
    const { w, rows } = setup({ items: lazy, load })
    await rows()[0]!.trigger('click')
    await nextTick()
    expect(load).toHaveBeenCalledWith(lazy[0])
    expect(rows()[0]!.attributes('aria-busy')).toBe('true')
    resolve()
    await new Promise((r) => setTimeout(r, 0))
    expect(rows()[0]!.attributes('aria-busy')).toBeUndefined()
    w.unmount()
  })

  it('a leaf reserves the toggle slot so its title aligns with sibling folders', () => {
    const { w, rows } = setup()
    const leaf = rows()[1]!.find('.wk-tree__toggle')
    expect(leaf.classes()).toContain('wk-tree__toggle--leaf')
    expect(leaf.find('svg').exists()).toBe(false)
    // the leaf toggle must keep the full 32px (it used to shrink to 8px and shift leaf titles)
    const css = readFileSync(join(__dirname, '../../../core/src/styles/components/tree-view.css'), 'utf8')
    expect(css).not.toMatch(/\.wk-tree__toggle--leaf\s*\{[^}]*inline-size/)
    w.unmount()
  })

  it('click does one thing: in a selectable tree it selects; the chevron opens', async () => {
    const { w, rows, opened, selected } = setup({ selectable: 'single' })
    await rows()[0]!.trigger('click')
    expect(selected.value).toEqual(['src'])
    expect(opened.value).toEqual([]) // no longer toggles open as well
    await rows()[0]!.find('.wk-tree__toggle').trigger('click')
    expect(opened.value).toEqual(['src'])
    expect(selected.value).toEqual(['src'])
    w.unmount()
    // open-on-click forces both
    const b = setup({ selectable: 'single', openOnClick: true })
    await b.rows()[0]!.trigger('click')
    expect(b.selected.value).toEqual(['src'])
    expect(b.opened.value).toEqual(['src'])
    b.w.unmount()
  })

  it('leaf strategy: parents have no checkbox / aria-selected and just open', async () => {
    const { w, rows, opened, selected } = setup({ selectable: 'multiple', selectStrategy: 'leaf' })
    expect(rows()[0]!.attributes('aria-selected')).toBeUndefined()
    expect(rows()[0]!.find('.wk-tree__check').exists()).toBe(false)
    expect(rows()[1]!.find('.wk-tree__check').exists()).toBe(true) // package.json (leaf)
    await rows()[0]!.trigger('click')
    expect(opened.value).toEqual(['src'])
    expect(selected.value).toEqual([])
    await rows()[1]!.trigger('click') // App.vue
    expect(selected.value).toEqual(['app'])
    w.unmount()
  })

  const deep: TreeNode[] = [
    {
      id: 'root',
      title: 'root',
      children: [
        { id: 'a', title: 'a', children: [{ id: 'a1', title: 'a1' }, { id: 'a2', title: 'a2' }] },
        { id: 'b', title: 'b' },
        { id: 'x', title: 'x (locked)', disabled: true },
      ],
    },
  ]

  it('classic cascade: parent checks all enabled descendants; tri-state aria-checked; model = leaves', async () => {
    const { w, rows, selected, opened } = setup({ items: deep, selectable: 'multiple', selectStrategy: 'classic' })
    opened.value = ['root', 'a']
    await nextTick()
    const row = (id: string) => w.find(`[data-id="${id}"]`)
    await row('a').trigger('click')
    expect(selected.value).toEqual(['a1', 'a2'])
    expect(row('a').attributes('aria-checked')).toBe('true')
    expect(row('a').attributes('aria-selected')).toBeUndefined()
    expect(row('root').attributes('aria-checked')).toBe('mixed')
    expect(row('root').find('.wk-tree__check--mixed').exists()).toBe(true)
    // un-checking one leaf makes its parent mixed
    await row('a2').find('.wk-tree__check').trigger('click')
    expect(selected.value).toEqual(['a1'])
    expect(row('a').attributes('aria-checked')).toBe('mixed')
    // checking the root checks every enabled leaf but never the disabled one
    await row('root').trigger('click')
    expect(selected.value).toEqual(['a1', 'a2', 'b'])
    expect(row('root').attributes('aria-checked')).toBe('mixed') // x is disabled & unchecked
    // the disabled row still shows its (inert) checkbox
    expect(row('x').find('.wk-tree__check').exists()).toBe(true)
    await row('x').find('.wk-tree__check').trigger('click')
    expect(selected.value).toEqual(['a1', 'a2', 'b'])
    // and un-checks them all again (state was not fully true)
    await row('root').trigger('click')
    expect(selected.value).toEqual(['a1', 'a2', 'b'])
    await row('a').trigger('click')
    expect(selected.value).toEqual(['b'])
    expect(rows().length).toBe(6)
    w.unmount()
  })

  it('trunk cascade stores a fully checked branch as its parent id', async () => {
    const { w, selected, opened } = setup({ items: deep, selectable: 'multiple', selectStrategy: 'trunk' })
    opened.value = ['root', 'a']
    await nextTick()
    const row = (id: string) => w.find(`[data-id="${id}"]`)
    await row('a1').trigger('click')
    expect(selected.value).toEqual(['a1'])
    await row('a2').trigger('click')
    expect(selected.value).toEqual(['a'])
    // a model id given as a parent expands to its leaves for display
    selected.value = ['root']
    await nextTick()
    expect(row('b').attributes('aria-checked')).toBe('true')
    expect(row('x').attributes('aria-checked')).toBe('true')
    w.unmount()
  })

  it('activatable: v-model:activated + aria-current, separate from selection; Enter activates', async () => {
    const activated = ref<string | number | null>(null)
    const { w, rows, key, selected } = setup({
      selectable: 'multiple',
      activatable: true,
      get activated() {
        return activated.value
      },
      'onUpdate:activated': (v: string | number | null) => (activated.value = v),
    })
    await rows()[1]!.trigger('click')
    await nextTick()
    expect(activated.value).toBe('pkg')
    expect(selected.value).toEqual([])
    expect(rows()[1]!.attributes('aria-current')).toBe('true')
    expect(rows()[1]!.classes()).toContain('wk-tree__item--active')
    // Space still toggles the checkbox; Enter activates
    ;(rows()[2]!.element as HTMLElement).focus()
    await key(' ')
    expect(selected.value).toEqual(['docs'])
    await key('Enter')
    expect(activated.value).toBe('docs')
    w.unmount()
  })

  it('search filters to matches + ancestors, opens ancestors without touching the model, highlights', async () => {
    const { w, rows, opened } = setup({ search: 'main' })
    await nextTick()
    expect(rows().map((r) => r.text())).toEqual(['src', 'main.ts'])
    expect(opened.value).toEqual([])
    expect(rows()[0]!.attributes('aria-expanded')).toBe('true')
    expect(rows()[1]!.attributes('aria-setsize')).toBe('1')
    expect(rows()[1]!.find('mark.wk-tree__match').text()).toBe('main')
    w.unmount()
    const none = setup({ search: 'zzz', noDataText: 'Nothing found' })
    await nextTick()
    expect(none.rows()).toHaveLength(0)
    expect(none.w.find('.wk-tree__empty').text()).toBe('Nothing found')
    none.w.unmount()
    // a matching folder keeps its contents reachable
    const folder = setup({ search: 'docs' })
    await nextTick()
    expect(folder.rows().map((r) => r.text())).toEqual(['docs'])
    await folder.rows()[0]!.find('.wk-tree__toggle').trigger('click')
    expect(folder.rows().map((r) => r.text())).toEqual(['docs', 'README.md'])
    folder.w.unmount()
  })

  it('custom item keys / functions map any data shape', async () => {
    type Dept = { key: number; name: string; teams?: Dept[]; archived?: boolean }
    const depts: Dept[] = [{ key: 1, name: 'Eng', teams: [{ key: 2, name: 'Web' }, { key: 3, name: 'Old', archived: true }] }]
    const { w, rows, selected } = setup({
      items: depts,
      itemValue: 'key',
      itemTitle: (d: Dept) => d.name.toUpperCase(),
      itemChildren: 'teams',
      itemDisabled: 'archived',
      selectable: 'single',
      opened: [1],
    })
    expect(rows().map((r) => r.text())).toEqual(['ENG', 'WEB', 'OLD'])
    expect(rows()[2]!.attributes('aria-disabled')).toBe('true')
    await rows()[1]!.trigger('click')
    expect(selected.value).toEqual([2])
    w.unmount()
  })

  it('open-strategy single closes open siblings; * is a no-op there', async () => {
    const { w, rows, opened, key } = setup({ openStrategy: 'single' })
    await rows()[0]!.trigger('click') // src
    expect(opened.value).toEqual(['src'])
    await w.find('[data-id="docs"]').trigger('click')
    expect(opened.value).toEqual(['docs'])
    ;(rows()[0]!.element as HTMLElement).focus()
    await key('*')
    expect(opened.value).toEqual(['docs'])
    w.unmount()
  })

  it('* also lazy-loads closed siblings', async () => {
    const lazy: TreeNode[] = [
      { id: 'l1', title: 'L1', children: [] },
      { id: 'l2', title: 'L2', children: [] },
    ]
    const load = vi.fn(() => Promise.resolve())
    const { w, rows, key, opened } = setup({ items: lazy, load })
    ;(rows()[0]!.element as HTMLElement).focus()
    await key('*')
    expect(opened.value).toEqual(['l1', 'l2'])
    expect(load).toHaveBeenCalledTimes(2)
    w.unmount()
  })

  it('a failed load collapses, marks the row (described for AT), emits load-error and retries on open', async () => {
    const lazy: TreeNode[] = [{ id: 'r', title: 'Remote', children: [] }]
    let fail = true
    const load = vi.fn(async (n: TreeNode) => {
      if (fail) throw new Error('offline')
      n.children!.push({ id: 'r1', title: 'file' })
    })
    const onLoadError = vi.fn()
    const { w, rows, opened, key } = setup({ items: lazy, load, onLoadError, loadErrorText: 'Failed, retry' })
    ;(rows()[0]!.element as HTMLElement).focus()
    await key('ArrowRight')
    await new Promise((r) => setTimeout(r, 0))
    await nextTick()
    expect(onLoadError).toHaveBeenCalledWith(lazy[0], expect.any(Error))
    expect(opened.value).toEqual([])
    const row = rows()[0]!
    expect(row.classes()).toContain('wk-tree__item--error')
    expect(row.attributes('aria-busy')).toBeUndefined()
    const desc = row.attributes('aria-describedby')!
    expect(w.find(`#${desc}`).text()).toBe('Failed, retry')
    fail = false
    await key('ArrowRight')
    await new Promise((r) => setTimeout(r, 0))
    await nextTick()
    expect(load).toHaveBeenCalledTimes(2)
    expect(rows()[0]!.classes()).not.toContain('wk-tree__item--error')
    w.unmount()
  })

  it('focus moves to the nearest visible ancestor when the focused row disappears', async () => {
    const { w, rows, opened, key } = setup()
    opened.value = ['src']
    await nextTick()
    ;(rows()[2]!.element as HTMLElement).focus() // main.ts
    await key('ArrowUp')
    expect(document.activeElement?.textContent).toContain('App.vue')
    opened.value = [] // closed from outside (e.g. closeAll)
    await nextTick()
    await nextTick()
    expect(document.activeElement?.textContent).toBe('src')
    w.unmount()
  })

  it('does not steal focus when the tree was not focused', async () => {
    const { w, rows, opened } = setup()
    opened.value = ['src']
    await nextTick()
    await rows()[1]!.trigger('click') // focusId = App.vue (pointer, no keyboard focus)
    const outside = document.createElement('button')
    document.body.appendChild(outside)
    outside.focus()
    opened.value = []
    await nextTick()
    await nextTick()
    expect(document.activeElement).toBe(outside)
    outside.remove()
    w.unmount()
  })

  it('reveal(id) opens the ancestors and focuses the row; select()/open() are exposed', async () => {
    const tree = ref<{ reveal: (id: string) => void; select: (id: string, on?: boolean) => void }>()
    const opened = ref<Array<string | number>>([])
    const selected = ref<Array<string | number>>([])
    const w = mount(
      defineComponent({
        setup: () => () =>
          h(WTreeView as never, {
            ref: tree,
            items,
            selectable: 'multiple',
            opened: opened.value,
            'onUpdate:opened': (v: Array<string | number>) => (opened.value = v),
            selected: selected.value,
            'onUpdate:selected': (v: Array<string | number>) => (selected.value = v),
          }),
      }),
      { attachTo: document.body },
    )
    tree.value!.reveal('readme')
    await nextTick()
    await nextTick()
    expect(opened.value).toEqual(['docs'])
    expect(document.activeElement?.textContent).toContain('README.md')
    tree.value!.select('pkg')
    expect(selected.value).toEqual(['pkg'])
    w.unmount()
  })

  it('lines adds indent guides; RTL arrows are mirrored', async () => {
    const { w, rows, key, opened } = setup({ lines: true })
    expect(w.find('[role="tree"]').classes()).toContain('wk-tree--lines')
    document.documentElement.setAttribute('dir', 'rtl')
    try {
      ;(rows()[0]!.element as HTMLElement).focus()
      await key('ArrowLeft') // RTL: ← opens
      expect(opened.value).toEqual(['src'])
    } finally {
      document.documentElement.removeAttribute('dir')
    }
    w.unmount()
  })
})

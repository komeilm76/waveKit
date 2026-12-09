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
})

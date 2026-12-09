/**
 * The server cannot know the window size (it renders the compact layout); a desktop client must
 * still hydrate without mismatches. Server-render at phone width, hydrate at desktop width.
 */
import { renderToString } from '@vue/server-renderer'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, createSSRApp, defineComponent, h, nextTick, type App, type Component } from 'vue'
import WChipGroup from '../../src/components/WChipGroup/WChipGroup.vue'
import WChip from '../../src/components/WChip/WChip.vue'
import WDataTable from '../../src/components/WDataTable/WDataTable.vue'
import WDatePicker from '../../src/components/WDatePicker/WDatePicker.vue'
import WDialog from '../../src/components/WDialog/WDialog.vue'
import WNavigationScaffold from '../../src/components/WNavigationScaffold/WNavigationScaffold.vue'
import WPagination from '../../src/components/WPagination/WPagination.vue'
import WSearch from '../../src/components/WSearch/WSearch.vue'
import WSelect from '../../src/components/WSelect/WSelect.vue'
import WStepper from '../../src/components/WStepper/WStepper.vue'
import WTimePicker from '../../src/components/WTimePicker/WTimePicker.vue'
import { setViewport } from '../helpers.ts'

const apps: App[] = []
afterEach(() => {
  for (const a of apps.splice(0)) a.unmount()
  document.body.innerHTML = ''
  setViewport(0)
  vi.restoreAllMocks()
})

async function hydrateOnDesktop(component: Component, props: Record<string, unknown> = {}, slots: Record<string, () => unknown> = {}) {
  const make = () => createSSRApp(defineComponent({ render: () => h(component, props, slots) }))
  setViewport(0) // the server's view: compact
  const ctx: { teleports?: Record<string, string> } = {}
  const html = await renderToString(make(), ctx)
  const container = document.body.appendChild(document.createElement('div'))
  container.innerHTML = html
  for (const content of Object.values(ctx.teleports ?? {})) document.body.insertAdjacentHTML('beforeend', content)
  setViewport(1440) // the client: a desktop window
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  const app = make()
  app.mount(container)
  apps.push(app)
  await nextTick()
  await nextTick()
  return { container, messages: [...warn.mock.calls, ...error.mock.calls].map((c) => String(c[0])).filter((m) => /hydrat|mismatch/i.test(m)) }
}

const items = [
  { value: 'home', label: 'Home', icon: '<svg viewBox="0 0 24 24"><path d="M4 4h16v16H4z"/></svg>' },
  { value: 'mail', label: 'Mail', icon: '<svg viewBox="0 0 24 24"><path d="M4 4h16v16H4z"/></svg>' },
  { value: 'me', label: 'Me', icon: '<svg viewBox="0 0 24 24"><path d="M4 4h16v16H4z"/></svg>' },
]

describe('window-size-dependent components hydrate on a desktop client', () => {
  const cases: [string, Component, Record<string, unknown>, Record<string, () => unknown>?][] = [
    ['WNavigationScaffold', WNavigationScaffold, { items, modelValue: 'home', title: 'App' }, { default: () => 'Content' }],
    ['WSelect', WSelect, { label: 'Fruit', options: [{ value: 'a', label: 'Apple' }, { value: 'b', label: 'Banana' }] }],
    ['WPagination', WPagination, { page: 5, total: 500, pageSize: 10, label: 'Pages' }],
    ['WChipGroup', WChipGroup, { label: 'Filters' }, { default: () => [h(WChip, { label: 'One' }), h(WChip, { label: 'Two' })] }],
    ['WStepper', WStepper, { steps: [{ label: 'One' }, { label: 'Two' }, { label: 'Three' }] }],
    ['WDatePicker', WDatePicker, { label: 'Date' }],
    ['WTimePicker', WTimePicker, { label: 'Time' }],
    ['WDataTable', WDataTable as unknown as Component, { caption: 'People', columns: [{ key: 'n', label: 'Name' }], rows: [{ id: 1, n: 'Ada' }] }],
    ['WDialog', WDialog, { open: false, title: 'Hi' }, { default: () => 'Body' }],
    ['WSearch', WSearch, { label: 'Search', suggestions: [] }],
  ]
  it('switches to the desktop layout right after mount', async () => {
    const scaffold = await hydrateOnDesktop(WNavigationScaffold, { items, modelValue: 'home', title: 'App' }, { default: () => 'Content' })
    expect(scaffold.container.querySelector('.wk-nav-rail')).not.toBeNull()
    expect(scaffold.container.querySelector('.wk-nav-bar')).toBeNull()
    const pages = await hydrateOnDesktop(WPagination, { page: 5, total: 500, pageSize: 10 })
    expect(pages.container.querySelector('.wk-pagination--compact')).toBeNull()
    expect(pages.messages).toEqual([])
  })

  it('a plain client mount gets the real size from the first render (no compact flash)', () => {
    setViewport(1440)
    const container = document.body.appendChild(document.createElement('div'))
    const app = createApp(defineComponent({ render: () => h(WPagination, { page: 5, total: 500, pageSize: 10 }) }))
    app.mount(container)
    apps.push(app)
    expect(container.querySelector('.wk-pagination--compact')).toBeNull()
  })

  for (const [name, comp, props, slots] of cases) {
    it(name, async () => {
      const { messages } = await hydrateOnDesktop(comp, props, slots)
      expect(messages).toEqual([])
    })
  }
})

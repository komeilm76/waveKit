/**
 * Smoke-renders every Storybook story in jsdom. Any Vue warning (unknown component, bad prop,
 * template compile error) or thrown error fails the test — stories double as test fixtures.
 */
import { composeStories, setProjectAnnotations } from '@storybook/vue3-vite'
import { mount } from '@vue/test-utils'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import preview from '../.storybook/preview.ts'

const modules = import.meta.glob<Record<string, unknown>>('../src/**/*.stories.ts', { eager: true })

beforeAll(() => {
  setProjectAnnotations(preview)
})

afterEach(() => {
  document.body.innerHTML = ''
})

it('string templates are compiled (sanity check)', async () => {
  const Playground = (composeStories(modules['../src/components/WButton/WButton.stories.ts'] as Parameters<typeof composeStories>[0]) as Record<string, unknown>)['Playground']
  const w = mount(defineComponent({ render: () => h(Playground as never) }))
  await nextTick()
  expect(w.text()).toContain('Get started')
  expect(w.find('.wk-theme-provider .wk-button').exists()).toBe(true)
  w.unmount()
})

describe.each(Object.entries(modules))('%s', (_file, mod) => {
  const stories = composeStories(mod as Parameters<typeof composeStories>[0])
  it.each(Object.entries(stories))('%s renders without warnings', async (_name, Story) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const w = mount(defineComponent({ render: () => h(Story as never) }), { attachTo: document.body })
    await nextTick()
    expect(w.html().length).toBeGreaterThan(0)
    const vueWarnings = [...warn.mock.calls, ...error.mock.calls].map((c) => String(c[0])).filter((m) => /\[Vue warn\]|Error/.test(m))
    w.unmount()
    warn.mockRestore()
    error.mockRestore()
    expect(vueWarnings).toEqual([])
  })
})

/**
 * Stability audit: every Storybook story is mounted and checked for problems that unit tests
 * rarely look for:
 *  1. accessibility (axe-core rules that work without layout)
 *  2. broken id references (aria-labelledby/-describedby/-controls/…, label[for]) and duplicate ids
 *  3. leaks after unmount: global event listeners, intervals, running rAF loops, teleported nodes
 *     left in <body>, and <html>/<body> attributes (scroll lock, classes) not restored
 *  4. SSR: server render + hydration without mismatch warnings
 */
import axe from 'axe-core'
import { composeStories, setProjectAnnotations } from '@storybook/vue3-vite'
import { renderToString } from '@vue/server-renderer'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { createApp, createSSRApp, defineComponent, h, nextTick } from 'vue'
import preview from '../../.storybook/preview.ts'
import { advanceFrames, installLeakTracker, type LeakTracker } from './leaks.ts'

const modules = import.meta.glob<Record<string, unknown>>('../../src/**/*.stories.ts', { eager: true })

/** Known, justified exceptions: `story id → reason`. Keep this list short and explained. */
export const allow: Record<string, Partial<Record<'axe' | 'ids' | 'leaks' | 'hydration', string>>> = {}

const ID_REFS = ['aria-labelledby', 'aria-describedby', 'aria-controls', 'aria-owns', 'aria-activedescendant', 'aria-errormessage', 'aria-details', 'aria-flowto']

function brokenIdRefs(root: ParentNode): string[] {
  const problems: string[] = []
  const ids = new Map<string, number>()
  for (const el of root.querySelectorAll('[id]')) ids.set(el.id, (ids.get(el.id) ?? 0) + 1)
  for (const [id, n] of ids) if (n > 1) problems.push(`duplicate id "${id}" ×${n}`)
  for (const el of root.querySelectorAll(ID_REFS.map((a) => `[${a}]`).join(','))) {
    for (const attr of ID_REFS) {
      const v = el.getAttribute(attr)
      if (v == null) continue
      for (const id of v.split(/\s+/).filter(Boolean)) {
        if (!document.getElementById(id)) problems.push(`<${el.tagName.toLowerCase()} class="${el.getAttribute('class') ?? ''}"> ${attr}="${id}" → missing`)
      }
    }
  }
  for (const el of root.querySelectorAll('label[for]')) {
    const id = el.getAttribute('for')!
    if (!document.getElementById(id)) problems.push(`<label for="${id}"> → missing`)
  }
  return problems
}

async function runAxe(): Promise<string[]> {
  const res = await axe.run(document.body, {
    resultTypes: ['violations'],
    rules: {
      // need real layout / rendering, which jsdom does not have
      'color-contrast': { enabled: false },
      'color-contrast-enhanced': { enabled: false },
      'target-size': { enabled: false },
      'scrollable-region-focusable': { enabled: false },
      // stories are fragments, not pages
      region: { enabled: false },
      'landmark-one-main': { enabled: false },
      'page-has-heading-one': { enabled: false },
      'landmark-unique': { enabled: false },
      bypass: { enabled: false },
      'document-title': { enabled: false },
      'html-has-lang': { enabled: false },
    },
  })
  return res.violations.map((v) => `${v.id} (${v.impact}): ${v.help} — ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)
}

type Findings = Record<string, Record<string, string[]>>
const findings: Findings = {}
type Kind = 'axe' | 'ids' | 'leaks' | 'hydration'
/** Records findings for the final report and returns the ones that must fail the test. */
const record = (story: string, kind: Kind, items: string[]): string[] => {
  if (!items.length || allow[story]?.[kind]) return []
  ;(findings[story] ??= {})[kind] = items
  return items.map((i) => `[${kind}] ${i}`)
}

let tracker: LeakTracker
beforeAll(() => {
  setProjectAnnotations(preview)
  tracker = installLeakTracker()
  axe.configure({ reporter: 'v2' })
})
afterAll(() => {
  tracker.uninstall()
  const n = Object.keys(findings).length
  if (n) console.log(`\n=== AUDIT FINDINGS (${n} stories) ===\n` + JSON.stringify(findings, null, 2))
})

const entries = Object.entries(modules).flatMap(([file, mod]) => {
  const stories = composeStories(mod as Parameters<typeof composeStories>[0])
  const short = file.replace(/^.*\/src\//, '').replace(/\.stories\.ts$/, '')
  return Object.entries(stories).map(([name, Story]) => [`${short} › ${name}`, Story] as const)
})

describe.each(entries)('%s', (id, Story) => {
  it('passes a11y, id and leak checks', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const htmlAttrs = [...document.documentElement.attributes].map((a) => `${a.name}=${a.value}`).join(';')
    const bodyAttrs = [...document.body.attributes].map((a) => `${a.name}=${a.value}`).join(';')
    const container = document.body.appendChild(document.createElement('div'))
    tracker.start()
    const app = createApp(defineComponent({ render: () => h(Story as never) }))
    app.mount(container)
    await nextTick()
    await advanceFrames(3)

    const failures = [...record(id, 'ids', brokenIdRefs(document.body)), ...record(id, 'axe', await runAxe())]

    app.unmount()
    container.remove()
    await advanceFrames(3)
    await new Promise((r) => setTimeout(r, 30))
    const leaks = tracker.stop()
    await advanceFrames(2)
    const loops = tracker.rafAfterStop()
    if (loops > 2) leaks.push(`requestAnimationFrame still running after unmount (${loops} calls)`)
    if (document.body.children.length) leaks.push(`body not empty after unmount: ${[...document.body.children].map((c) => `<${c.tagName.toLowerCase()} class="${c.getAttribute('class') ?? ''}">`).join(', ')}`)
    const htmlAfter = [...document.documentElement.attributes].map((a) => `${a.name}=${a.value}`).join(';')
    const bodyAfter = [...document.body.attributes].map((a) => `${a.name}=${a.value}`).join(';')
    if (htmlAfter !== htmlAttrs) leaks.push(`<html> attributes changed: "${htmlAttrs}" → "${htmlAfter}"`)
    if (bodyAfter !== bodyAttrs) leaks.push(`<body> attributes changed: "${bodyAttrs}" → "${bodyAfter}"`)
    failures.push(...record(id, 'leaks', leaks))
    document.body.innerHTML = ''
    warn.mockRestore()
    expect(failures, id).toEqual([])
  })

  it('server-renders and hydrates without mismatches', async () => {
    const make = () => createSSRApp(defineComponent({ render: () => h(Story as never) }))
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    let html = ''
    const problems: string[] = []
    const ctx: { teleports?: Record<string, string> } = {}
    try {
      html = await renderToString(make(), ctx)
    } catch (e) {
      problems.push(`renderToString threw: ${(e as Error).message}`)
    }
    if (html) {
      const container = document.body.appendChild(document.createElement('div'))
      container.innerHTML = html
      // Like Nuxt: teleported SSR output is injected into its target (here always <body>).
      for (const [target, content] of Object.entries(ctx.teleports ?? {})) {
        if (target !== 'body') problems.push(`teleport to unsupported target "${target}"`)
        else document.body.insertAdjacentHTML('beforeend', content)
      }
      const app = make()
      app.mount(container)
      await nextTick()
      app.unmount()
    }
    const msgs = [...warn.mock.calls, ...error.mock.calls].map((c) => c.map(String).join(' '))
    problems.push(...msgs.filter((m) => /hydrat|mismatch/i.test(m)).map((m) => m.split('\n')[0]!.slice(0, 300)))
    warn.mockRestore()
    error.mockRestore()
    document.body.innerHTML = ''
    expect(record(id, 'hydration', [...new Set(problems)]), id).toEqual([])
  })
})

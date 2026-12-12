// @vitest-environment node
/**
 * SSR audit in a *real* server environment: no `window`, no `document`. The jsdom-based story audit
 * cannot catch server-only crashes (e.g. an `immediate` watcher touching `document`), because jsdom
 * defines those globals. Every story must render to a string here without throwing or warning.
 */
import { composeStories, setProjectAnnotations } from '@storybook/vue3-vite'
import { renderToString } from '@vue/server-renderer'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { createSSRApp, defineComponent, h } from 'vue'
import preview from '../../.storybook/preview.ts'

const modules = import.meta.glob<Record<string, unknown>>('../../src/**/*.stories.ts', { eager: true })
const entries = Object.entries(modules).flatMap(([file, mod]) => {
  const stories = composeStories(mod as Parameters<typeof composeStories>[0])
  const short = file.replace(/^.*\/src\//, '').replace(/\.stories\.ts$/, '')
  return Object.entries(stories).map(([name, Story]) => [`${short} › ${name}`, Story] as const)
})

beforeAll(() => setProjectAnnotations(preview))

/** Deprecated components (removed in the next major) and the notice `warnDeprecated` prints. */
const DEPRECATED_STORY = /^components\/WGlass(Field|Toolbar|Switch|Slider)\//
const DEPRECATION = /^\[wavekit\] <WGlass(Field|Toolbar|Switch|Slider)> is deprecated/

it('really runs without DOM globals', () => {
  expect(typeof window).toBe('undefined')
  expect(typeof document).toBe('undefined')
})

describe.each(entries)('%s', (id, Story) => {
  it('renders on a DOM-less server without errors or warnings', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const problems: string[] = []
    const app = createSSRApp(defineComponent({ render: () => h(Story as never) }))
    app.config.errorHandler = (e) => problems.push(`errorHandler: ${(e as Error).message}`)
    try {
      await renderToString(app, {})
    } catch (e) {
      problems.push(`threw: ${(e as Error).message}`)
    }
    problems.push(
      ...[...warn.mock.calls, ...error.mock.calls]
        .map((c) => String(c[0]).split('\n')[0]!.slice(0, 300))
        // A deprecated component's own stories may announce its deprecation (once per process).
        .filter((m) => !(DEPRECATED_STORY.test(id) && DEPRECATION.test(m))),
    )
    warn.mockRestore()
    error.mockRestore()
    expect(problems, id).toEqual([])
  })
})

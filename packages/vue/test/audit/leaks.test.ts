/** The audit is only trustworthy if the tracker really detects leaks: prove it with leaky components. */
import { afterAll, describe, expect, it } from 'vitest'
import { createApp, defineComponent, h, onMounted, onUnmounted } from 'vue'
import { advanceFrames, installLeakTracker } from './leaks.ts'

const tracker = installLeakTracker()
afterAll(() => tracker.uninstall())

async function run(setup: () => void) {
  const el = document.body.appendChild(document.createElement('div'))
  tracker.start()
  const app = createApp(defineComponent({ setup: () => (setup(), () => h('div')) }))
  app.mount(el)
  app.unmount()
  el.remove()
  const leaks = tracker.stop()
  await advanceFrames(3)
  return { leaks, raf: tracker.rafAfterStop() }
}

describe('leak tracker', () => {
  it('flags a window listener that is never removed', async () => {
    const { leaks } = await run(() => onMounted(() => window.addEventListener('resize', () => {})))
    expect(leaks).toEqual(['window "resize" listener not removed'])
  })
  it('accepts a listener removed on unmount (incl. capture flag matching)', async () => {
    const f = () => {}
    const { leaks } = await run(() => {
      onMounted(() => document.addEventListener('keydown', f, { capture: true }))
      onUnmounted(() => document.removeEventListener('keydown', f, true))
    })
    expect(leaks).toEqual([])
  })
  it('flags a capture-mismatched removal', async () => {
    const f = () => {}
    const { leaks } = await run(() => {
      onMounted(() => document.addEventListener('keydown', f, true))
      onUnmounted(() => document.removeEventListener('keydown', f))
    })
    expect(leaks).toEqual(['document "keydown" (capture) listener not removed'])
  })
  it('flags an interval that is never cleared', async () => {
    let id = 0
    const { leaks } = await run(() => onMounted(() => void (id = window.setInterval(() => {}, 1000))))
    clearInterval(id)
    expect(leaks).toEqual(['setInterval(1000ms) not cleared'])
  })
  it('detects a rAF loop that outlives the component (and does not break rAF)', async () => {
    let stop = false
    const { raf } = await run(() =>
      onMounted(() => {
        const loop = () => !stop && requestAnimationFrame(loop)
        loop()
      }),
    )
    stop = true
    expect(raf).toBeGreaterThan(2)
    expect(await new Promise((r) => requestAnimationFrame(() => r('fired')))).toBe('fired')
  })

  it('reports nothing for a clean component that uses rAF once', async () => {
    const { leaks, raf } = await run(() => onMounted(() => requestAnimationFrame(() => {})))
    expect(leaks).toEqual([])
    expect(raf).toBe(0)
  })
})

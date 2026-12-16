/**
 * LABS — smoke tests for the experimental switch studies (`src/labs/labs-switch`).
 *
 * Deliberately small: labs code is exploratory and its contracts are still being discovered in
 * the browser (docs/Knowledge/labs.md). This file pins only what the stable suite would need to
 * stay green and what a promotion review would start from: the a11y wiring, the two modes'
 * distinct behaviours, and the disabled contract.
 */
import { mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref } from 'vue'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import WThemeProvider from '../../src/components/WThemeProvider/WThemeProvider.vue'
import WLabsSwitch from '../../src/labs/labs-switch/WLabsSwitch.vue'
import { pointer } from '../helpers'

const mountLab = (props: Record<string, unknown> = {}, model = false, provider: Record<string, unknown> = {}) => {
  const state = ref(model)
  const w = mount(defineComponent({
    setup: () => () => h(WThemeProvider, provider, () => h(WLabsSwitch, { label: 'Lab', ...props, modelValue: state.value, 'onUpdate:modelValue': (v: boolean) => (state.value = v) })),
  }), { attachTo: document.body })
  return { w, state }
}

/** Dispatch a pointer event with position and pointer id. */
function at(el: Element, type: string, x: number, id = 1) {
  el.dispatchEvent(pointer(type, { clientX: x, clientY: 0, pointerId: id }))
}

describe('labs switch wiring (experimental — see docs/Knowledge/labs.md)', () => {
  it('lens mode: role=switch, click toggles the model, aria-checked follows', async () => {
    const { w, state } = mountLab({ mode: 'lens' })
    const btn = w.find('button')
    expect(btn.attributes('role')).toBe('switch')
    expect(btn.attributes('aria-checked')).toBe('false')
    await btn.trigger('click')
    await nextTick()
    expect(state.value).toBe(true)
    expect(btn.attributes('aria-checked')).toBe('true')
    w.unmount()
  })

  it('lens mode: a drag past halfway commits ON at release (the majority rule)', async () => {
    const { w, state } = mountLab({ mode: 'lens' })
    const btn = w.find('button')
    at(btn.element, 'pointerdown', 10)
    at(btn.element, 'pointermove', 30) // past the 4 px slop
    at(btn.element, 'pointermove', 130) // past halfway of the 100 px nominal travel
    at(btn.element, 'pointerup', 130)
    await nextTick()
    expect(state.value).toBe(true)
    w.unmount()
  })

  it('lens mode: a drag that stays under halfway releases back to OFF', async () => {
    const { w, state } = mountLab({ mode: 'lens' })
    const btn = w.find('button')
    at(btn.element, 'pointerdown', 10)
    at(btn.element, 'pointermove', 30)
    at(btn.element, 'pointerup', 30)
    await nextTick()
    expect(state.value).toBe(false)
    w.unmount()
  })

  it('lens mode: a vertical swipe cancels — nothing commits, the click is suppressed', async () => {
    const { w, state } = mountLab({ mode: 'lens' })
    const btn = w.find('button')
    at(btn.element, 'pointerdown', 10)
    // one move that is vertical-dominant while the gesture has not moved yet: the scroll intent
    btn.element.dispatchEvent(pointer('pointermove', { clientX: 14, clientY: 30, pointerId: 1 }))
    at(btn.element, 'pointerup', 14)
    await btn.trigger('click')
    await nextTick()
    expect(state.value).toBe(false)
    w.unmount()
  })

  it('disabled: neither click nor drag changes anything', async () => {
    const { w, state } = mountLab({ mode: 'lens', disabled: true })
    const btn = w.find('button')
    at(btn.element, 'pointerdown', 10)
    at(btn.element, 'pointermove', 30)
    at(btn.element, 'pointermove', 130)
    at(btn.element, 'pointerup', 130)
    await btn.trigger('click')
    await nextTick()
    expect(state.value).toBe(false)
    expect(btn.attributes('disabled')).toBeDefined()
    w.unmount()
  })

  it('expand mode: the thumb expands while pressed, and clicking turns the fill on (the green track)', async () => {
    const { w, state } = mountLab({ mode: 'expand' })
    const btn = w.find('button')
    expect(btn.classes()).toContain('wk-labs-switch--expand')
    at(btn.element, 'pointerdown', 10)
    await nextTick()
    expect(btn.attributes('data-pressed')).toBeDefined()
    expect(btn.find('.wk-labs-switch__grow').attributes('data-expanded')).toBeDefined()
    at(btn.element, 'pointerup', 10)
    await nextTick()
    expect(btn.attributes('data-pressed')).toBeUndefined()
    await btn.trigger('click')
    await nextTick()
    expect(state.value).toBe(true)
    expect(btn.classes()).toContain('wk-labs-switch--on')
    w.unmount()
  })

  it('expand mode: reduced motion never expands (no travel window, the thumb stays compact)', async () => {
    // The reduced-motion contract lives in the CSS (the grow layer pins scale(0.7) under
    // prefers-reduced-motion) and in the watcher (traveling stays false) — the CSS half is
    // pinned textually here because jsdom cannot resolve media queries.
    const labCss = [resolve(process.cwd(), 'src/labs/labs-switch/labs-switch.css'), resolve(process.cwd(), 'packages/vue/src/labs/labs-switch/labs-switch.css')]
      .map((f) => { try { return readFileSync(f, 'utf8') } catch { return '' } })
      .find((t) => t) ?? ''
    expect(labCss).toMatch(/prefers-reduced-motion: reduce[\s\S]*transform:\s*scale\(0\.7\)/)
    const { w } = mountLab({ mode: 'expand' }, false, { reducedMotion: 'always' })
    await w.find('button').trigger('click')
    await nextTick()
    expect(w.find('button').attributes('data-traveling')).toBeUndefined()
    w.unmount()
  })
})

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WGlassMagnifier from '../../src/components/WGlassMagnifier/WGlassMagnifier.vue'
import WGlassSlider from '../../src/components/WGlassSlider/WGlassSlider.vue'
import WGlassSwitch from '../../src/components/WGlassSwitch/WGlassSwitch.vue'
import WGlassToolbar from '../../src/components/WGlassToolbar/WGlassToolbar.vue'
import { pointer } from '../helpers.ts'

const mounted: VueWrapper[] = []
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  document.body.innerHTML = ''
})
const m = ((c: Parameters<typeof mount>[0], o: Parameters<typeof mount>[1] = {}) => {
  const w = mount(c, { attachTo: document.body, ...o })
  mounted.push(w)
  return w
}) as typeof mount
const key = (el: Element, k: string, init: KeyboardEventInit = {}) =>
  el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }))

describe('WGlassToolbar', () => {
  function bar(disabledMiddle = false, dir?: string) {
    return m(
      defineComponent({
        setup: () => () =>
          h('div', { dir }, [
            h(WGlassToolbar, { label: 'Format' }, () => [
              h('button', { class: 'b' }, 'Bold'),
              h('button', { class: 'b', disabled: disabledMiddle }, 'Italic'),
              h('button', { class: 'b' }, 'Underline'),
            ]),
          ]),
      }),
    )
  }
  it('is a labelled toolbar with a single tab stop', () => {
    const w = bar()
    const tb = w.find('[role="toolbar"]')
    expect(tb.attributes()).toMatchObject({ 'aria-label': 'Format', 'aria-orientation': 'horizontal' })
    expect(w.findAll('.b').map((b) => b.attributes('tabindex'))).toEqual(['0', '-1', '-1'])
  })
  it('arrows rove focus, wrap, skip disabled; Home/End jump', () => {
    const w = bar(true)
    const [b0, , b2] = w.findAll('.b').map((b) => b.element as HTMLElement)
    b0!.focus()
    key(b0!, 'ArrowRight')
    expect(document.activeElement).toBe(b2)
    expect(b2!.tabIndex).toBe(0)
    key(b2!, 'ArrowRight')
    expect(document.activeElement).toBe(b0)
    key(b0!, 'End')
    expect(document.activeElement).toBe(b2)
    key(b2!, 'Home')
    expect(document.activeElement).toBe(b0)
  })
  it('flips arrows in RTL', () => {
    const w = bar(false, 'rtl')
    const [b0, b1] = w.findAll('.b').map((b) => b.element as HTMLElement)
    b0!.focus()
    key(b0!, 'ArrowLeft')
    expect(document.activeElement).toBe(b1)
  })
})

describe('WGlassSwitch', () => {
  it('is a native switch that toggles by click / keyboard and emits change', async () => {
    const w = m(WGlassSwitch, { props: { modelValue: false, label: 'Wi-Fi', 'onUpdate:modelValue': (v: boolean) => w.setProps({ modelValue: v }) } })
    const btn = w.find('button')
    expect(btn.attributes()).toMatchObject({ role: 'switch', 'aria-checked': 'false', 'aria-label': 'Wi-Fi' })
    await btn.trigger('click')
    expect(btn.attributes('aria-checked')).toBe('true')
    expect(w.emitted('change')).toEqual([[true]])
  })
  it('press swells the thumb; a drag past halfway decides the value and swallows the click', async () => {
    const value = ref(false)
    const w = m(WGlassSwitch, { props: { modelValue: false, 'onUpdate:modelValue': (v: boolean) => (value.value = v) } })
    const btn = w.find('button').element
    btn.dispatchEvent(pointer('pointerdown', { clientX: 0 }))
    await nextTick()
    expect(w.classes()).toContain('wk-glass-switch--pressed')
    btn.dispatchEvent(pointer('pointermove', { clientX: 15 }))
    await nextTick()
    expect(w.classes()).toContain('wk-glass-switch--dragging')
    expect((btn as HTMLElement).style.getPropertyValue('--_pos')).toBe('0.625')
    btn.dispatchEvent(pointer('pointerup', { clientX: 15 }))
    btn.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(value.value).toBe(true)
    expect(w.emitted('change')).toEqual([[true]])
  })
  it('a short drag (< halfway) leaves it off; disabled ignores everything', async () => {
    const w = m(WGlassSwitch, { props: { modelValue: false } })
    const btn = w.find('button').element
    btn.dispatchEvent(pointer('pointerdown', { clientX: 0 }))
    btn.dispatchEvent(pointer('pointermove', { clientX: 8 }))
    btn.dispatchEvent(pointer('pointerup'))
    expect(w.emitted('update:modelValue')).toBeUndefined()
    await w.setProps({ disabled: true })
    await w.find('button').trigger('click')
    expect(w.emitted('update:modelValue')).toBeUndefined()
  })
})

describe('WGlassSlider', () => {
  it('drives a native range input and positions the thumb', async () => {
    const w = m(WGlassSlider, { props: { modelValue: 25, label: 'Volume', valueText: (v: number) => `${v}%`, 'onUpdate:modelValue': (v: number) => w.setProps({ modelValue: v }) } })
    const input = w.find('input')
    expect(input.attributes()).toMatchObject({ type: 'range', 'aria-label': 'Volume', 'aria-valuetext': '25%' })
    expect(w.attributes('style')).toContain('--_ratio: 0.25')
    await input.setValue('60') // fires input + change
    expect(w.attributes('style')).toContain('--_ratio: 0.6')
    expect(w.emitted('change')).toEqual([[60]])
  })
  it('pressed state lasts until the pointer is released anywhere', async () => {
    const w = m(WGlassSlider, { props: { modelValue: 0 } })
    w.find('input').element.dispatchEvent(pointer('pointerdown'))
    await nextTick()
    expect(w.classes()).toContain('wk-glass-slider--pressed')
    window.dispatchEvent(pointer('pointerup'))
    await nextTick()
    expect(w.classes()).not.toContain('wk-glass-slider--pressed')
  })
})

describe('WGlassMagnifier', () => {
  it('moves with the keyboard and clamps to the area', async () => {
    const pos = ref({ x: 0, y: 0 })
    const w = m(WGlassMagnifier, {
      props: { size: 100, position: pos.value, 'onUpdate:position': (p: { x: number; y: number }) => w.setProps({ position: (pos.value = p) }) },
      slots: { default: () => h('img', { alt: 'map' }) },
    })
    Object.defineProperties(w.element, { clientWidth: { value: 300 }, clientHeight: { value: 200 } })
    const lens = w.find('[role="button"]')
    expect(lens.attributes('aria-roledescription')).toBe('draggable')
    key(lens.element, 'ArrowRight')
    await nextTick()
    key(lens.element, 'ArrowDown', { shiftKey: true })
    await nextTick()
    expect(pos.value).toEqual({ x: 8, y: 40 })
    for (let i = 0; i < 10; i++) {
      key(lens.element, 'ArrowDown', { shiftKey: true })
      await nextTick()
    }
    expect(pos.value.y).toBe(100) // 200 − 100
    await nextTick()
    expect(lens.attributes('style')).toContain('translate3d(8px, 100px, 0px)')
  })
  it('drags with a pointer', () => {
    const pos = ref({ x: 10, y: 10 })
    const w = m(WGlassMagnifier, { props: { size: 50, position: pos.value, 'onUpdate:position': (p: { x: number; y: number }) => (pos.value = p) } })
    Object.defineProperties(w.element, { clientWidth: { value: 500 }, clientHeight: { value: 500 } })
    const lens = w.find('[role="button"]').element
    lens.dispatchEvent(pointer('pointerdown', { clientX: 20, clientY: 20 }))
    lens.dispatchEvent(pointer('pointermove', { clientX: 120, clientY: 70 }))
    expect(pos.value).toEqual({ x: 110, y: 60 })
  })
})

describe('glass thumbs are drawn 1:1 when they turn into glass', () => {
  const read = (f: string) => readFileSync(join(__dirname, `../../../core/src/styles/components/${f}`), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  const rule = (css: string, sel: string) => {
    const i = css.indexOf(`${sel} {`)
    expect(i, sel).toBeGreaterThan(-1)
    return css.slice(i, css.indexOf('}', i))
  }
  it('switch: laid out at the pressed size (46 × 36) and scaled down at rest; pressed = scale 1', () => {
    const css = read('glass-switch.css')
    const thumb = rule(css, '.wk-glass-switch__thumb.wk-glass')
    expect(thumb).toMatch(/inline-size:\s*46px/)
    expect(thumb).toMatch(/block-size:\s*36px/)
    expect(thumb).toMatch(/scale:\s*var\(--_rx\) var\(--_ry\)/)
    expect(thumb).toMatch(/--_rx:\s*calc\(32 \/ 46\)/)
    expect(thumb).toMatch(/--_ry:\s*calc\(24 \/ 36\)/)
    // centred where the 32 × 24 resting thumb sat (4 px in): 4 − (46 − 32) / 2 = −3, 4 − (36 − 24) / 2 = −2
    expect(thumb).toMatch(/inset-inline-start:\s*-3px/)
    expect(thumb).toMatch(/inset-block-start:\s*-2px/)
    expect(rule(css, '.wk-glass-switch--pressed .wk-glass-switch__thumb.wk-glass')).toMatch(/scale:\s*1;/)
    expect(css).not.toMatch(/scale:\s*1\.4\d/) // never scaled up past the layout size
  })
  it('slider: laid out at 54 × 38 around the 36 × 24 resting thumb; pressed = scale 1', () => {
    const css = read('glass-slider.css')
    const thumb = rule(css, '.wk-glass-slider__thumb.wk-glass')
    expect(thumb).toMatch(/inline-size:\s*54px/)
    expect(thumb).toMatch(/block-size:\s*38px/)
    expect(thumb).toMatch(/inset-inline-start:\s*calc\(var\(--_ratio\) \* \(100% - var\(--_thumb-w\)\) - \(54px - var\(--_thumb-w\)\) \/ 2\)/)
    expect(rule(css, '.wk-glass-slider--pressed .wk-glass-slider__thumb.wk-glass')).toMatch(/scale:\s*1;/)
    expect(css).not.toMatch(/scale:\s*1\.5/)
    // hover lifts the thumb a step toward the pressed size (the input owns the pointer; :has carries it)
    const hover = css.match(/@media \(hover: hover\) \{\s*\.wk-glass-slider:has\(\.wk-glass-slider__input:hover:not\(:disabled\)\) \.wk-glass-slider__thumb\.wk-glass \{[^}]*\}/)
    expect(hover).toBeTruthy()
    expect(hover![0]).toMatch(/scale:\s*calc\(var\(--_rx\) \* 1\.14\) calc\(var\(--_ry\) \* 1\.14\)/)
  })
  it('both thumbs are convex bubbles (no lip: once it could not fold it bent outward, a hollow ring)', () => {
    const sw = mount(WGlassSwitch, { props: { modelValue: false }, slots: { default: 'Wi-Fi' } })
    const sl = mount(WGlassSlider, { props: { modelValue: 50, label: 'Volume' } })
    for (const w of [sw, sl]) {
      expect(w.findComponent({ name: 'WGlass' }).props()).toMatchObject({ surface: 'convex-circle', minScale: 0.5, dispersion: 0.3 })
      w.unmount()
    }
  })
})

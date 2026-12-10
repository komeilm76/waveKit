import { mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref, withDirectives } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { vTooltip, WDialog, WThemeProvider, type TooltipValue } from '../../src/index.ts'
import { pointer } from '../helpers.ts'

const tips = () => [...document.querySelectorAll<HTMLElement>('[role="tooltip"]')]
const visible = (t: HTMLElement | undefined) => !!t && t.style.display !== 'none'

function setup(value: () => TooltipValue, attrs: Record<string, unknown> = {}, arg?: string) {
  return mount(defineComponent({ setup: () => () => withDirectives(h('button', { class: 'trigger', ...attrs }, 'Save'), [[vTooltip, value(), arg]]) }), { attachTo: document.body })
}

describe('v-tooltip', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    vi.useRealTimers()
    document.body.innerHTML = ''
  })

  it('renders one hidden role=tooltip surface that describes the trigger (keeping the trigger’s own describedby)', () => {
    const w = setup(() => 'Save the file', { 'aria-describedby': 'hint' })
    const [tip] = tips()
    expect(tip).toBeTruthy()
    expect(visible(tip)).toBe(false)
    expect(w.element.getAttribute('aria-describedby')).toBe(`hint ${tip!.id}`)
    expect(tip!.classList.contains('wk-tooltip')).toBe(true)
    w.unmount()
  })

  it('mouse: shows after the hover delay, hides after leaving', () => {
    const w = setup(() => ({ text: 'Save the file', delay: 300 }))
    w.element.dispatchEvent(pointer('pointerenter'))
    vi.advanceTimersByTime(299)
    expect(visible(tips()[0])).toBe(false)
    vi.advanceTimersByTime(1)
    expect(visible(tips()[0])).toBe(true)
    expect(tips()[0]!.textContent).toBe('Save the file')
    w.element.dispatchEvent(pointer('pointerleave'))
    vi.advanceTimersByTime(300)
    expect(visible(tips()[0])).toBe(false)
    w.unmount()
  })

  it('in a dialog, Escape first dismisses the tooltip only', async () => {
    const open = ref(true)
    const w = mount(
      defineComponent({
        setup: () => () =>
          h(WDialog, { open: open.value, 'onUpdate:open': (v: boolean) => (open.value = v), title: 'Save' }, () =>
            withDirectives(h('button', { class: 'trigger' }, 'Save'), [[vTooltip, 'Save the file']]),
          ),
      }),
      { attachTo: document.body },
    )
    await vi.advanceTimersByTimeAsync(50)
    const el = document.querySelector<HTMLElement>('.trigger')!
    vi.spyOn(el, 'matches').mockReturnValue(true) // :focus-visible
    el.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
    vi.advanceTimersByTime(0)
    expect(visible(tips()[0])).toBe(true)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await vi.advanceTimersByTimeAsync(200)
    expect(visible(tips()[0])).toBe(false)
    expect(open.value).toBe(true)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await vi.advanceTimersByTimeAsync(0)
    expect(open.value).toBe(false)
    w.unmount()
  })

  it('keyboard focus shows at once; Escape hides; pressing the trigger hides', () => {
    const w = setup(() => 'Save')
    const el = w.element as HTMLElement
    vi.spyOn(el, 'matches').mockReturnValue(true) // :focus-visible
    el.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
    vi.advanceTimersByTime(0)
    expect(visible(tips()[0])).toBe(true)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    vi.advanceTimersByTime(200)
    expect(visible(tips()[0])).toBe(false)
    el.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
    vi.advanceTimersByTime(0)
    el.dispatchEvent(pointer('pointerdown'))
    vi.advanceTimersByTime(200)
    expect(visible(tips()[0])).toBe(false)
    w.unmount()
  })

  it('click-focus (not :focus-visible) does not show it', () => {
    const w = setup(() => 'Save')
    vi.spyOn(w.element as HTMLElement, 'matches').mockReturnValue(false)
    w.element.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
    vi.advanceTimersByTime(10)
    expect(visible(tips()[0])).toBe(false)
    w.unmount()
  })

  it('touch: long-press shows it, and it hides 1.5 s after release; the long-press context menu is suppressed', () => {
    const w = setup(() => 'Save')
    w.element.dispatchEvent(pointer('pointerdown', { pointerType: 'touch' }))
    vi.advanceTimersByTime(500)
    expect(visible(tips()[0])).toBe(true)
    const menu = new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
    w.element.dispatchEvent(menu)
    expect(menu.defaultPrevented).toBe(true)
    w.element.dispatchEvent(pointer('pointerup', { pointerType: 'touch' }))
    vi.advanceTimersByTime(1400)
    expect(visible(tips()[0])).toBe(true)
    vi.advanceTimersByTime(300)
    expect(visible(tips()[0])).toBe(false)
    w.unmount()
  })

  it('text updates while open; empty text or `disabled` turns it off', async () => {
    const value = ref<TooltipValue>('One')
    const w = setup(() => value.value)
    w.element.dispatchEvent(pointer('pointerenter'))
    vi.advanceTimersByTime(400)
    value.value = 'Two'
    await nextTick()
    expect(tips()[0]!.textContent).toBe('Two')
    value.value = ''
    await nextTick()
    vi.advanceTimersByTime(200)
    expect(visible(tips()[0])).toBe(false)
    w.element.dispatchEvent(pointer('pointerenter'))
    vi.advanceTimersByTime(400)
    expect(visible(tips()[0])).toBe(false)
    value.value = { text: 'Three', disabled: true }
    await nextTick()
    w.element.dispatchEvent(pointer('pointerenter'))
    vi.advanceTimersByTime(400)
    expect(visible(tips()[0])).toBe(false)
    w.unmount()
  })

  it('places with the arg (flipping and shifting like the menus) and sets the side class', () => {
    const w = setup(() => 'Save', {}, 'bottom-start')
    vi.spyOn(w.element, 'getBoundingClientRect').mockReturnValue({ left: 100, top: 100, width: 80, height: 40, right: 180, bottom: 140, x: 100, y: 100, toJSON: () => ({}) })
    w.element.dispatchEvent(pointer('pointerenter'))
    vi.advanceTimersByTime(400)
    const tip = tips()[0]!
    expect(tip.classList.contains('wk-tooltip--bottom')).toBe(true)
    expect(tip.style.left).toBe('100px') // start-aligned
    expect(tip.style.top).toBe('148px') // bottom + 8 px offset
    w.unmount()
  })

  it('re-creates the nearest provider’s theme on the teleported surface', () => {
    const w = mount(
      defineComponent({ setup: () => () => h(WThemeProvider, { theme: 'dark', reducedMotion: 'always' }, () => withDirectives(h('button', { class: 'trigger' }), [[vTooltip, 'Hi']])) }),
      { attachTo: document.body },
    )
    w.find('.trigger').element.dispatchEvent(pointer('pointerenter'))
    vi.advanceTimersByTime(400)
    const tip = tips()[0]!
    expect(tip.getAttribute('data-wk-theme')).toBe('dark')
    expect(tip.getAttribute('data-wk-reduced-motion')).toBe('true')
    w.unmount()
  })

  it('unmount removes the surface, its listeners and its id from aria-describedby', () => {
    const w = setup(() => 'Save', { 'aria-describedby': 'hint' })
    const el = w.element as HTMLElement
    w.unmount()
    expect(tips()).toHaveLength(0)
    expect(el.getAttribute('aria-describedby')).toBe('hint')
  })

  it('keeps its id when the template re-renders a bound aria-describedby', async () => {
    const hint = ref('a')
    const w = mount(defineComponent({ setup: () => () => withDirectives(h('button', { 'aria-describedby': hint.value }), [[vTooltip, 'Save']]) }), { attachTo: document.body })
    hint.value = 'b'
    await nextTick()
    expect(w.element.getAttribute('aria-describedby')).toBe(`b ${tips()[0]!.id}`)
    w.unmount()
  })
})

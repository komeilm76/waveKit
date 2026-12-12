import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WColorPicker from '../../src/components/WColorPicker/WColorPicker.vue'

const mounted: Array<{ unmount: () => void }> = []
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  document.documentElement.removeAttribute('dir')
})

function setup(props: Record<string, unknown> = {}, initial: string | null = '#6750a4') {
  const value = ref<string | null>(initial)
  const changes: Array<string | null> = []
  const w = mount(
    defineComponent({
      setup: () => () =>
        h(WColorPicker, {
          ...props,
          modelValue: value.value,
          'onUpdate:modelValue': (v: string | null) => (value.value = v),
          onChange: (v: string | null) => changes.push(v),
        }),
    }),
    { attachTo: document.body },
  )
  mounted.push(w)
  const thumb = (label: string) => w.get(`[role="slider"][aria-label="${label}"]`)
  const key = async (label: string, k: string, extra: KeyboardEventInit = {}) => {
    const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...extra })
    thumb(label).element.dispatchEvent(e)
    await nextTick()
    return e.defaultPrevented
  }
  return { w, value, changes, thumb, key }
}

/** Give an element a layout box (jsdom has none). */
function box(el: Element, rect: { left: number; top: number; width: number; height: number }) {
  el.getBoundingClientRect = () => ({ ...rect, right: rect.left + rect.width, bottom: rect.top + rect.height, x: rect.left, y: rect.top, toJSON: () => ({}) }) as DOMRect
}
function pointer(el: Element, type: string, x: number, y: number, init: PointerEventInit = {}) {
  el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 1, isPrimary: true, pointerType: 'mouse', button: 0, ...init }))
}

describe('WColorPicker', () => {
  it('renders a named group with a 2D slider, a hue slider and a hex field', () => {
    const { w, thumb } = setup()
    expect(w.get('.wk-color-picker').attributes()).toMatchObject({ role: 'group', 'aria-label': 'Colour picker' })
    const area = thumb('Saturation and brightness')
    expect(area.attributes()).toMatchObject({ 'aria-roledescription': '2D slider', tabindex: '0', 'aria-valuemin': '0', 'aria-valuemax': '100' })
    expect(area.attributes('aria-valuetext')).toBe('Saturation 51%, Brightness 64%')
    expect(thumb('Hue').attributes()).toMatchObject({ 'aria-valuenow': '256', 'aria-valuetext': '256°', 'aria-valuemax': '360' })
    expect(w.find('[aria-label="Alpha"]').exists()).toBe(false)
    expect((w.get('input.wk-field__input').element as HTMLInputElement).value).toBe('#6750A4')
  })

  it('moves the square with the keyboard (steps, Shift, Page, Home / End) and emits change per key', async () => {
    const { key, value, changes, thumb } = setup({}, '#808080')
    // grey: saturation 0, brightness 50 %
    expect(await key('Saturation and brightness', 'ArrowRight')).toBe(true)
    expect(thumb('Saturation and brightness').attributes('aria-valuetext')).toBe('Saturation 1%, Brightness 50%')
    await key('Saturation and brightness', 'ArrowUp', { shiftKey: true })
    expect(thumb('Saturation and brightness').attributes('aria-valuetext')).toBe('Saturation 1%, Brightness 60%')
    await key('Saturation and brightness', 'PageDown')
    await key('Saturation and brightness', 'End')
    expect(thumb('Saturation and brightness').attributes('aria-valuetext')).toBe('Saturation 100%, Brightness 50%')
    expect(changes).toHaveLength(4)
    expect(changes.at(-1)).toBe(value.value)
    expect(await key('Saturation and brightness', 'a')).toBe(false)
  })

  it('flips the horizontal keys in RTL', async () => {
    document.documentElement.setAttribute('dir', 'rtl')
    const { key, thumb } = setup({}, '#808080')
    await key('Saturation and brightness', 'ArrowLeft')
    expect(thumb('Saturation and brightness').attributes('aria-valuetext')).toBe('Saturation 1%, Brightness 50%')
    await key('Hue', 'ArrowLeft', { shiftKey: true })
    expect(thumb('Hue').attributes('aria-valuenow')).toBe('10')
  })

  it('steps hue and alpha, Home / End to the ends', async () => {
    const { key, thumb, value } = setup({ alpha: true }, '#ff0000')
    await key('Hue', 'ArrowRight', { shiftKey: true })
    await key('Hue', 'PageUp')
    expect(thumb('Hue').attributes('aria-valuenow')).toBe('20')
    await key('Hue', 'End')
    expect(thumb('Hue').attributes('aria-valuenow')).toBe('360')
    await key('Alpha', 'PageDown')
    expect(thumb('Alpha').attributes('aria-valuetext')).toBe('90%')
    expect(value.value).toBe('#ff0000e6')
    await key('Alpha', 'Home')
    expect(value.value).toBe('#ff000000')
  })

  it('keeps the hue for a grey and hue + saturation at black', async () => {
    const { key, thumb } = setup({}, '#6750a4')
    for (let i = 0; i < 11; i++) await key('Saturation and brightness', 'ArrowLeft', { shiftKey: true })
    expect(thumb('Hue').attributes('aria-valuenow')).toBe('256')
    await key('Saturation and brightness', 'End')
    for (let i = 0; i < 11; i++) await key('Saturation and brightness', 'ArrowDown', { shiftKey: true })
    await key('Saturation and brightness', 'ArrowUp')
    expect(thumb('Hue').attributes('aria-valuenow')).toBe('256')
    expect(thumb('Saturation and brightness').attributes('aria-valuetext')).toBe('Saturation 100%, Brightness 1%')
  })

  it('drags the square: live updates, one change at the end', async () => {
    const { w, value, changes, thumb } = setup({}, '#ffffff')
    const area = w.get('.wk-color-picker__area').element
    box(area, { left: 0, top: 0, width: 200, height: 100 })
    pointer(area, 'pointerdown', 200, 0)
    await nextTick()
    expect(value.value).toBe('#ff0000')
    expect(w.get('.wk-color-picker__thumb').classes()).toContain('wk-color-picker__thumb--active')
    pointer(area, 'pointermove', 100, 50)
    await nextTick()
    expect(thumb('Saturation and brightness').attributes('aria-valuetext')).toBe('Saturation 50%, Brightness 50%')
    expect(changes).toEqual([])
    pointer(area, 'pointerup', 100, 50)
    await nextTick()
    expect(changes).toEqual([value.value])
    expect(document.activeElement).toBe(thumb('Saturation and brightness').element)
  })

  it('mirrors the square in RTL (saturation grows to the left)', async () => {
    document.documentElement.setAttribute('dir', 'rtl')
    const { w, thumb } = setup({}, '#ff0000')
    const area = w.get('.wk-color-picker__area').element
    box(area, { left: 0, top: 0, width: 200, height: 100 })
    pointer(area, 'pointerdown', 50, 0)
    pointer(area, 'pointerup', 50, 0)
    await nextTick()
    expect(thumb('Saturation and brightness').attributes('aria-valuetext')).toBe('Saturation 75%, Brightness 100%')
  })

  it('a cancelled drag reverts and does not commit', async () => {
    const { w, value, changes } = setup({}, '#ffffff')
    const area = w.get('.wk-color-picker__area').element
    box(area, { left: 0, top: 0, width: 200, height: 100 })
    pointer(area, 'pointerdown', 200, 100)
    await nextTick()
    expect(value.value).toBe('#000000')
    pointer(area, 'pointercancel', 200, 100)
    await nextTick()
    expect(value.value).toBe('#ffffff')
    expect(changes).toEqual([])
  })

  it('a release that never arrives does not lock the picker: the next press works', async () => {
    const { w, value, changes, thumb } = setup({}, '#ff0000')
    const area = w.get('.wk-color-picker__area').element
    const hue = w.get('.wk-color-picker__slider--hue').element
    box(area, { left: 0, top: 0, width: 200, height: 100 })
    box(hue, { left: 0, top: 120, width: 360, height: 24 })
    pointer(area, 'pointerdown', 100, 0) // its pointerup went to another window
    await nextTick()
    expect(value.value).toBe('#ff8080')
    pointer(hue, 'pointerdown', 120, 132)
    pointer(hue, 'pointerup', 120, 132)
    await nextTick()
    expect(thumb('Hue').attributes('aria-valuenow')).toBe('120')
    expect(changes).toEqual(['#ff8080', value.value])
    expect(w.findAll('.wk-color-picker__thumb--active')).toHaveLength(0)
  })

  it('a second finger during a drag is ignored; a lost capture ends the drag', async () => {
    const { w, value, changes } = setup({}, '#ffffff')
    const area = w.get('.wk-color-picker__area').element
    const hue = w.get('.wk-color-picker__slider--hue').element
    box(area, { left: 0, top: 0, width: 200, height: 100 })
    box(hue, { left: 0, top: 120, width: 360, height: 24 })
    pointer(area, 'pointerdown', 200, 0, { pointerType: 'touch', pointerId: 5 })
    pointer(hue, 'pointerdown', 120, 132, { pointerType: 'touch', pointerId: 6, isPrimary: false })
    pointer(hue, 'pointerup', 120, 132, { pointerType: 'touch', pointerId: 6, isPrimary: false })
    await nextTick()
    expect(value.value).toBe('#ff0000')
    pointer(area, 'lostpointercapture', 200, 0, { pointerType: 'touch', pointerId: 5 })
    await nextTick()
    expect(changes).toEqual(['#ff0000'])
    expect(w.findAll('.wk-color-picker__thumb--active')).toHaveLength(0)
  })

  it('without pointer capture a press still jumps and commits (no drag left behind)', async () => {
    const { w, value, changes } = setup({}, '#ffffff')
    const area = w.get('.wk-color-picker__area').element as HTMLElement
    box(area, { left: 0, top: 0, width: 200, height: 100 })
    area.setPointerCapture = () => {
      throw new DOMException('No active pointer', 'NotFoundError')
    }
    pointer(area, 'pointerdown', 200, 0)
    await nextTick()
    expect(value.value).toBe('#ff0000')
    expect(changes).toEqual(['#ff0000'])
    pointer(area, 'pointerdown', 0, 100)
    await nextTick()
    expect(value.value).toBe('#000000')
  })

  it('a touch press on a slider waits: a vertical move is a scroll, a tap jumps', async () => {
    const { w, value, changes } = setup({}, '#ff0000')
    const hue = w.get('.wk-color-picker__slider--hue').element
    box(hue, { left: 0, top: 0, width: 360, height: 24 })
    pointer(hue, 'pointerdown', 180, 12, { pointerType: 'touch' })
    pointer(hue, 'pointermove', 182, 60, { pointerType: 'touch' })
    pointer(hue, 'pointerup', 182, 60, { pointerType: 'touch' })
    await nextTick()
    expect(value.value).toBe('#ff0000')
    pointer(hue, 'pointerdown', 120, 12, { pointerType: 'touch' })
    pointer(hue, 'pointerup', 120, 12, { pointerType: 'touch' })
    await nextTick()
    expect(value.value).toBe('#00ff00')
    expect(changes).toEqual(['#00ff00'])
  })

  it('applies a typed hex as soon as it is complete, shorthand on Enter, and rejects nonsense', async () => {
    const { w, value, changes } = setup()
    const input = w.get('input.wk-field__input')
    await input.setValue('#00ff00')
    expect(value.value).toBe('#00ff00')
    expect(changes).toEqual(['#00ff00'])
    await input.setValue('#f80')
    expect(value.value).toBe('#00ff00')
    await input.trigger('keydown', { key: 'Enter' })
    expect(value.value).toBe('#ff8800')
    await input.setValue('#12')
    await input.trigger('blur')
    expect(w.text()).toContain('Enter a hex colour like #6750A4')
    expect(value.value).toBe('#ff8800')
  })

  it('outputs rgb and hsl, and accepts any CSS colour in', async () => {
    const a = setup({ format: 'rgb' }, '#ff0000')
    await a.key('Hue', 'End')
    expect(a.value.value).toBe('rgb(255 0 0)')
    const b = setup({ format: 'hsl', alpha: true }, 'rgb(0 0 255 / 0.5)')
    await b.key('Hue', 'ArrowRight')
    expect(b.value.value).toBe('hsl(241 100% 50% / 0.5)')
  })

  it('an emitted value coming back does not move the thumbs', async () => {
    const { key, thumb, value } = setup({}, '#808080')
    await key('Hue', 'PageUp') // a grey: only the hue changes, the colour doesn't
    expect(value.value).toBe('#808080')
    expect(thumb('Hue').attributes('aria-valuenow')).toBe('10')
  })

  it('swatches: a listbox with one tab stop, selection by click and Enter', async () => {
    const { w, value, changes } = setup({ swatches: ['#ff0000', { value: '#00ff00', label: 'Green' }, '#0000ff'] }, '#0000ff')
    const list = w.get('[role="listbox"]')
    expect(list.attributes('aria-label')).toBe('Swatches')
    const options = w.findAll('[role="option"]')
    expect(options.map((o) => o.attributes('aria-selected'))).toEqual(['false', 'false', 'true'])
    expect(options[1]!.attributes('aria-label')).toBe('Green')
    await nextTick()
    expect(options.map((o) => o.attributes('tabindex'))).toEqual(['-1', '-1', '0'])
    await options[0]!.trigger('click')
    expect(value.value).toBe('#ff0000')
    await options[1]!.trigger('keydown', { key: 'Enter' })
    expect(value.value).toBe('#00ff00')
    expect(changes).toEqual(['#ff0000', '#00ff00'])
  })

  it('read-only: focusable and announced, nothing changes', async () => {
    const { w, key, value, changes, thumb } = setup({ readonly: true, swatches: ['#ff0000'] })
    expect(thumb('Hue').attributes()).toMatchObject({ tabindex: '0', 'aria-readonly': 'true' })
    expect(await key('Hue', 'ArrowRight')).toBe(true)
    const area = w.get('.wk-color-picker__area').element
    box(area, { left: 0, top: 0, width: 200, height: 100 })
    pointer(area, 'pointerdown', 0, 0)
    await w.get('[role="option"]').trigger('click')
    expect(value.value).toBe('#6750a4')
    expect(changes).toEqual([])
    expect(w.get('input.wk-field__input').attributes('readonly')).toBeDefined()
    expect(w.get('[role="listbox"]').attributes('aria-readonly')).toBe('true')
  })

  it('disabled: nothing focusable or changeable', async () => {
    const { w, value, thumb } = setup({ disabled: true, swatches: ['#ff0000'] })
    expect(w.get('.wk-color-picker').attributes('aria-disabled')).toBe('true')
    expect(thumb('Hue').attributes()).toMatchObject({ tabindex: '-1', 'aria-disabled': 'true' })
    expect(w.get('input.wk-field__input').attributes('disabled')).toBeDefined()
    await w.get('[role="option"]').trigger('click')
    expect(value.value).toBe('#6750a4')
  })

  it('loading: a progress line and aria-busy, still usable', async () => {
    const { w, key, value } = setup({ loading: true })
    expect(w.get('.wk-color-picker').attributes('aria-busy')).toBe('true')
    expect(w.find('.wk-color-picker__progress').exists()).toBe(true)
    await key('Hue', 'ArrowRight')
    expect(value.value).not.toBe('#6750a4')
  })

  it('a null model shows an empty hex field; any move sets a value', async () => {
    const { w, key, value } = setup({}, null)
    expect((w.get('input.wk-field__input').element as HTMLInputElement).value).toBe('')
    await key('Saturation and brightness', 'ArrowDown')
    expect(value.value).toBe('#fcfcfc')
  })

  it('hide parts, the actions slot and the hidden form input', () => {
    const w = mount(WColorPicker, { props: { modelValue: '#ff0000', hideArea: true, hideInputs: true, name: 'brand', label: 'Brand colour' }, slots: { actions: () => h('button', 'OK') } })
    mounted.push(w)
    expect(w.find('.wk-color-picker__area').exists()).toBe(false)
    expect(w.find('input.wk-field__input').exists()).toBe(false)
    expect(w.find('[aria-label="Hue"]').exists()).toBe(true)
    expect(w.get('.wk-color-picker__actions').text()).toBe('OK')
    expect(w.get('input[type=hidden]').attributes()).toMatchObject({ name: 'brand', value: '#ff0000' })
    expect(w.attributes('aria-label')).toBe('Brand colour')
  })

  it('emits one focus and one blur for the whole picker', async () => {
    const focus: string[] = []
    const w = mount(WColorPicker, { props: { modelValue: '#ff0000', onFocus: () => focus.push('in'), onBlur: () => focus.push('out') }, attachTo: document.body })
    mounted.push(w)
    const [area, hue] = w.findAll('[role="slider"]').map((s) => s.element as HTMLElement)
    area!.focus()
    hue!.focus()
    hue!.blur()
    await nextTick()
    expect(focus).toEqual(['in', 'out'])
  })

  it('localises every label', () => {
    const w = mount(WColorPicker, { props: { modelValue: '#ff0000', alpha: true, swatches: ['#000'], labels: { area: 'Sättigung und Helligkeit', saturation: 'Sättigung', brightness: 'Helligkeit', hue: 'Farbton', alpha: 'Deckkraft', hex: 'Hex-Wert', swatches: 'Farbfelder' } } })
    mounted.push(w)
    expect(w.get('[aria-label="Sättigung und Helligkeit"]').attributes('aria-valuetext')).toBe('Sättigung 100%, Helligkeit 100%')
    expect(w.find('[aria-label="Farbton"]').exists()).toBe(true)
    expect(w.find('[aria-label="Deckkraft"]').exists()).toBe(true)
    expect(w.find('[aria-label="Farbfelder"]').exists()).toBe(true)
    expect(w.text()).toContain('Hex-Wert')
  })
})

import { mount } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WSwitch from '../../src/components/WSwitch/WSwitch.vue'

describe('WSwitch', () => {
  it('has role=switch and reflects state in aria-checked', async () => {
    const w = mount(WSwitch, { props: { modelValue: false, label: 'Wi-Fi' } })
    const sw = w.get('[role="switch"]')
    expect(sw.attributes('aria-checked')).toBe('false')
    await w.setProps({ modelValue: true })
    expect(sw.attributes('aria-checked')).toBe('true')
  })

  it('toggles on click and emits update:modelValue + change', async () => {
    const w: ReturnType<typeof mount> = mount(WSwitch, { props: { modelValue: false, 'onUpdate:modelValue': (v: unknown) => w.setProps({ modelValue: v }) } })
    await w.get('[role="switch"]').trigger('click')
    expect(w.emitted('update:modelValue')?.[0]).toEqual([true])
    expect(w.emitted('change')?.[0]).toEqual([true])
  })

  it('is labelled natively by its visible label (label[for]), so tapping the text toggles too', async () => {
    const w = mount(WSwitch, { props: { label: 'Dark mode' } })
    const sw = w.get('[role="switch"]')
    const label = w.get('label')
    expect(label.attributes('for')).toBe(sw.attributes('id'))
    expect(label.text()).toContain('Dark mode')
  })

  it('does not toggle when disabled', async () => {
    const w = mount(WSwitch, { props: { disabled: true } })
    await w.get('[role="switch"]').trigger('click')
    expect(w.emitted('update:modelValue')).toBeUndefined()
  })

  it('renders a hidden input for native forms when name is set', () => {
    const w = mount(WSwitch, { props: { name: 'notify', modelValue: true } })
    const input = w.find('input[type="hidden"], input[name="notify"]')
    expect(input.exists()).toBe(true)
  })

  it('native forms: submits `value` only while on and enabled — like a checkbox', async () => {
    const on = ref(false)
    const disabled = ref(false)
    const w = mount(
      defineComponent({
        setup: () => () =>
          h('form', [h(WSwitch, { name: 'notify', value: 'yes', modelValue: on.value, disabled: disabled.value, 'onUpdate:modelValue': (v: unknown) => (on.value = v as boolean) })]),
      }),
      { attachTo: document.body },
    )
    const data = () => [...new FormData(w.element as HTMLFormElement).entries()]
    expect(data()).toEqual([]) // off: nothing (was `notify=`)
    await w.get('[role="switch"]').trigger('click')
    expect(data()).toEqual([['notify', 'yes']])
    disabled.value = true
    await nextTick()
    expect(data()).toEqual([]) // disabled controls are not submitted
    w.unmount()
  })

  it('form reset returns to the initial value', async () => {
    const on = ref(true)
    const changes: unknown[] = []
    const w = mount(
      defineComponent({
        setup: () => () =>
          h('form', [h(WSwitch, { name: 'n', modelValue: on.value, 'onUpdate:modelValue': (v: unknown) => (on.value = v as boolean), onChange: (v: unknown) => changes.push(v) })]),
      }),
      { attachTo: document.body },
    )
    await w.get('[role="switch"]').trigger('click')
    expect(on.value).toBe(false)
    ;(w.element as HTMLFormElement).reset()
    await nextTick()
    expect(on.value).toBe(true)
    expect(changes).toEqual([false, true])
    expect(w.get('[role="switch"]').attributes('aria-checked')).toBe('true')
    w.unmount()
  })

  it('trueValue / falseValue model other values', async () => {
    const v = ref<string>('no')
    const w = mount(
      defineComponent({
        setup: () => () => h(WSwitch, { trueValue: 'yes', falseValue: 'no', modelValue: v.value, 'onUpdate:modelValue': (x: unknown) => (v.value = x as string) }),
      }),
    )
    const sw = w.get('[role="switch"]')
    expect(sw.attributes('aria-checked')).toBe('false')
    await sw.trigger('click')
    expect(v.value).toBe('yes')
    expect(sw.attributes('aria-checked')).toBe('true')
    await sw.trigger('click')
    expect(v.value).toBe('no')
    v.value = 'maybe' // neither: off
    await nextTick()
    expect(sw.attributes('aria-checked')).toBe('false')
  })

  it('readonly and loading: focusable, announced, but cannot be changed (click, drag)', async () => {
    for (const p of [{ readonly: true }, { loading: true }]) {
      const w = mount(WSwitch, { props: { modelValue: false, ...p } })
      const sw = w.get('[role="switch"]')
      expect(sw.attributes('disabled')).toBeUndefined() // stays in the tab order
      if ('readonly' in p) expect(sw.attributes('aria-readonly')).toBe('true')
      else {
        expect(sw.attributes('aria-busy')).toBe('true')
        expect(w.find('.wk-switch__spinner').exists()).toBe(true)
      }
      await sw.trigger('click')
      await sw.trigger('pointerdown', { clientX: 0, pointerId: 1, pointerType: 'mouse' })
      await sw.trigger('pointermove', { clientX: 40, pointerId: 1, pointerType: 'mouse' })
      await sw.trigger('pointerup', { clientX: 40, pointerId: 1, pointerType: 'mouse' })
      expect(w.emitted('update:modelValue')).toBeUndefined()
    }
  })

  it('helper is support text linked by aria-describedby; an error message replaces it', async () => {
    const w = mount(WSwitch, { props: { label: 'Sync', helper: 'Uses mobile data', id: 's' } })
    const sw = w.get('[role="switch"]')
    expect(sw.attributes('aria-describedby')).toBe('s-hint')
    expect(w.get('#s-hint').text()).toBe('Uses mobile data')
    expect(w.get('#s-hint').classes()).not.toContain('wk-support-text--error')
    await w.setProps({ error: 'Required' })
    expect(sw.attributes('aria-describedby')).toBe('s-error')
    expect(w.find('#s-hint').exists()).toBe(false)
    expect(w.get('#s-error').classes()).toContain('wk-support-text--error')
    // support text is not part of the label's accessible name
    expect(w.get('#s-error').attributes('aria-hidden')).toBe('true')
  })

  it('hint is the deprecated alias of helper (helper wins when both are set)', () => {
    const old = mount(WSwitch, { props: { label: 'Sync', hint: 'Uses mobile data', id: 'a' } })
    expect(old.get('#a-hint').text()).toBe('Uses mobile data')
    expect(old.get('[role="switch"]').attributes('aria-describedby')).toBe('a-hint')
    const both = mount(WSwitch, { props: { label: 'Sync', helper: 'New', hint: 'Old', id: 'b' } })
    expect(both.get('#b-hint').text()).toBe('New')
  })

  it('stylesheet: no hover halo while read-only / loading; the spinner keeps turning under reduced motion', () => {
    const css = readFileSync(join(__dirname, '../../../core/src/styles/components/switch.css'), 'utf8')
    expect(css).toMatch(/:not\(\.wk-switch--disabled, \.wk-switch--readonly, \.wk-switch--loading\):hover/)
    expect(css).not.toMatch(/\.wk-switch__spinner\s*\{\s*animation:\s*none/)
  })

  it('size / orientation / variant: classes only when non-default (default DOM unchanged)', () => {
    const plain = mount(WSwitch).get('.wk-switch')
    expect(plain.classes()).toEqual(['wk-switch', 'wk-switch--md'])
    for (const size of ['xs', 'sm', 'lg', 'xl'] as const) expect(mount(WSwitch, { props: { size } }).get('.wk-switch').classes()).toContain(`wk-switch--${size}`)
    const w = mount(WSwitch, { props: { orientation: 'vertical', variant: 'outset' } })
    expect(w.get('.wk-switch').classes()).toEqual(expect.arrayContaining(['wk-switch--vertical', 'wk-switch--outset']))
    // role=switch has no aria-orientation
    expect(w.get('[role="switch"]').attributes('aria-orientation')).toBeUndefined()
  })

  const drag = async (w: ReturnType<typeof mount>, axis: 'x' | 'y', to: number) => {
    const sw = w.get('.wk-switch__track')
    const at = (v: number) => ({ [axis === 'x' ? 'clientX' : 'clientY']: v, pointerId: 1, pointerType: 'mouse' })
    await sw.trigger('pointerdown', at(100))
    await sw.trigger('pointermove', at(100 + to / 2))
    await sw.trigger('pointermove', at(100 + to))
    const transform = (w.get('.wk-switch__thumb').element as HTMLElement).style.transform
    await sw.trigger('pointerup', at(100 + to))
    return transform
  }

  it('vertical: dragging up turns it on, down turns it off; the thumb follows on the block axis', async () => {
    const w = mount(WSwitch, { props: { modelValue: false, orientation: 'vertical' } })
    expect(await drag(w, 'y', -16)).toBe('translateY(-16px)')
    expect(w.emitted('update:modelValue')![0]).toEqual([true])
    await w.setProps({ modelValue: true })
    expect(await drag(w, 'y', 16)).toBe('translateY(-4px)')
    expect(w.emitted('update:modelValue')![1]).toEqual([false])
    // a horizontal swipe does nothing on a vertical switch
    const w2 = mount(WSwitch, { props: { modelValue: false, orientation: 'vertical' } })
    await drag(w2, 'x', 30)
    expect(w2.emitted('update:modelValue')).toBeUndefined()
  })

  it('drag travel follows size and variant (clamped at the end of the track)', async () => {
    const lg = mount(WSwitch, { props: { modelValue: false, size: 'lg' } })
    expect(await drag(lg, 'x', 60)).toBe('translateX(calc(24px * var(--_dir, 1)))')
    const outset = mount(WSwitch, { props: { modelValue: false, variant: 'outset' } })
    expect(await drag(outset, 'x', 60)).toBe('translateX(calc(16px * var(--_dir, 1)))')
    expect(outset.emitted('update:modelValue')![0]).toEqual([true])
  })

  it('stylesheet: sizes, vertical and outset geometry; the icon swap animates', () => {
    const css = readFileSync(join(__dirname, '../../../core/src/styles/components/switch.css'), 'utf8')
    for (const size of ['xs', 'sm', 'lg', 'xl']) expect(css).toContain(`.wk-switch--${size} {`)
    // travel is derived from the geometry, never hard-coded per size
    expect(css).toMatch(/--_travel:\s*calc\(var\(--_w\) - var\(--_knob\)\)/)
    // vertical: on = up, on the block axis (no RTL flip), and vertical drags aren't eaten by scrolling
    expect(css).toMatch(/\.wk-switch--vertical\.wk-switch--on \.wk-switch__thumb \{ transform: translateY\(calc\(var\(--_travel\) \* -1\)\)/)
    expect(css).toMatch(/\.wk-switch--vertical \.wk-switch__track \{[^}]*touch-action: pan-x pinch-zoom/)
    // outset: the thumb overhangs a thinner track, and the track reserves room for it
    expect(css).toMatch(/\.wk-switch--outset \{[^}]*--_knob: 20px/)
    expect(css).toMatch(/\.wk-switch--outset \.wk-switch__track \{[^}]*margin-block: calc\(\(var\(--_knob\) - var\(--_h\)\) \/ 2\)/)
    expect(css).toMatch(/@starting-style \{ \.wk-switch__icon > path/)
    expect(css).toMatch(/\.wk-switch__thumb, \.wk-switch__handle, \.wk-switch__icon > path \{ transition-duration: 0ms/)
  })

  it('shape="square": a class only when set (default DOM unchanged); corners scale with the track', () => {
    expect(mount(WSwitch).get('.wk-switch').classes()).toEqual(['wk-switch', 'wk-switch--md'])
    const w = mount(WSwitch, { props: { shape: 'square', variant: 'outset' } })
    expect(w.get('.wk-switch').classes()).toEqual(expect.arrayContaining(['wk-switch--square', 'wk-switch--outset']))
    const css = readFileSync(join(__dirname, '../../../core/src/styles/components/switch.css'), 'utf8')
    // md: Vuetify's 6 px track / 4 px thumb (32 px track × 0.1875 / 0.125)
    expect(css).toMatch(/\.wk-switch--square \{ --_track-r: calc\(var\(--_h\) \* 0\.1875\); --_handle-r: calc\(var\(--_h\) \* 0\.125\); \}/)
    expect(css).toMatch(/\.wk-switch--square \.wk-switch__track \{ border-radius: var\(--_track-r\); \}/)
    expect(css).toMatch(/\.wk-switch--square \.wk-switch__handle \{ border-radius: var\(--_handle-r\); \}/)
    expect(css).toMatch(/\.wk-switch--outset\.wk-switch--square \{ --_track-r: [^}]+--_handle-r: calc\(var\(--_knob\) \* 0\.2\); \}/)
  })

  describe('indeterminate', () => {
    it('is announced as a mixed checkbox (ARIA has no mixed switch), with the dash, and never as "on"', () => {
      const w = mount(WSwitch, { props: { modelValue: true, indeterminate: true } })
      const sw = w.get('.wk-switch__track')
      expect(sw.attributes('role')).toBe('checkbox')
      expect(sw.attributes('aria-checked')).toBe('mixed')
      expect(w.get('.wk-switch').classes()).toContain('wk-switch--indeterminate')
      expect(w.get('.wk-switch').classes()).not.toContain('wk-switch--on')
      expect(w.find('.wk-switch__icon--mixed').exists()).toBe(true)
    })

    it('a click picks a side (like a native mixed checkbox) and ends the mixed state', async () => {
      const w: ReturnType<typeof mount> = mount(WSwitch, {
        props: { modelValue: false, indeterminate: true, 'onUpdate:indeterminate': (v: unknown) => w.setProps({ indeterminate: v }) },
      })
      await w.get('.wk-switch__track').trigger('click')
      expect(w.emitted('update:modelValue')![0]).toEqual([true])
      expect(w.emitted('update:indeterminate')![0]).toEqual([false])
      expect(w.get('.wk-switch__track').attributes('role')).toBe('switch')
      expect(w.find('.wk-switch__icon--mixed').exists()).toBe(false)
    })

    it('dragging from the middle: landing on the side the model already holds still ends it (no change event)', async () => {
      const w = mount(WSwitch, { props: { modelValue: false, indeterminate: true } })
      // the thumb starts mid-track (travel 20 / 2) and is dragged off to the off end
      expect(await drag(w, 'x', -30)).toBe('translateX(calc(0px * var(--_dir, 1)))')
      expect(w.emitted('update:indeterminate')![0]).toEqual([false])
      expect(w.emitted('update:modelValue')).toBeUndefined()
      expect(w.emitted('change')).toBeUndefined()
      const w2 = mount(WSwitch, { props: { modelValue: false, indeterminate: true } })
      expect(await drag(w2, 'x', 4)).toBe('translateX(calc(14px * var(--_dir, 1)))')
      expect(w2.emitted('update:modelValue')![0]).toEqual([true])
    })

    it('disabled / read-only / loading keep it mixed', async () => {
      for (const lock of ['disabled', 'readonly', 'loading']) {
        const w = mount(WSwitch, { props: { indeterminate: true, [lock]: true } })
        await w.get('.wk-switch__track').trigger('click')
        expect(w.emitted('update:indeterminate')).toBeUndefined()
      }
    })

    it('stylesheet: thumb mid-track (also vertical), smaller and flat', () => {
      const css = readFileSync(join(__dirname, '../../../core/src/styles/components/switch.css'), 'utf8')
      expect(css).toMatch(/\.wk-switch--indeterminate \.wk-switch__thumb \{ transform: translateX\(calc\(var\(--_travel\) \/ 2 \* var\(--_dir, 1\)\)\); \}/)
      expect(css).toMatch(/\.wk-switch--vertical\.wk-switch--indeterminate \.wk-switch__thumb \{ transform: translateY\(calc\(var\(--_travel\) \/ -2\)\); \}/)
      expect(css).toMatch(/\.wk-switch--indeterminate \.wk-switch__track \.wk-switch__handle \{[^}]*inline-size: calc\(var\(--_dot-on\) \* 0\.75\);[^}]*box-shadow: none;/)
    })
  })

  describe('liquid glass', () => {
    it('the knob squashes and stretches through its travel while the value change springs (iOS 26)', async () => {
      const w = mount(WSwitch, { props: { modelValue: false, 'onUpdate:modelValue': (v: unknown) => w.setProps({ modelValue: v }), glass: true, label: 'Wi-Fi' } })
      await w.get('[role="switch"]').trigger('click')
      expect(w.classes()).toContain('wk-switch--moving')
      await new Promise((r) => setTimeout(r, 600))
      expect(w.classes()).not.toContain('wk-switch--moving')
    })

    it('does not stretch without glass; the navigation core carries no ripple at all (the press is the glass, not Material)', async () => {
      const w = mount(WSwitch, { props: { modelValue: false, 'onUpdate:modelValue': (v: unknown) => w.setProps({ modelValue: v }), label: 'Wi-Fi' } })
      await w.get('[role="switch"]').trigger('click')
      expect(w.classes()).not.toContain('wk-switch--moving')
      const core = readFileSync(join(__dirname, '../../src/components/WNavigation/WNavCore.vue'), 'utf8')
      expect(core).not.toContain('useRipple')
    })
  })
})


/**
 * Liquid Glass on the form controls (docs/Knowledge/liquid-glass.md §19): the interactive field
 * (hover light, press bloom and swell, the error wobble), the glass checkbox and radio (bead, press
 * lens), and the CSS contracts a DOM test cannot see.
 */
import { mount, type VueWrapper } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { h, nextTick } from 'vue'
import WButtonGroup from '../../src/components/WButtonGroup/WButtonGroup.vue'
import WCheckbox from '../../src/components/WCheckbox/WCheckbox.vue'
import WCombobox from '../../src/components/WCombobox/WCombobox.vue'
import WConfirmEdit from '../../src/components/WConfirmEdit/WConfirmEdit.vue'
import WDateRangePicker from '../../src/components/WDateRangePicker/WDateRangePicker.vue'
import WFileUpload from '../../src/components/WFileUpload/WFileUpload.vue'
import { clearGlassMapCache } from '../../src/components/WGlass/cache.ts'
import WNumberInput from '../../src/components/WNumberInput/WNumberInput.vue'
import WOtpInput from '../../src/components/WOtpInput/WOtpInput.vue'
import WRadio from '../../src/components/WRadio/WRadio.vue'
import WRadioGroup from '../../src/components/WRadioGroup/WRadioGroup.vue'
import WRating from '../../src/components/WRating/WRating.vue'
import WScrollField from '../../src/components/WScrollField/WScrollField.vue'
import WSelect from '../../src/components/WSelect/WSelect.vue'
import WTextField from '../../src/components/WTextField/WTextField.vue'
import WThemeProvider from '../../src/components/WThemeProvider/WThemeProvider.vue'
import { FIELD_WOBBLE_MS } from '../../src/utils/field.ts'
import { pointer } from '../helpers.ts'

const styles = join(__dirname, '../../../core/src/styles')
const css = (name: string) => readFileSync(join(styles, name), 'utf8')

const mounted: VueWrapper[] = []
function track<T extends VueWrapper>(w: T): T {
  mounted.push(w)
  return w
}
beforeEach(() => clearGlassMapCache())
afterEach(() => {
  while (mounted.length) mounted.pop()!.unmount()
  vi.useRealTimers()
})

describe('interactive glass fields', () => {
  it.each([
    ['WTextField', () => mount(WTextField, { props: { label: 'Name', glass: true } })],
    ['WNumberInput', () => mount(WNumberInput, { props: { label: 'Qty', glass: true } })],
    ['WSelect', () => mount(WSelect, { props: { label: 'Fruit', options: ['Apple'], glass: true } })],
    ['WCombobox', () => mount(WCombobox, { props: { label: 'City', options: ['Lisbon'], glass: true } })],
  ])('%s: hover lights and a press swells its glass container until release', async (_, make) => {
    const w = track(make())
    const c = w.get('.wk-field__container').element as HTMLElement
    c.dispatchEvent(pointer('pointerenter', { bubbles: false }))
    expect(c.hasAttribute('data-glass-hover')).toBe(true)
    c.dispatchEvent(pointer('pointerdown', { button: 0 }))
    expect(c.hasAttribute('data-glass-press')).toBe(true)
    expect(c.style.getPropertyValue('--_swell')).not.toBe('')
    window.dispatchEvent(pointer('pointerup'))
    expect(c.hasAttribute('data-glass-press')).toBe(false)
    c.dispatchEvent(pointer('pointerleave', { bubbles: false }))
    expect(c.hasAttribute('data-glass-hover')).toBe(false)
  })

  it('a touch never leaves a hover light; a plain (non-glass) field writes nothing', () => {
    const g = track(mount(WTextField, { props: { label: 'Name', glass: true } }))
    const c = g.get('.wk-field__container').element as HTMLElement
    c.dispatchEvent(pointer('pointerenter', { bubbles: false, pointerType: 'touch' }))
    expect(c.hasAttribute('data-glass-hover')).toBe(false)
    const p = track(mount(WTextField, { props: { label: 'Name' } }))
    const pc = p.get('.wk-field__container').element as HTMLElement
    pc.dispatchEvent(pointer('pointerenter', { bubbles: false }))
    pc.dispatchEvent(pointer('pointerdown', { button: 0 }))
    expect(pc.hasAttribute('data-glass-hover')).toBe(false)
    expect(pc.hasAttribute('data-glass-press')).toBe(false)
  })

  it('a disabled or read-only glass field does not answer the pointer', () => {
    for (const props of [{ disabled: true }, { readonly: true }]) {
      const w = track(mount(WTextField, { props: { label: 'Name', glass: true, ...props } }))
      const c = w.get('.wk-field__container').element as HTMLElement
      c.dispatchEvent(pointer('pointerenter', { bubbles: false }))
      c.dispatchEvent(pointer('pointerdown', { button: 0 }))
      expect(c.hasAttribute('data-glass-hover')).toBe(false)
      expect(c.hasAttribute('data-glass-press')).toBe(false)
    }
  })

  it('an error appearing on an idle glass field wobbles it once (no shake); a plain field shakes', async () => {
    vi.useFakeTimers()
    const g = track(mount(WTextField, { props: { label: 'E-mail', glass: true } }))
    await g.setProps({ error: 'Enter a valid e-mail address' })
    expect(g.classes()).toContain('wk-field--wobble')
    expect(g.find('.wk-animate--shake-x').exists()).toBe(false)
    vi.advanceTimersByTime(FIELD_WOBBLE_MS)
    await nextTick()
    expect(g.classes()).not.toContain('wk-field--wobble')
    const p = track(mount(WTextField, { props: { label: 'E-mail' } }))
    await p.setProps({ error: 'Enter a valid e-mail address' })
    expect(p.classes()).not.toContain('wk-field--wobble')
  })

  it('an error cleared mid-wobble stops it; a focused field (being typed in) does not wobble', async () => {
    vi.useFakeTimers()
    const w = track(mount(WTextField, { props: { label: 'E-mail', glass: true } }))
    await w.setProps({ error: 'Required' })
    await w.setProps({ error: undefined })
    expect(w.classes()).not.toContain('wk-field--wobble')
    const f = track(mount(WTextField, { props: { label: 'E-mail', glass: true }, attachTo: document.body }))
    await f.get('input').trigger('focus')
    await f.setProps({ error: 'Required' })
    expect(f.classes()).toContain('wk-field--focused')
    expect(f.classes()).not.toContain('wk-field--wobble')
  })
})

describe('glass checkbox and radio', () => {
  it('WCheckbox glass: a bead with a press lens; the ripple gives way; dark adds its class', () => {
    const w = track(mount(WCheckbox, { props: { label: 'Wi-Fi', glass: true } }))
    expect(w.classes()).toContain('wk-checkbox--glass')
    const b = w.get('.wk-checkbox__bubble')
    expect(b.classes()).toContain('wk-glass')
    expect(b.element.tagName).toBe('SPAN')
    expect(b.attributes('aria-hidden')).toBe('true')
    const d = track(mount(WCheckbox, { props: { label: 'Wi-Fi', glass: 'dark' } }))
    expect(d.classes()).toEqual(expect.arrayContaining(['wk-checkbox--glass', 'wk-checkbox--glass-dark']))
    const p = track(mount(WCheckbox, { props: { label: 'Wi-Fi' } }))
    expect(p.find('.wk-checkbox__bubble').exists()).toBe(false)
    expect(p.classes()).not.toContain('wk-checkbox--glass')
  })

  it('WCheckbox follows the site-wide setting and `glass: false` opts out', () => {
    const on = track(mount({ render: () => h(WThemeProvider, { glass: true }, () => [h(WCheckbox, { label: 'A' }), h(WCheckbox, { label: 'B', glass: false })]) }))
    const boxes = on.findAll('.wk-checkbox')
    expect(boxes[0]!.classes()).toContain('wk-checkbox--glass')
    expect(boxes[1]!.classes()).not.toContain('wk-checkbox--glass')
  })

  it('WRadioGroup glass scopes its radios (a radio’s own prop wins); dark tints the label and helper', () => {
    const w = track(
      mount({
        render: () =>
          h(WRadioGroup, { label: 'Delivery', helper: 'Soon', glass: 'dark', modelValue: 'a' }, () => [
            h(WRadio, { value: 'a', label: 'A' }),
            h(WRadio, { value: 'b', label: 'B', glass: false }),
          ]),
      }),
    )
    expect(w.get('.wk-radio-group').classes()).toContain('wk-radio-group--glass-dark')
    const radios = w.findAll('.wk-radio')
    expect(radios[0]!.classes()).toEqual(expect.arrayContaining(['wk-radio--glass', 'wk-radio--glass-dark', 'wk-radio--checked']))
    expect(radios[0]!.find('.wk-radio__bubble.wk-glass').exists()).toBe(true)
    expect(radios[1]!.classes()).not.toContain('wk-radio--glass')
    expect(radios[1]!.find('.wk-radio__bubble').exists()).toBe(false)
  })

  it('WRadio alone takes `glass`; without it there is no lens', () => {
    const w = track(mount(WRadio, { props: { value: 'a', label: 'A', glass: true } }))
    expect(w.classes()).toContain('wk-radio--glass')
    expect(w.classes()).not.toContain('wk-radio--glass-dark')
    const p = track(mount(WRadio, { props: { value: 'a', label: 'A' } }))
    expect(p.find('.wk-radio__bubble').exists()).toBe(false)
  })
})

describe('form glass CSS contracts', () => {
  const field = css('components/field.css')
  const cb = css('components/checkbox.css')
  const rd = css('components/radio.css')

  it('field: the pointer light is a registered length that grows on press, never transitions under reduced motion', () => {
    expect(field).toMatch(/@property --wk-field-light-r \{[^}]*syntax: '<length>'/)
    expect(field).toMatch(/\[data-glass-press\][^{]*\{[^}]*scale: var\(--_swell, 1\)/)
    expect(field).toMatch(/\[data-glass-hover\]::before \{ opacity: 0\.5; \}/)
    expect(field).toMatch(/prefers-reduced-motion: reduce\)[\s\S]*\[data-glass-press\] \{ scale: 1; \}/)
    expect(field).toMatch(/\[data-wk-reduced-motion='true'\] \.wk-field--glass \.wk-field__container \{ transition: none; \}/)
  })

  it('field: the wobble moves `translate` (not `scale`, which the press owns) and stops under reduced motion', () => {
    const kf = field.match(/@keyframes wk-field-glass-wobble \{[\s\S]*?\n {2}\}/)?.[0] ?? ''
    expect(kf).toMatch(/translate:/)
    expect(kf).not.toMatch(/scale|transform/)
    expect(field).toMatch(/\.wk-field--wobble \.wk-field__container \{ animation: none; \}/)
  })

  it('field: hover never sits behind (hover: hover) alone — hybrid devices and pens report none', () => {
    const media = [...field.matchAll(/@media \(hover: hover\) \{([\s\S]*?)\n {2}\}/g)].map((m) => m[1]).join('\n')
    expect(media).not.toMatch(/data-glass-hover/)
  })

  it('checkbox and radio: a hidden state layer, a bead with a 3:1 edge, the lens swelling from the control size', () => {
    for (const [s, b] of [
      [cb, 'checkbox'],
      [rd, 'radio'],
    ] as const) {
      expect(s).toMatch(new RegExp(`\\.wk-${b}--glass \\.wk-${b}__control::before \\{ display: none; \\}`))
      // The press is tracked (`data-glass-press`: iOS applies `:active` to a label unreliably) or `:active`.
      expect(s).toMatch(new RegExp(`\\.wk-${b}--glass:not\\(\\.wk-${b}--disabled\\):is\\(:active, \\[data-glass-press\\]\\) \\.wk-${b}__bubble\\.wk-glass \\{ opacity: 1; scale: 1; \\}`))
      // Hover is the tracked attribute, never `(hover: hover)` alone (hybrid laptops, pens).
      expect(s).toMatch(new RegExp(`\\.wk-${b}--glass:not\\(\\.wk-${b}--disabled\\)\\[data-glass-hover\\] \\{`))
      const media = [...s.matchAll(/@media \(hover: hover\) \{([\s\S]*?)\n {2}\}/g)].map((m) => m[1]).join('\n')
      expect(media).not.toMatch(/--glass/)
      expect(s).toMatch(/backdrop-filter: blur\(6px\) saturate\(170%\)/)
      expect(s).toMatch(/on-surface-variant\) 72%/)
      // Reduced motion: the lens cross-fades in place.
      expect(s).toMatch(new RegExp(`\\[data-wk-reduced-motion='true'\\] \\.wk-${b}__bubble\\.wk-glass \\{ scale: 1; transition-duration: 0ms, 150ms; \\}`))
    }
    // At rest the lens is laid out at its swollen size and scaled to the box (30 × .6 = 18, 32 × .625 = 20).
    expect(cb).toMatch(/inline-size: 30px;[\s\S]*?scale: 0\.6;/)
    expect(rd).toMatch(/inline-size: 32px;[\s\S]*?scale: 0\.625;/)
  })

  it('checkbox: the glass box does not shrink under its lens; dark error text keeps its contrast', () => {
    expect(cb).toMatch(/\.wk-checkbox\.wk-checkbox--glass:not\(\.wk-checkbox--disabled\) \.wk-checkbox__input:active \+ \.wk-checkbox__box \{ transform: none; \}/)
    expect(cb).toMatch(/\.wk-checkbox--glass-dark > \.wk-support-text--error \{ color: #ffb4ab; \}/)
  })
})

describe('the rest of the form family', () => {
  it.each([
    ['WOtpInput', () => mount(WOtpInput, { props: { glass: true } }), '.wk-otp', '.wk-otp__field'],
    ['WScrollField', () => mount(WScrollField, { props: { label: 'Hours', glass: true } }), '.wk-scroll-field', '.wk-scroll-field__wheel'],
    ['WFileUpload', () => mount(WFileUpload, { props: { glass: true } }), '.wk-file-upload', '.wk-file-upload__zone'],
  ])('%s glass: an interactive glass surface (hover light, press swell), off when disabled', async (_, make, root, surf) => {
    const w = track(make())
    expect(w.get(root).classes()).toContain(`${root.slice(1)}--glass`)
    const el = w.get(surf).element as HTMLElement
    el.dispatchEvent(pointer('pointerenter', { bubbles: false }))
    el.dispatchEvent(pointer('pointerdown', { button: 0 }))
    expect(el.hasAttribute('data-glass-hover')).toBe(true)
    expect(el.hasAttribute('data-glass-press')).toBe(true)
    window.dispatchEvent(pointer('pointerup'))
    expect(el.hasAttribute('data-glass-press')).toBe(false)
    el.dispatchEvent(pointer('pointerleave', { bubbles: false }))
    await w.setProps({ disabled: true })
    el.dispatchEvent(pointer('pointerenter', { bubbles: false }))
    el.dispatchEvent(pointer('pointerdown', { button: 0 }))
    expect(el.hasAttribute('data-glass-hover')).toBe(false)
    expect(el.hasAttribute('data-glass-press')).toBe(false)
  })

  it('WScrollField and WFileUpload put a thin refraction layer in their pane; WOtpInput tiles are CSS frost', () => {
    const sf = track(mount(WScrollField, { props: { label: 'Hours', glass: 'dark' } }))
    expect(sf.find('.wk-scroll-field__wheel > .wk-glass-layer.wk-glass-layer--thin').exists()).toBe(true)
    expect(sf.classes()).toContain('wk-scroll-field--glass-dark')
    const fu = track(mount(WFileUpload, { props: { glass: true } }))
    expect(fu.find('.wk-file-upload__zone > .wk-glass-layer.wk-glass-layer--thin').exists()).toBe(true)
    const otp = track(mount(WOtpInput, { props: { glass: true } }))
    expect(otp.find('.wk-glass').exists()).toBe(false)
    const plain = track(mount(WScrollField, { props: { label: 'Hours' } }))
    expect(plain.find('.wk-glass-layer').exists()).toBe(false)
  })

  it('a press on the file zone’s buttons lights it without swelling it', () => {
    const w = track(mount(WFileUpload, { props: { glass: true } }))
    const zone = w.get('.wk-file-upload__zone').element as HTMLElement
    w.get('.wk-file-upload__button').element.dispatchEvent(pointer('pointerdown', { button: 0 }))
    expect(zone.hasAttribute('data-glass-press')).toBe(true)
    expect(zone.style.getPropertyValue('--_swell')).toBe('1')
    window.dispatchEvent(pointer('pointerup'))
  })

  it('the file zone’s buttons hover by the zone’s tracked hover (pens, hybrid laptops), never on touch or disabled', () => {
    const w = track(mount(WFileUpload, { props: { glass: true } }))
    const zone = w.get('.wk-file-upload__zone').element as HTMLElement
    const button = w.get('.wk-file-upload__button').element
    button.dispatchEvent(pointer('pointermove', { pointerType: 'touch' }))
    expect(zone.hasAttribute('data-glass-hover')).toBe(false)
    button.dispatchEvent(pointer('pointermove', { pointerType: 'pen' }))
    expect(zone.hasAttribute('data-glass-hover')).toBe(true)
    const src = css('components/file-upload.css')
    expect(src).toContain('.wk-file-upload--glass .wk-file-upload__zone[data-glass-hover] .wk-file-upload__button:not(:disabled):hover { filter: brightness(1.08); }')
    const media = [...src.matchAll(/@media \(hover: hover\) \{([\s\S]*?)\n {2}\}/g)].map((m) => m[1]).join('\n')
    expect(media).not.toMatch(/--glass/)
    // A disabled Browse button takes no hover or press (it cannot take focus), and the reduced-motion resets still outrank the press.
    for (const m of src.matchAll(/\.wk-file-upload__button(:[\w-]+)/g)) if (/hover|active/.test(m[1]!)) throw new Error(`unguarded ${m[0]}`)
    expect(src.match(/\.wk-file-upload__button:not\(:disabled\):active\) \{ scale: 1; \}/g)).toHaveLength(2)
    expect(src).toContain('.wk-file-upload__zone--over, .wk-file-upload__button:not(:disabled):active { scale: 1; }')
  })

  it('WRating glass: a capsule layer and a press lens per star (none read-only); dark adds its class', () => {
    const w = track(mount(WRating, { props: { glass: 'dark', length: 4 } }))
    expect(w.classes()).toEqual(expect.arrayContaining(['wk-rating--glass', 'wk-rating--glass-dark']))
    expect(w.find(':scope > .wk-glass-layer').exists()).toBe(true)
    expect(w.findAll('.wk-rating__bubble.wk-glass')).toHaveLength(4)
    const ro = track(mount(WRating, { props: { glass: true, readonly: true, modelValue: 3 } }))
    expect(ro.find('.wk-glass-layer').exists()).toBe(true)
    expect(ro.find('.wk-rating__bubble').exists()).toBe(false)
    const plain = track(mount(WRating))
    expect(plain.find('.wk-glass').exists()).toBe(false)
  })

  it('WConfirmEdit passes `glass` to its two buttons', () => {
    const w = track(mount(WConfirmEdit, { props: { modelValue: 'a', glass: true }, slots: { default: () => h('span', 'x') } }))
    const buttons = w.findAll('.wk-button')
    expect(buttons).toHaveLength(2)
    for (const b of buttons) expect(b.classes().some((c) => c.startsWith('wk-button--glass'))).toBe(true)
  })

  it('CSS: no opacity on a glass ancestor when disabled, a wobble on error, reduced motion stills them', () => {
    for (const [file, root] of [
      ['components/otp-input.css', 'wk-otp'],
      ['components/scroll-field.css', 'wk-scroll-field'],
      ['components/file-upload.css', 'wk-file-upload'],
      ['components/rating.css', 'wk-rating'],
    ] as const) {
      const c = css(file)
      expect(c).toMatch(new RegExp(`\\.${root}--glass\\.${root}--disabled \\{ opacity: 1; \\}`))
      expect(c).toMatch(new RegExp(`\\[data-wk-reduced-motion='true'\\] [^{]*\\.${root}`))
      expect(c).toMatch(/prefers-reduced-motion: reduce/)
    }
    // The wobble hangs on its own class (set as an error appears), not on the error class: no wobble on load.
    expect(css('components/otp-input.css')).toMatch(/\.wk-otp--glass\.wk-otp--wobble \.wk-otp__field \{ animation: wk-otp-glass-wobble/)
    expect(css('components/otp-input.css')).not.toMatch(/--error[^{]*\{[^}]*animation/)
    expect(css('components/scroll-field.css')).toMatch(/\.wk-scroll-field--glass\.wk-scroll-field--wobble \.wk-scroll-field__wheel \{ animation: wk-scroll-field-wobble 520ms/)
    expect(css('components/scroll-field.css')).not.toMatch(/--error[^{]*\{[^}]*animation/)
    // Glass light radius is registered wherever it is animated (a file may be loaded on its own).
    for (const f of ['otp-input', 'scroll-field', 'file-upload', 'field']) expect(css(`components/${f}.css`)).toMatch(/@property --wk-field-light-r/)
  })
})

describe('glass form review: press tracking, the wobble on a new error, preferences', () => {
  it.each([
    ['WCheckbox', () => mount(WCheckbox, { props: { label: 'A', glass: true } }), '.wk-checkbox'],
    ['WRadio', () => mount(WRadio, { props: { label: 'A', value: 'a', glass: true } }), '.wk-radio'],
    ['WRating', () => mount(WRating, { props: { modelValue: 2, glass: true } }), '.wk-rating__item'],
  ])('%s glass: a press (any pointer, touch too) is tracked until release; hover by mouse only', (_, make, sel) => {
    const w = track(make())
    const el = w.get(sel).element as HTMLElement
    el.dispatchEvent(pointer('pointerdown', { button: 0, pointerType: 'touch' }))
    expect(el.hasAttribute('data-glass-press')).toBe(true)
    // A small control does not swell under the lens: the lens is the press.
    expect(el.style.getPropertyValue('--_swell')).toBe('1')
    window.dispatchEvent(pointer('pointerup'))
    expect(el.hasAttribute('data-glass-press')).toBe(false)
    el.dispatchEvent(pointer('pointerenter', { bubbles: false, pointerType: 'touch' }))
    expect(el.hasAttribute('data-glass-hover')).toBe(false)
    el.dispatchEvent(pointer('pointerenter', { bubbles: false }))
    expect(el.hasAttribute('data-glass-hover')).toBe(true)
  })

  it('disabled, read-only or plain controls track nothing', () => {
    for (const [w, sel] of [
      [track(mount(WCheckbox, { props: { label: 'A', glass: true, disabled: true } })), '.wk-checkbox'],
      [track(mount(WCheckbox, { props: { label: 'A' } })), '.wk-checkbox'],
      [track(mount(WRadio, { props: { label: 'A', value: 'a', glass: true, disabled: true } })), '.wk-radio'],
      [track(mount(WRating, { props: { modelValue: 2, glass: true, readonly: true } })), '.wk-rating__item'],
    ] as const) {
      const el = w.get(sel).element as HTMLElement
      el.dispatchEvent(pointer('pointerdown', { button: 0 }))
      el.dispatchEvent(pointer('pointerenter', { bubbles: false }))
      expect(el.hasAttribute('data-glass-press')).toBe(false)
      expect(el.hasAttribute('data-glass-hover')).toBe(false)
    }
  })

  it.each([
    ['WOtpInput', (p: Record<string, unknown>) => mount(WOtpInput, { props: { glass: true, ...p } }), 'wk-otp--wobble'],
    ['WScrollField', (p: Record<string, unknown>) => mount(WScrollField, { props: { label: 'Hours', glass: true, ...p } }), 'wk-scroll-field--wobble'],
  ])('%s glass: no wobble for an error it mounts with; one as an error appears; none without glass or disabled', async (_, make, cls) => {
    vi.useFakeTimers()
    const loaded = track(make({ error: 'Wrong code' }))
    expect(loaded.classes()).not.toContain(cls)
    const w = track(make({}))
    await w.setProps({ error: 'Wrong code' })
    expect(w.classes()).toContain(cls)
    vi.advanceTimersByTime(520)
    await nextTick()
    expect(w.classes()).not.toContain(cls)
    // Cleared mid-wobble: it stops.
    await w.setProps({ error: undefined })
    await w.setProps({ error: 'Again' })
    expect(w.classes()).toContain(cls)
    await w.setProps({ error: undefined })
    expect(w.classes()).not.toContain(cls)
    for (const p of [{ glass: false }, { disabled: true }]) {
      const o = track(make(p))
      await o.setProps({ error: 'Wrong code' })
      expect(o.classes()).not.toContain(cls)
    }
  })

  it('OTP glass: the active tile is the focus indicator, without a second ring around it', () => {
    expect(css('components/otp-input.css')).toMatch(/\.wk-otp--glass \.wk-otp__field:has\(\.wk-otp__input:focus-visible\) \.wk-otp__slot--active \{ outline-color: transparent; \}/)
  })

  describe('preferences.css', () => {
    const prefs = css('preferences.css')
    const block = (q: string) => {
      const start = prefs.indexOf(q)
      expect(start).toBeGreaterThan(-1)
      const next = prefs.indexOf('\n  @media', start + q.length)
      return prefs.slice(start, next < 0 ? undefined : next)
    }
    const forced = block('@media (forced-colors: active)')
    const transparency = block('@media (prefers-reduced-transparency: reduce)')
    const contrast = block('@media (prefers-contrast: more)')

    it('forced colours: glass fields name focus and error with outlines; beads, tiles and the wheel with system colours', () => {
      expect(forced).toMatch(/\.wk-field--glass\.wk-field--focused \.wk-field__container \{\s*outline: 2px solid Highlight;/)
      expect(forced).toMatch(/\.wk-field--glass\.wk-field--error:not\(\.wk-field--focused\) \.wk-field__container \{\s*outline: 2px dashed CanvasText;/)
      expect(forced).toMatch(/\.wk-checkbox\.wk-checkbox--glass\.wk-checkbox--checked \.wk-checkbox__box \{\s*background-color: Highlight;[^}]*color: HighlightText;/)
      expect(forced).toMatch(/\.wk-otp\.wk-otp--glass \.wk-otp__slot--active \{\s*border: 2px solid Highlight;/)
      expect(forced).toMatch(/\.wk-scroll-field\.wk-scroll-field--error \.wk-scroll-field__wheel \{\s*border-style: dashed;/)
      expect(forced).toMatch(/\.wk-file-upload--glass \.wk-file-upload__zone--over \{\s*border-color: Highlight;/)
      expect(forced).toMatch(/:is\(\.wk-checkbox__bubble, \.wk-radio__bubble, \.wk-rating__bubble\) \{\s*display: none;/)
    })

    it('reduced transparency: CSS-frosted beads, tiles and rows go opaque; the wheel lens is solid', () => {
      for (const sel of ['.wk-checkbox--glass .wk-checkbox__box', '.wk-radio--glass .wk-radio__ring', '.wk-otp--glass .wk-otp__slot', '.wk-file-upload--glass .wk-file-upload__item']) {
        expect(transparency).toContain(sel)
      }
      expect(transparency).toMatch(/\.wk-file-upload__button\s*\) \{\s*backdrop-filter: none;/)
      expect(transparency).toMatch(/\.wk-scroll-field\.wk-scroll-field--glass \.wk-scroll-field__wheel::before \{\s*background-color: var\(--wk-color-primary-container\);/)
      // Every colour the block sets for these controls is opaque (no alpha, no transparent mix).
      const own = transparency.slice(transparency.indexOf('Glass form controls frosted'), transparency.indexOf('.wk-dialog__scrim'))
      expect(own).not.toMatch(/transparent\)|\/ 0\.\d/)
    })

    it('more contrast: glass controls get firm edges and near-opaque tiles', () => {
      expect(contrast).toMatch(/\.wk-checkbox--glass,\s*\.wk-radio--glass,\s*\.wk-file-upload--glass \{\s*--_edge: var\(--wk-color-on-surface-variant\);/)
      expect(contrast).toMatch(/\.wk-otp\.wk-otp--glass \.wk-otp__slot \{\s*background-color: color-mix\(in oklab, var\(--wk-color-surface\) 88%/)
    })
  })
})

describe('rating and scroll field review (layout, the band copy, focus)', () => {
  it('WRating: each star has its own box holding the outline and the fill (the fill’s % is of the star)', () => {
    for (const props of [{ modelValue: 2.5, half: true }, { modelValue: 4.3, readonly: true }]) {
      const w = track(mount(WRating, { props }))
      for (const star of w.findAll('.wk-rating__star')) {
        expect(star.find('.wk-rating__icon--empty').exists()).toBe(true)
        expect(star.find('.wk-rating__fill .wk-rating__icon--filled').exists()).toBe(true)
      }
      expect(w.findAll('.wk-rating__star')).toHaveLength(5)
    }
    const g = track(mount(WRating, { props: { modelValue: 2, glass: true } }))
    // The press lens sits in the star's box, so it centres on the star.
    expect(g.findAll('.wk-rating__star .wk-rating__bubble')).toHaveLength(5)
  })

  it('rating CSS: the item’s padding adds to the star (content-box), the fill sits at the star’s origin', () => {
    const r = css('components/rating.css')
    expect(r).toMatch(/\.wk-rating__item \{[^}]*box-sizing: content-box;/)
    expect(r).toMatch(/\.wk-rating__fill \{[^}]*inset-block-start: 0;[^}]*inset-inline-start: 0;/)
    expect(r).toMatch(/\.wk-rating__icon \{[^}]*flex: none;/)
    // The keyboard ring hugs the star, not the 48 px target.
    expect(r).toMatch(/\.wk-rating__item:has\(\.wk-rating__input:focus-visible\) \.wk-rating__star \{ outline:/)
  })

  it('WScrollField: the band has its own copy of the rows near the value (at most three)', async () => {
    const w = track(mount(WScrollField, { props: { label: 'Hours', modelValue: 7, max: 23 } }))
    const band = w.get('.wk-scroll-field__band')
    expect(band.attributes('aria-hidden')).toBe('true')
    const rows = band.findAll('.wk-scroll-field__band-row')
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.length).toBeLessThanOrEqual(3)
    expect(rows.map((r) => r.text())).toContain('7')
    // The outer rows carry their offset for the CSS (glass turns them as a drum).
    const centre = w.get('.wk-scroll-field__row--centre').element as HTMLElement
    expect(centre.style.getPropertyValue('--_y')).toBe('0px')
    expect(centre.style.getPropertyValue('--_o')).toBe('0.000')
  })

  it('scroll-field CSS: the outer rows are masked at the band; the input never doubles the moving value', () => {
    const s = css('components/scroll-field.css')
    expect(s).toMatch(/\.wk-scroll-field__rows \{[^}]*mask-image: linear-gradient\(#000 var\(--_row, 48px\), transparent var\(--_row, 48px\) calc\(var\(--_row, 48px\) \* 2\)/)
    expect(s).toMatch(/\.wk-scroll-field--moving \.wk-scroll-field__band \{ visibility: visible; \}/)
    // Above the error and dark-glass text colours (0,3,0): four classes.
    expect(s).toMatch(/\.wk-scroll-field\.wk-scroll-field--moving \.wk-scroll-field__wheel \.wk-scroll-field__input \{ color: transparent; \}/)
    expect(s).toMatch(/\.wk-scroll-field__wheel:has\(\.wk-scroll-field__input:focus-visible\) \{\s*outline: var\(--wk-focus-ring-width\) solid var\(--wk-focus-ring-color\);/)
    // Glass: a drum outside the lens, a magnifying lens; reduced motion keeps the rows flat.
    expect(s).toMatch(/\.wk-scroll-field--glass \.wk-scroll-field__row \{ transform: translateY\(var\(--_y, 0px\)\) rotateX\(calc\(var\(--_o, 0\) \* 24deg\)\); \}/)
    expect(s).toMatch(/\.wk-scroll-field--glass \.wk-scroll-field__band-rows \{ scale: 1\.08; \}/)
    expect(s).toMatch(/prefers-reduced-motion: reduce\)[\s\S]*\.wk-scroll-field\.wk-scroll-field--glass \.wk-scroll-field__row \{ transform: translateY\(var\(--_y, 0px\)\); \}/)
  })

  it('dark glass lightens the focus ring for every dark-glass control', () => {
    const g = css('components/glass.css')
    const block = g.slice(g.indexOf(':is(\n      .wk-glass--dark'), g.indexOf('--wk-focus-ring-color: color-mix'))
    for (const root of ['rating', 'scroll-field', 'checkbox', 'radio', 'otp', 'file-upload', 'field', 'switch', 'slider']) expect(block).toContain(`.wk-${root}--glass-dark`)
  })
})

describe('scroll field glass performance', () => {
  it('the glass wheel never scales on a press (it would re-render its refraction every spring frame)', () => {
    const s = css('components/scroll-field.css')
    expect(s).not.toMatch(/\.wk-scroll-field__wheel\[data-glass-press\] \{[^}]*scale:/)
    expect(s).not.toMatch(/\.wk-scroll-field--glass \.wk-scroll-field__wheel \{[^}]*scale:/)
  })
})

describe('glass star and the rating’s motion', () => {
  it('glass draws the default star as a glass gem; a custom icon keeps its own shape', () => {
    const g = track(mount(WRating, { props: { modelValue: 2.5, half: true, glass: true } }))
    expect(g.findAll('.wk-rating__icon--empty.wk-rating__icon--gem')).toHaveLength(5)
    expect(g.findAll('.wk-rating__fill .wk-rating__icon--filled.wk-rating__icon--gem')).toHaveLength(5)
    const empty = g.get('.wk-rating__icon--empty.wk-rating__icon--gem')
    expect(empty.findAll('span').map((s) => s.classes()[0])).toEqual(['wk-rating__gem-edge', 'wk-rating__gem-body', 'wk-rating__gem-rim'])
    expect(g.find('.wk-rating__star svg').exists()).toBe(false)
    const custom = track(mount(WRating, { props: { modelValue: 2, glass: true }, slots: { icon: () => h('svg', { class: 'mine' }) } }))
    expect(custom.find('.wk-rating__icon--gem').exists()).toBe(false)
    expect(custom.findAll('.mine')).toHaveLength(10)
    const plain = track(mount(WRating, { props: { modelValue: 2 } }))
    expect(plain.find('.wk-rating__icon--gem').exists()).toBe(false)
  })

  it('the fill flows in the direction of the change (each star waits its turn, capped)', async () => {
    const w = track(mount(WRating, { props: { modelValue: 1 } }))
    const delays = () => w.findAll('.wk-rating__fill').map((f) => (f.element as HTMLElement).style.transitionDelay)
    await w.setProps({ modelValue: 5 })
    expect(delays().slice(1)).toEqual(['0ms', '35ms', '70ms', '105ms'])
    await w.setProps({ modelValue: 1 })
    expect(delays().slice(1)).toEqual(['105ms', '70ms', '35ms', '0ms'])
  })

  it('stars newly chosen pop (in step with the flow); a lower score, a preview or readonly never pops', async () => {
    const w = track(mount(WRating, { props: { modelValue: 2, 'onUpdate:modelValue': (v: number) => w.setProps({ modelValue: v }) } }))
    const popped = () => w.findAll('.wk-rating__item').map((it, i) => (it.classes().includes('wk-rating__item--pop') ? i + 1 : 0)).filter(Boolean)
    await w.findAll('.wk-rating__input')[3]!.setValue(true)
    await nextTick()
    await nextTick()
    expect(popped()).toEqual([3, 4])
    expect((w.findAll('.wk-rating__item')[3]!.element as HTMLElement).style.getPropertyValue('--_delay')).toBe('35ms')
    await w.findAll('.wk-rating__input')[0]!.setValue(true)
    await nextTick()
    await nextTick()
    expect(popped()).toEqual([])
    await w.findAll('.wk-rating__item')[4]!.findAll('label')[0]!.trigger('pointerenter', { pointerType: 'mouse' })
    expect(popped()).toEqual([])
    const ro = track(mount(WRating, { props: { modelValue: 1, readonly: true } }))
    await ro.setProps({ modelValue: 4 })
    await nextTick()
    await nextTick()
    expect(ro.find('.wk-rating__item--pop').exists()).toBe(false)
  })

  it('rating CSS: the gem is masked to a rounded star; the empty one is frosted glass; motion off under reduced motion', () => {
    const r = css('components/rating.css')
    expect(r).toMatch(/\.wk-rating__icon--gem > span \{[^}]*mask: var\(--_shape\)/)
    expect(r).toMatch(/\.wk-rating__icon--empty > \.wk-rating__gem-body \{[^}]*backdrop-filter: blur\(3px\)/)
    // The rim is the inner half of an outline: the outline intersected with the star.
    expect(r).toMatch(/\.wk-rating__gem-rim \{[^}]*mask: var\(--_rim-shape\) center \/ 100% 100% no-repeat intersect, var\(--_shape\)/)
    // No filter on an ancestor of the frosted body (it would empty its backdrop).
    expect(r).not.toMatch(/\.wk-rating__(item|star|icon--empty|icon--gem) \{[^}]*filter:/)
    expect(r).toMatch(/\.wk-rating__fill \{[^}]*transition: inline-size/)
    expect(r).toMatch(/prefers-reduced-motion: reduce\) \{\s*:is\(\.wk-rating__item, \.wk-rating__fill\) \{ transition: none; \}\s*\.wk-rating__item--pop :is\(\.wk-rating__star, \.wk-rating__gem-body\) \{ animation: none; \}/)
    expect(r).toMatch(/forced-colors: active\) \{\s*\.wk-rating__icon--gem > span \{ forced-color-adjust: none;/)
  })
})

describe('scroll field: the settle spring and the speed lens', () => {
  let frames: FrameRequestCallback[] = []
  let now = 0
  beforeEach(() => {
    frames = []
    now = 0
    window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as never
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb))
    vi.stubGlobal('cancelAnimationFrame', () => {})
  })
  afterEach(() => vi.unstubAllGlobals())
  const run = (ms: number) => {
    for (const end = now + ms; now < end; ) {
      now += 16
      const due = frames
      frames = []
      for (const f of due) f(now)
    }
  }
  const P = (type: string, clientY: number) => new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch', clientY })

  it('a step settles on a spring: it gives a little past the value, then lands exactly on it', async () => {
    const w = track(mount(WScrollField, { props: { label: 'N', modelValue: 10, max: 99 } }))
    ;(w.vm as unknown as { stepBy: (n: number) => void }).stepBy(1)
    let over = 0
    for (let i = 0; i < 80 && frames.length; i++) {
      run(16)
      await nextTick()
      const y = parseFloat((w.find('.wk-scroll-field__row--centre').element as HTMLElement).style.getPropertyValue('--_y'))
      if (w.find('.wk-scroll-field__row--centre').text() === '11') over = Math.max(over, y)
    }
    expect(w.emitted('update:modelValue')!.at(-1)).toEqual([11])
    // The detent: past the value by a sliver (under 6 % of a 48 px row), never a bounce.
    expect(over).toBeGreaterThan(0)
    expect(over).toBeLessThan(3)
    expect(w.find('.wk-scroll-field').classes()).not.toContain('wk-scroll-field--moving')
  })

  it('glass: while the wheel moves its speed reaches the lens as --_v, back to 0 once it stops', async () => {
    const w = track(mount(WScrollField, { props: { label: 'N', modelValue: 10, max: 99, glass: true } }))
    const wheel = w.get('.wk-scroll-field__wheel').element as HTMLElement
    wheel.dispatchEvent(P('pointerdown', 100))
    let peak = 0
    for (let i = 1; i <= 6; i++) {
      wheel.dispatchEvent(P('pointermove', 100 + i * 24))
      await nextTick()
      run(16)
      peak = Math.max(peak, Number(wheel.style.getPropertyValue('--_v')))
    }
    expect(peak).toBeGreaterThan(0.2)
    wheel.dispatchEvent(P('pointerup', 244))
    for (let i = 0; i < 120 && frames.length; i++) {
      run(16)
      await nextTick()
    }
    expect(Number(wheel.style.getPropertyValue('--_v'))).toBe(0)
    expect(frames).toHaveLength(0)
  })

  it('scroll-field CSS: the moving lens stretches with --_v (with a fallback), flat under reduced motion', () => {
    const s = css('components/scroll-field.css')
    expect(s).toMatch(/--moving \.wk-scroll-field__wheel::before \{\s*scale: calc\(1\.03 - var\(--_v, 0\) \* 0\.04\) calc\(1\.06 \+ var\(--_v, 0\) \* 0\.1\);/)
    expect(s).toMatch(/\.wk-scroll-field\.wk-scroll-field--glass\.wk-scroll-field--moving \.wk-scroll-field__wheel::before \{ scale: 1; \}/)
    expect(s).toMatch(/\.wk-scroll-field__input::selection \{ background-color: color-mix/)
  })
})

describe('glass slider error track', () => {
  // A 1 px inset ring on the rounded track showed only as bracket-like caps past the knobs.
  it('tints the unfilled track red instead of ringing it', () => {
    for (const [file, sel] of [
      ['components/slider.css', '.wk-slider--glass.wk-slider--error:not(.wk-slider--disabled) .wk-slider__track'],
      ['components/glass-slider.css', '.wk-glass-slider--error:not(.wk-glass-slider--disabled) .wk-glass-slider__track'],
    ] as const) {
      const src = css(file)
      const at = src.indexOf(sel + ' {')
      expect(at, `${file}: ${sel}`).toBeGreaterThan(-1)
      const rule = src.slice(at, src.indexOf('}', at))
      expect(rule).toMatch(/background-color: color-mix\(in srgb, var\(--wk-color-error\) 26%, transparent\)/)
      expect(rule).not.toMatch(/box-shadow|outline|border/)
    }
  })
})

describe('dark glass messages and error marks (found by Data/Form "Every control (glass, dark)")', () => {
  // The theme's error red and on-surface-variant are dark: over a dark backdrop they vanished.
  it('every control’s support text is white and its error the light error tone', () => {
    const src = css('components/support-text.css')
    const roots = ['checkbox', 'switch', 'slider', 'scroll-field', 'file-upload'].map((r) => `.wk-${r}--glass-dark`).join(', ')
    expect(src).toContain(`:is(${roots}) > .wk-support-text { color: rgb(255 255 255 / 0.78); }`)
    expect(src).toContain(`:is(${roots}) > .wk-support-text--error { color: #ffb4ab; }`)
  })

  it('the dark glass slider’s error fill and knob ring take the light error tone', () => {
    const src = css('components/slider.css')
    expect(src).toContain('.wk-slider--glass-dark.wk-slider--error:not(.wk-slider--disabled) .wk-slider__fill { background-color: #ffb4ab; }')
    expect(src).toMatch(/\.wk-slider--glass-dark\.wk-slider--error:not\(\.wk-slider--disabled\) \.wk-slider__lens\.wk-glass \{[^}]*inset 0 0 0 3px #ffb4ab; \}/)
    // After the generic error fill (equal or higher specificity must come later to win).
    expect(src.indexOf('.wk-slider--glass-dark.wk-slider--error:not(.wk-slider--disabled) .wk-slider__fill')).toBeGreaterThan(src.indexOf('.wk-slider--error:not(.wk-slider--disabled) :is(.wk-slider__fill, .wk-slider__thumb)'))
  })

  it('the date range picker follows its fields’ glass: classes from the site-wide setting, a frosted message chip', () => {
    const w = track(mount(WThemeProvider, { props: { glass: 'dark' }, slots: { default: () => h(WDateRangePicker, { label: 'Stay', error: 'Choose your dates' }) } }))
    const root = w.get('.wk-date-range-picker')
    expect(root.classes()).toEqual(expect.arrayContaining(['wk-date-range-picker--glass', 'wk-date-range-picker--glass-dark']))
    expect(w.findAll('.wk-field--glass-dark')).toHaveLength(2)
    expect(root.get('.wk-date-range-picker__supporting--error > .wk-date-range-picker__supporting-text').text()).toBe('Choose your dates')
    const plain = track(mount(WDateRangePicker, { props: { label: 'Stay' } }))
    expect(plain.classes()).not.toContain('wk-date-range-picker--glass')
    const src = css('components/date-picker.css')
    expect(src).toMatch(/\.wk-date-range-picker--glass \.wk-date-range-picker__supporting-text \{[^}]*backdrop-filter: blur\(8px\);/)
    expect(src).toContain('.wk-date-range-picker--glass-dark .wk-date-range-picker__supporting--error .wk-date-range-picker__supporting-text { color: #ffb4ab; }')
    expect(css('preferences.css')).toMatch(/\.wk-date-range-picker--glass \.wk-date-range-picker__supporting-text \{\s*backdrop-filter: none;/)
  })

  it('the dark glass button group outlines its error in the light error tone', () => {
    const w = track(mount(WButtonGroup, { props: { glass: 'dark', error: true, label: 'View', items: [{ value: 'a', label: 'A' }] } }))
    expect(w.classes()).toEqual(expect.arrayContaining(['wk-button-group--error', 'wk-button-group--glass-dark']))
    expect(track(mount(WButtonGroup, { props: { glass: true, label: 'View', items: [{ value: 'a', label: 'A' }] } })).classes()).not.toContain('wk-button-group--glass-dark')
    expect(css('components/button-group.css')).toContain('.wk-button-group--glass-dark.wk-button-group--error { outline-color: #ffb4ab; }')
  })
})

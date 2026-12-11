import { mount } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WGlassField from '../../src/components/WGlassField/WGlassField.vue'

const css = readFileSync(join(__dirname, '../../../core/src/styles/components/glass-field.css'), 'utf8')

function mountField(props: Record<string, unknown> = {}, slots: Record<string, () => unknown> = {}) {
  const value = ref((props.modelValue as string | undefined) ?? '')
  const handlers = { onClear: vi.fn(), onSubmit: vi.fn(), onFocus: vi.fn(), onBlur: vi.fn() }
  const Host = defineComponent({
    setup: () => () =>
      h(WGlassField, { label: 'Search', ...props, ...handlers, modelValue: value.value, 'onUpdate:modelValue': (v: string) => (value.value = v) }, slots),
  })
  const w = mount(Host, { attachTo: document.body })
  return { w, value, ...handlers, input: () => w.get('input') }
}

describe('WGlassField', () => {
  it('is a labelled input on a glass capsule; the placeholder defaults to the label', () => {
    const { w, input } = mountField()
    const label = w.get('label')
    expect(label.attributes('for')).toBe(input().attributes('id'))
    expect(label.classes()).toContain('wk-visually-hidden')
    expect(input().attributes('placeholder')).toBe('Search')
    expect(w.find('.wk-glass-field__box.wk-glass').exists()).toBe(true)
    expect(w.classes()).toContain('wk-glass-field--md')
    w.unmount()
  })

  it('showLabel shows the label; a placeholder of its own wins; required marks the label', () => {
    const { w, input } = mountField({ showLabel: true, placeholder: 'City, street…', required: true })
    expect(w.get('label').classes()).not.toContain('wk-visually-hidden')
    expect(w.get('.wk-glass-field__required').attributes('aria-hidden')).toBe('true')
    expect(input().attributes('placeholder')).toBe('City, street…')
    expect(input().attributes('required')).toBeDefined()
    w.unmount()
  })

  it('v-model: typing updates the model', async () => {
    const { w, value, input } = mountField()
    await input().setValue('maps')
    expect(value.value).toBe('maps')
    w.unmount()
  })

  it('type="search": the magnifier, enterkeyhint=search, Esc clears first (stopping there), then passes', async () => {
    const outer = vi.fn()
    document.addEventListener('keydown', outer)
    const { w, value, input, onClear } = mountField({ type: 'search', modelValue: 'cafe' })
    expect(w.find('.wk-glass-field__icon svg').exists()).toBe(true)
    expect(input().attributes('enterkeyhint')).toBe('search')
    await input().trigger('keydown', { key: 'Escape' })
    expect(value.value).toBe('')
    expect(onClear).toHaveBeenCalledOnce()
    expect(outer).not.toHaveBeenCalled() // a dialog or alert around it stays open
    await input().trigger('keydown', { key: 'Escape' })
    expect(outer).toHaveBeenCalledOnce() // nothing to clear: Esc reaches it
    document.removeEventListener('keydown', outer)
    w.unmount()
  })

  it('Esc does not clear a plain text field, a read-only one, or while composing', async () => {
    const a = mountField({ modelValue: 'x' })
    await a.input().trigger('keydown', { key: 'Escape' })
    expect(a.value.value).toBe('x')
    a.w.unmount()
    const b = mountField({ type: 'search', modelValue: 'x', readonly: true })
    await b.input().trigger('keydown', { key: 'Escape' })
    expect(b.value.value).toBe('x')
    b.w.unmount()
    const c = mountField({ type: 'search', modelValue: 'x' })
    await c.input().trigger('keydown', { key: 'Escape', isComposing: true })
    expect(c.value.value).toBe('x')
    c.w.unmount()
  })

  it('Enter emits submit with the value (not while composing)', async () => {
    const { w, input, onSubmit } = mountField({ type: 'search', modelValue: 'tea' })
    await input().trigger('keydown', { key: 'Enter', isComposing: true })
    expect(onSubmit).not.toHaveBeenCalled()
    await input().trigger('keydown', { key: 'Enter' })
    expect(onSubmit).toHaveBeenCalledWith('tea')
    w.unmount()
  })

  it('the clear button: only with text, not disabled or read-only; clears, emits and refocuses', async () => {
    const { w, value, onClear } = mountField({ clearLabel: 'Clear text' })
    expect(w.find('.wk-glass-field__clear').exists()).toBe(false)
    value.value = 'hello'
    await nextTick()
    const clear = w.get('.wk-glass-field__clear')
    expect(clear.attributes('aria-label')).toBe('Clear text')
    expect(clear.attributes('type')).toBe('button')
    await clear.trigger('click')
    expect(value.value).toBe('')
    expect(onClear).toHaveBeenCalledOnce()
    expect(document.activeElement).toBe(w.get('input').element)
    w.unmount()
    for (const p of [{ disabled: true }, { readonly: true }, { clearable: false }]) {
      const m = mountField({ modelValue: 'x', ...p })
      expect(m.w.find('.wk-glass-field__clear').exists(), JSON.stringify(p)).toBe(false)
      m.w.unmount()
    }
  })

  it('error: aria-invalid, the message linked and in a live region that exists before it', async () => {
    const error = ref<string | boolean>(false)
    const Host = defineComponent({ setup: () => () => h(WGlassField, { label: 'Email', error: error.value }) })
    const w = mount(Host)
    const support = w.get('.wk-glass-field__support')
    expect(support.attributes('aria-live')).toBe('polite')
    expect(support.text()).toBe('')
    expect(w.get('input').attributes('aria-describedby')).toBeUndefined()
    error.value = 'Enter a valid address'
    await nextTick()
    expect(w.get('.wk-glass-field__support').element).toBe(support.element) // the same region, now with text
    expect(support.text()).toBe('Enter a valid address')
    expect(w.get('input').attributes('aria-invalid')).toBe('true')
    expect(w.get('input').attributes('aria-describedby')).toBe(support.attributes('id'))
    expect(w.classes()).toContain('wk-glass-field--error')
    error.value = true // a state without a message
    await nextTick()
    expect(support.text()).toBe('')
    expect(w.get('input').attributes('aria-invalid')).toBe('true')
    w.unmount()
  })

  it('helper text is linked; a consumer aria-describedby is kept', () => {
    const { w, input } = mountField({ helper: 'Used for local times', 'aria-describedby': 'extra' })
    const ids = input().attributes('aria-describedby')!.split(' ')
    expect(ids).toContain('extra')
    expect(ids).toContain(w.get('.wk-glass-field__support').attributes('id'))
    w.unmount()
  })

  it('loading: a spinner and aria-busy', () => {
    const { w, input } = mountField({ loading: true })
    expect(w.find('.wk-glass-field__spinner').exists()).toBe(true)
    expect(input().attributes('aria-busy')).toBe('true')
    w.unmount()
  })

  it('attributes go to the input, class and style to the root', () => {
    const { w, input } = mountField({ class: 'mine', style: 'max-inline-size: 300px', inputmode: 'email', autocomplete: 'email', name: 'mail', maxlength: 40 })
    expect(w.classes()).toContain('mine')
    expect(w.attributes('style')).toContain('max-inline-size')
    expect(input().attributes('inputmode')).toBe('email')
    expect(input().attributes('autocomplete')).toBe('email')
    expect(input().attributes('name')).toBe('mail')
    expect(input().attributes('maxlength')).toBe('40')
    expect(input().classes()).not.toContain('mine')
    w.unmount()
  })

  it('a click on the capsule focuses the input, but a click on a control in a slot keeps its focus', async () => {
    const { w, input } = mountField({}, { trailing: () => h('button', { id: 'mic', type: 'button' }, 'Mic') })
    await w.get('.wk-glass-field__row').trigger('click')
    expect(document.activeElement).toBe(input().element)
    const mic = w.get('#mic').element as HTMLElement
    mic.focus()
    await w.get('#mic').trigger('click')
    expect(document.activeElement).toBe(mic)
    w.unmount()
  })

  it('a leading slot replaces the magnifier; focus/blur are emitted and mark the field', async () => {
    const { w, input, onFocus, onBlur } = mountField({ type: 'search' }, { leading: () => h('i', { class: 'pin' }) })
    expect(w.find('.wk-glass-field__icon .pin').exists()).toBe(true)
    expect(w.find('.wk-glass-field__icon svg').exists()).toBe(false)
    await input().trigger('focus')
    expect(onFocus).toHaveBeenCalled()
    expect(w.classes()).toContain('wk-glass-field--focused')
    await input().trigger('blur')
    expect(onBlur).toHaveBeenCalled()
    expect(w.classes()).not.toContain('wk-glass-field--focused')
    w.unmount()
  })

  it('flat: a faint fill instead of glass; sm size and dark tint', () => {
    const a = mountField({ flat: true })
    expect(a.w.find('.wk-glass').exists()).toBe(false)
    expect(a.w.classes()).toContain('wk-glass-field--flat')
    expect(a.w.get('.wk-glass-field__box').attributes('radius')).toBeUndefined() // no glass props leak onto the div
    a.w.unmount()
    const b = mountField({ size: 'sm', tint: 'dark' })
    expect(b.w.classes()).toEqual(expect.arrayContaining(['wk-glass-field--sm', 'wk-glass-field--dark']))
    b.w.unmount()
  })

  it('exposes focus() and blur()', () => {
    const field = ref<InstanceType<typeof WGlassField> | null>(null)
    const w = mount(defineComponent({ setup: () => () => h(WGlassField, { ref: field, label: 'x' }) }), { attachTo: document.body })
    field.value!.focus()
    expect(document.activeElement).toBe(w.get('input').element)
    field.value!.blur()
    expect(document.activeElement).not.toBe(w.get('input').element)
    w.unmount()
  })

  it('CSS: text ≥ 16 px (no iOS focus zoom), 48/36 px capsules, bidi like dir=auto, the engine cancel button hidden', () => {
    expect(css).toMatch(/font-size: max\(16px, var\(--_fs\)\)/)
    expect(css).toMatch(/\.wk-glass-field \{\s*--_h: 48px;/)
    expect(css).toMatch(/\.wk-glass-field--sm \{ --_h: 36px; --_fs: 1rem; \}/)
    expect(css).toContain('.wk-glass-field__input { unicode-bidi: plaintext; }')
    expect(css).toMatch(/::-webkit-search-cancel-button[\s\S]*?appearance: none/)
  })
})

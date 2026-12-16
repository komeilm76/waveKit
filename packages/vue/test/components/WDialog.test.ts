import { mount, type VueWrapper } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WDialog from '../../src/components/WDialog/WDialog.vue'
import { setViewport } from '../helpers.ts'

const flush = async () => {
  await nextTick()
  await nextTick()
  await new Promise((r) => setTimeout(r, 0))
}

const mounted: VueWrapper[] = []

function mountDialog(props: Record<string, unknown> = {}) {
  const open = ref(false)
  const Host = defineComponent({
    setup: () => () =>
      h(
        WDialog,
        { open: open.value, 'onUpdate:open': (v: boolean) => (open.value = v), title: 'Delete file?', description: 'This cannot be undone.', ...props },
        {
          activator: ({ props: p }: { props: Record<string, unknown> }) => h('button', { ...p, id: 'opener' }, 'Open'),
          default: () => h('input', { id: 'first-field' }),
          actions: ({ close }: { close: () => void }) => h('button', { id: 'ok', onClick: () => close() }, 'OK'),
        },
      ),
  })
  const w = mount(Host, { attachTo: document.body })
  mounted.push(w)
  return { w, open }
}

describe('WDialog', () => {
  beforeEach(() => setViewport(1280))
  afterEach(() => {
    mounted.splice(0).forEach((w) => w.unmount())
    // unmounting a still-open dialog must release its scroll lock
    expect(document.documentElement.style.overflow).toBe('')
    document.body.innerHTML = ''
    document.body.removeAttribute('style')
  })

  it('activator props wire aria-haspopup / aria-expanded and open the dialog', async () => {
    const { w, open } = mountDialog()
    const opener = w.get('#opener')
    expect(opener.attributes('aria-haspopup')).toBe('dialog')
    expect(opener.attributes('aria-expanded')).toBe('false')
    await opener.trigger('click')
    expect(open.value).toBe(true)
    await flush()
    expect(w.get('#opener').attributes('aria-expanded')).toBe('true')
  })

  it('renders an accessible modal dialog in body', async () => {
    const { open } = mountDialog()
    open.value = true
    await flush()
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!
    expect(dialog).toBeTruthy()
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(document.getElementById(dialog.getAttribute('aria-labelledby')!)!.textContent).toContain('Delete file?')
    expect(document.getElementById(dialog.getAttribute('aria-describedby')!)!.textContent).toContain('cannot be undone')
  })

  it('moves focus inside, locks scroll and restores both on close', async () => {
    const { w, open } = mountDialog()
    const opener = w.get('#opener').element as HTMLElement
    opener.focus()
    open.value = true
    await flush()
    const dialog = document.querySelector('[role="dialog"]')!
    expect(dialog.contains(document.activeElement)).toBe(true)
    expect(document.documentElement.style.overflow).toBe('hidden')
    open.value = false
    await flush()
    expect(document.activeElement).toBe(opener)
    expect(document.documentElement.style.overflow).toBe('')
  })

  it('Escape closes and reports the reason', async () => {
    const { w, open } = mountDialog()
    open.value = true
    await flush()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await flush()
    expect(open.value).toBe(false)
    expect(w.findComponent(WDialog).emitted('close')?.[0]).toEqual(['esc'])
  })

  it('Escape that cancels an input-method composition in a field leaves the dialog open', async () => {
    const { w, open } = mountDialog()
    open.value = true
    await flush()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, isComposing: true }))
    await flush()
    expect(open.value).toBe(true)
    expect(w.findComponent(WDialog).emitted('close')).toBeUndefined()
  })

  it('backdrop click closes; persistent dialogs refuse with a bounce', async () => {
    const a = mountDialog()
    a.open.value = true
    await flush()
    document.querySelector<HTMLElement>('.wk-dialog__scrim')!.click()
    await flush()
    expect(a.open.value).toBe(false)

    const b = mountDialog({ persistent: true })
    b.open.value = true
    await flush()
    document.querySelector<HTMLElement>('.wk-dialog__scrim')!.click()
    await flush()
    expect(b.open.value).toBe(true)
    expect(document.querySelector('.wk-dialog__panel--bounce')).toBeTruthy()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flush()
    expect(b.open.value).toBe(true)
  })

  it('close() from the actions slot', async () => {
    const { open } = mountDialog()
    open.value = true
    await flush()
    document.getElementById('ok')!.click()
    await flush()
    expect(open.value).toBe(false)
  })

  it('becomes a bottom sheet on compact (phone) windows', async () => {
    setViewport(390)
    const { open } = mountDialog()
    open.value = true
    await flush()
    expect(document.querySelector('.wk-dialog--sheet')).toBeTruthy()
    expect(document.querySelector('.wk-dialog__grabber')).toBeTruthy()
  })

  it('sheet: dragging down past the threshold dismisses', async () => {
    setViewport(390)
    const { w, open } = mountDialog()
    open.value = true
    await flush()
    const grabber = document.querySelector<HTMLElement>('.wk-dialog__grabber')!
    grabber.dispatchEvent(new PointerEvent('pointerdown', { clientY: 100, pointerType: 'touch', bubbles: true }))
    grabber.dispatchEvent(new PointerEvent('pointermove', { clientY: 400, pointerType: 'touch', bubbles: true }))
    grabber.dispatchEvent(new PointerEvent('pointerup', { clientY: 400, pointerType: 'touch', bubbles: true }))
    await flush()
    expect(open.value).toBe(false)
    expect(w.findComponent(WDialog).emitted('close')?.[0]).toEqual(['drag'])
  })

  it('teleported, it keeps the direction of where it is declared — not of whatever has focus', async () => {
    const page = document.createElement('div')
    page.setAttribute('dir', 'rtl')
    document.body.append(page)
    const open = ref(false)
    const Host = defineComponent({
      setup: () => () =>
        h('div', [
          h('input', { id: 'digits', dir: 'ltr' }), // a field whose text reads left to right
          h(WDialog, { open: open.value, 'onUpdate:open': (v: boolean) => (open.value = v), title: 'Pick' }, { default: () => h('input') }),
        ]),
    })
    const w = mount(Host, { attachTo: page })
    mounted.push(w)
    const dialog = () => document.querySelector<HTMLElement>('.wk-dialog')
    // Opened with focus on <body> (Safari does not focus a clicked button).
    ;(document.activeElement as HTMLElement | null)?.blur()
    open.value = true
    await flush()
    expect(dialog()?.getAttribute('dir')).toBe('rtl')
    open.value = false
    await flush()
    // Opened from a dir="ltr" input inside the RTL page (a time field's Alt+↓).
    document.getElementById('digits')!.focus()
    open.value = true
    await flush()
    expect(dialog()?.getAttribute('dir')).toBe('rtl')
    open.value = false
    await flush()
    // An LTR page stays LTR.
    page.setAttribute('dir', 'ltr')
    open.value = true
    await flush()
    expect(dialog()?.getAttribute('dir')).toBe('ltr')
  })

  it('only the top-most dialog reacts to Escape', async () => {
    const outer = mountDialog({ title: 'Outer' })
    const inner = mountDialog({ title: 'Inner' })
    outer.open.value = true
    await flush()
    inner.open.value = true
    await flush()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flush()
    expect(inner.open.value).toBe(false)
    expect(outer.open.value).toBe(true)
  })
})

describe('WDialog scrim (mode separation)', () => {
  const coreCss = (f: string) => readFileSync(join(__dirname, `../../../core/src/styles/components/${f}.css`), 'utf8')

  it('the scrim’s soften is GLASS vocabulary: the Material scrim is the plain M3 overlay', () => {
    const css = coreCss('dialog')
    // the plain scrim carries no backdrop effect (it leaked into the default mode once)
    const plain = css.match(/\.wk-dialog__scrim \{[^}]*\}/)![0]
    expect(plain).not.toContain('backdrop-filter')
    // the glass panel's scrim carries the soften and the stepped-back wash
    const glass = css.match(/\.wk-dialog:has\(\.wk-dialog__panel--glass\) \.wk-dialog__scrim \{[^}]*\}/)![0]
    expect(glass).toContain('backdrop-filter: blur(2px)')
    expect(glass).toContain('28%')
  })
})

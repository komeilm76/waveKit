import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WDialog from '../../src/components/WDialog/WDialog.vue'
import WGlassAlert, { type GlassAlertAction } from '../../src/components/WGlassAlert/WGlassAlert.vue'
import WGlassField from '../../src/components/WGlassField/WGlassField.vue'
import { pointer as basePointer, setMedia } from '../helpers.ts'

const pointer = (type: string, init: PointerEventInit = {}) => basePointer(type, { isPrimary: true, ...init })

const flush = async () => {
  await nextTick()
  await nextTick()
  await new Promise((r) => setTimeout(r, 0))
}
const mounted: VueWrapper[] = []
const cancel: GlassAlertAction = { label: 'Cancel', role: 'cancel' }
const del: GlassAlertAction = { label: 'Delete', role: 'destructive' }
const save: GlassAlertAction = { label: 'Save', preferred: true }

function mountAlert(props: Record<string, unknown> = {}, slot?: () => unknown) {
  const open = ref(false)
  const onAction = vi.fn()
  const onClose = vi.fn()
  const Host = defineComponent({
    setup: () => () => [
      h('button', { id: 'opener', onClick: () => (open.value = true) }, 'Open'),
      h(
        WGlassAlert,
        {
          open: open.value,
          'onUpdate:open': (v: boolean) => (open.value = v),
          title: 'Delete photo?',
          message: 'It will be deleted from all your devices.',
          actions: [cancel, del],
          onAction,
          onClose,
          ...props,
        },
        slot ? { default: slot } : undefined,
      ),
    ],
  })
  const w = mount(Host, { attachTo: document.body })
  mounted.push(w)
  return { w, open, onAction, onClose }
}
async function openAlert(props: Record<string, unknown> = {}, slot?: () => unknown) {
  const m = mountAlert(props, slot)
  document.getElementById('opener')!.focus()
  m.open.value = true
  await flush()
  return m
}
const panel = () => document.querySelector<HTMLElement>('[role="alertdialog"]')!
const labels = () => Array.from(document.querySelectorAll('.wk-glass-alert__action')).map((b) => b.textContent!.trim())
const button = (label: string) => Array.from(document.querySelectorAll<HTMLButtonElement>('.wk-glass-alert__action')).find((b) => b.textContent!.trim() === label)!
const key = (k: string, target: EventTarget = document.activeElement ?? document.body, init: KeyboardEventInit = {}) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }))

describe('WGlassAlert', () => {
  afterEach(() => {
    mounted.splice(0).forEach((w) => w.unmount())
    expect(document.documentElement.style.overflow).toBe('') // scroll lock released
    document.body.innerHTML = ''
    vi.restoreAllMocks()
  })

  it('is an alertdialog in body, labelled by the title and described by the message, on glass', async () => {
    await openAlert()
    const p = panel()
    expect(p.closest('#opener, [data-v-app]')).toBeNull() // teleported out of the app
    expect(document.body.contains(p)).toBe(true)
    expect(p.getAttribute('aria-modal')).toBe('true')
    expect(document.getElementById(p.getAttribute('aria-labelledby')!)!.textContent).toBe('Delete photo?')
    expect(document.getElementById(p.getAttribute('aria-describedby')!)!.textContent).toContain('all your devices')
    expect(p.classList.contains('wk-glass')).toBe(true)
    expect(p.querySelector('h2')).toBeTruthy()
  })

  it('without a title, the message labels it (and nothing describes it twice)', async () => {
    await openAlert({ title: undefined })
    expect(document.getElementById(panel().getAttribute('aria-labelledby')!)!.textContent).toContain('all your devices')
    expect(panel().hasAttribute('aria-describedby')).toBe(false)
  })

  it('two actions sit in a row with cancel leading; three stack with cancel last', async () => {
    await openAlert({ actions: [del, cancel] })
    expect(labels()).toEqual(['Cancel', 'Delete'])
    expect(panel().classList.contains('wk-glass-alert__panel--stacked')).toBe(false)
    mounted.splice(0).forEach((m) => m.unmount())
    await openAlert({ actions: [cancel, save, del] })
    expect(labels()).toEqual(['Save', 'Delete', 'Cancel'])
    expect(panel().classList.contains('wk-glass-alert__panel--stacked')).toBe(true)
  })

  it('`stacked` forces a stack; one action defaults to OK', async () => {
    await openAlert({ actions: [cancel, save], stacked: true })
    expect(labels()).toEqual(['Save', 'Cancel'])
    mounted.splice(0).forEach((m) => m.unmount())
    await openAlert({ actions: undefined })
    expect(labels()).toEqual(['OK'])
  })

  it('two labels that overflow their half stack (measured after opening)', async () => {
    const sw = vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) {
      return this.textContent === 'Allow while using the app' ? 200 : 40
    })
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(108)
    await openAlert({ actions: [cancel, { label: 'Allow while using the app', preferred: true }] })
    await flush()
    expect(sw).toHaveBeenCalled()
    expect(panel().classList.contains('wk-glass-alert__panel--stacked')).toBe(true)
    expect(labels()).toEqual(['Allow while using the app', 'Cancel'])
  })

  it('pressing an action emits it (value defaults to the label), closes, and returns focus', async () => {
    const { open, onAction, onClose } = await openAlert({ actions: [cancel, { ...del, value: 42 }] })
    button('Delete').click()
    expect(onAction).toHaveBeenCalledWith(expect.objectContaining({ label: 'Delete' }), 42)
    expect(onClose).toHaveBeenCalledWith('action')
    expect(open.value).toBe(false)
    await flush()
    expect(document.activeElement?.id).toBe('opener')
    button('Cancel')?.click() // gone, or ignored while it fades out
    expect(onAction).toHaveBeenCalledTimes(1)
  })

  it('the value of an action without a label override is the label', async () => {
    const { onAction } = await openAlert()
    button('Cancel').click()
    expect(onAction).toHaveBeenCalledWith(cancel, 'Cancel')
  })

  it('a disabled action does nothing', async () => {
    const { open, onAction } = await openAlert({ actions: [cancel, { ...save, disabled: true }] })
    expect(button('Save').disabled).toBe(true)
    button('Save').click()
    expect(onAction).not.toHaveBeenCalled()
    expect(open.value).toBe(true)
  })

  it('initial focus: the least destructive action (cancel), else a non-destructive one', async () => {
    await openAlert({ actions: [del, cancel] })
    expect(document.activeElement).toBe(button('Cancel'))
    mounted.splice(0).forEach((m) => m.unmount())
    await openAlert({ actions: [del, { label: 'Keep' }] })
    expect(document.activeElement).toBe(button('Keep'))    // Stacked, the preferred action comes first and cancel last: focus still goes to cancel.
    mounted.splice(0).forEach((m) => m.unmount())
    await openAlert({ actions: [save, cancel], stacked: true })
    expect(labels()).toEqual(['Save', 'Cancel'])
    expect(document.activeElement).toBe(button('Cancel'))
  })

  it('initial focus goes to a field in the content, which draws flat (no glass inside the glass)', async () => {
    const name = ref('Summer')
    await openAlert({ actions: [cancel, save] }, () => h(WGlassField, { label: 'Name', modelValue: name.value }))
    const input = panel().querySelector('input')!
    expect(document.activeElement).toBe(input)
    expect(panel().querySelector('.wk-glass-field--flat')).toBeTruthy()
    expect(panel().querySelectorAll('.wk-glass').length).toBe(0) // the panel is the only glass
  })

  it('Esc chooses cancel (reason esc); with no cancel action Esc does nothing, unless it is the only action', async () => {
    const a = await openAlert()
    key('Escape')
    expect(a.onAction).toHaveBeenCalledWith(cancel, 'Cancel')
    expect(a.onClose).toHaveBeenCalledWith('esc')
    mounted.splice(0).forEach((m) => m.unmount())

    const b = await openAlert({ actions: [del, save] })
    key('Escape')
    expect(b.open.value).toBe(true)
    mounted.splice(0).forEach((m) => m.unmount())

    const c = await openAlert({ actions: [{ label: 'OK' }] })
    key('Escape')
    expect(c.open.value).toBe(false)
  })

  it('Esc while an input method composes does nothing', async () => {
    const { open } = await openAlert()
    key('Escape', document.activeElement!, { isComposing: true })
    expect(open.value).toBe(true)
  })

  it('Enter chooses the preferred action from a field or the panel, but not from another button', async () => {
    const a = await openAlert({ actions: [cancel, save] }, () => h('input', { id: 'f' }))
    // On the focused Cancel button, Enter is that button's own (native click).
    key('Enter', button('Cancel'))
    expect(a.onAction).not.toHaveBeenCalled()
    key('Enter', document.getElementById('f')!)
    expect(a.onAction).toHaveBeenCalledWith(save, 'Save')
    mounted.splice(0).forEach((m) => m.unmount())

    const b = await openAlert({ actions: [cancel, { ...save, disabled: true }] }, () => h('input', { id: 'f' }))
    key('Enter', document.getElementById('f')!)
    expect(b.open.value).toBe(true)
    key('Enter', document.getElementById('f')!, { shiftKey: true })
    expect(b.onAction).not.toHaveBeenCalled()
  })

  it('a tap on the dimmed page does nothing', async () => {
    const { open } = await openAlert()
    document.querySelector<HTMLElement>('.wk-glass-alert__scrim')!.click()
    expect(open.value).toBe(true)
  })

  it('opened from a dialog, Esc closes only the alert (shared modal stack)', async () => {
    const dialogOpen = ref(true)
    const alertOpen = ref(false)
    const Host = defineComponent({
      setup: () => () =>
        h(WDialog, { open: dialogOpen.value, 'onUpdate:open': (v: boolean) => (dialogOpen.value = v), title: 'Edit' }, {
          default: () =>
            h(WGlassAlert, { open: alertOpen.value, 'onUpdate:open': (v: boolean) => (alertOpen.value = v), title: 'Discard changes?', actions: [cancel, { label: 'Discard', role: 'destructive' }] }),
        }),
    })
    mounted.push(mount(Host, { attachTo: document.body }))
    await flush()
    alertOpen.value = true
    await flush()
    key('Escape')
    expect(alertOpen.value).toBe(false)
    expect(dialogOpen.value).toBe(true)
    await flush()
    key('Escape')
    expect(dialogOpen.value).toBe(false)
  })

  it('press and slide: release on another action chooses it, and its click is swallowed', async () => {
    const { onAction } = await openAlert()
    const from = button('Cancel')
    const to = button('Delete')
    const at = vi.fn<(x: number, y: number) => Element | null>(() => from)
    document.elementFromPoint = at
    from.dispatchEvent(pointer('pointerdown', { clientX: 10, clientY: 10, button: 0, pointerType: 'touch' }))
    await nextTick()
    expect(from.classList.contains('wk-glass-alert__action--pressed')).toBe(true)
    at.mockReturnValue(to)
    window.dispatchEvent(pointer('pointermove', { clientX: 200, clientY: 10, pointerType: 'touch' }))
    await nextTick()
    expect(to.classList.contains('wk-glass-alert__action--pressed')).toBe(true)
    expect(from.classList.contains('wk-glass-alert__action--pressed')).toBe(false)
    expect(document.querySelector('.wk-glass-alert--sliding')).toBeTruthy()
    window.dispatchEvent(pointer('pointerup', { clientX: 200, clientY: 10, pointerType: 'touch' }))
    expect(onAction).toHaveBeenCalledWith(del, 'Delete')
    from.click() // the click that ends the gesture
    expect(onAction).toHaveBeenCalledTimes(1)
  })

  it('press and slide: released off every action, or cancelled, chooses nothing; released on the start, its click does', async () => {
    const { onAction } = await openAlert()
    const from = button('Cancel')
    const at = vi.fn<(x: number, y: number) => Element | null>(() => document.body)
    document.elementFromPoint = at
    from.dispatchEvent(pointer('pointerdown', { button: 0, pointerType: 'mouse' }))
    window.dispatchEvent(pointer('pointerup', { pointerType: 'mouse' }))
    expect(onAction).not.toHaveBeenCalled()
    from.dispatchEvent(pointer('pointerdown', { button: 0, pointerType: 'mouse' }))
    window.dispatchEvent(pointer('pointercancel', { pointerType: 'mouse' }))
    await nextTick()
    expect(from.classList.contains('wk-glass-alert__action--pressed')).toBe(false)
    at.mockReturnValue(from)
    from.dispatchEvent(pointer('pointerdown', { button: 0, pointerType: 'mouse' }))
    window.dispatchEvent(pointer('pointerup', { pointerType: 'mouse' }))
    expect(onAction).not.toHaveBeenCalled() // not by the slide…
    from.click() // …but by its own click
    expect(onAction).toHaveBeenCalledWith(cancel, 'Cancel')
  })

  it('press and slide: sliding off and back onto the first action chooses it (a moved touch never clicks)', async () => {
    const { onAction } = await openAlert()
    const from = button('Cancel')
    const at = vi.fn<(x: number, y: number) => Element | null>(() => from)
    document.elementFromPoint = at
    from.dispatchEvent(pointer('pointerdown', { pointerType: 'touch' }))
    at.mockReturnValue(document.body)
    window.dispatchEvent(pointer('pointermove', { pointerType: 'touch' }))
    at.mockReturnValue(from)
    window.dispatchEvent(pointer('pointermove', { pointerType: 'touch' }))
    window.dispatchEvent(pointer('pointerup', { pointerType: 'touch' }))
    expect(onAction).toHaveBeenCalledWith(cancel, 'Cancel')
    from.click() // were the engine to click as well, it is swallowed
    expect(onAction).toHaveBeenCalledTimes(1)
  })

  it('a right-click or a press on a disabled action starts no slide', async () => {
    await openAlert({ actions: [cancel, { ...save, disabled: true }] })
    button('Cancel').dispatchEvent(pointer('pointerdown', { button: 2, pointerType: 'mouse' }))
    button('Save').dispatchEvent(pointer('pointerdown', { button: 0, pointerType: 'mouse' }))
    await nextTick()
    expect(document.querySelector('.wk-glass-alert__action--pressed')).toBeNull()
  })

  it('keeps the writing direction of where it is declared', async () => {
    const open = ref(true)
    const Host = defineComponent({ setup: () => () => h('div', { dir: 'rtl' }, [h(WGlassAlert, { open: open.value, title: 'x' })]) })
    mounted.push(mount(Host, { attachTo: document.body }))
    await flush()
    expect(document.querySelector('.wk-glass-alert')!.getAttribute('dir')).toBe('rtl')
  })

  it('reduced motion: the panel only fades (class), and durations shorten', async () => {
    setMedia('(prefers-reduced-motion: reduce)', true)
    try {
      await openAlert()
      expect(document.querySelector('.wk-glass-alert--reduced')).toBeTruthy()
    } finally {
      setMedia('(prefers-reduced-motion: reduce)', false)
    }
  })

  it('close() closes without an action; unmounting while open releases everything', async () => {
    const open = ref(true)
    const onAction = vi.fn()
    const onClose = vi.fn()
    const alert = ref<InstanceType<typeof WGlassAlert> | null>(null)
    const Host = defineComponent({
      setup: () => () => h(WGlassAlert, { ref: alert, open: open.value, 'onUpdate:open': (v: boolean) => (open.value = v), title: 'x', onAction, onClose }),
    })
    const w = mount(Host, { attachTo: document.body })
    await flush()
    alert.value!.close()
    expect(open.value).toBe(false)
    expect(onClose).toHaveBeenCalledWith('action')
    expect(onAction).not.toHaveBeenCalled()
    open.value = true
    await flush()
    w.unmount()
    expect(document.documentElement.style.overflow).toBe('')
    key('Escape', document.body)
  })
})

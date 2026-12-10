import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WSideSheet from '../../src/components/WSideSheet/WSideSheet.vue'
import { pointer, setViewport } from '../helpers.ts'

const mounted: VueWrapper[] = []
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  document.body.innerHTML = ''
  document.documentElement.removeAttribute('dir')
  setViewport(1280)
})
const flush = async () => {
  await nextTick()
  await nextTick()
  await new Promise((r) => setTimeout(r, 0))
}

function mountSheet(props: Record<string, unknown> = {}, initial = true) {
  const open = ref(initial)
  const reasons: string[] = []
  const backs: number[] = []
  const w = mount(
    defineComponent({
      setup: () => () =>
        h(
          WSideSheet,
          {
            open: open.value,
            'onUpdate:open': (v: boolean) => (open.value = v),
            onClose: (x: string) => reasons.push(x),
            onBack: () => backs.push(1),
            title: 'Filters',
            ...props,
          },
          {
            default: () => h('input', { 'aria-label': 'Query', class: 'q' }),
            actions: ({ close }: { close: () => void }) => h('button', { class: 'apply', onClick: () => close() }, 'Apply'),
          },
        ),
    }),
    { attachTo: document.body },
  )
  mounted.push(w)
  return { w, open, reasons, backs }
}
const panel = () => document.querySelector<HTMLElement>('.wk-side-sheet__panel')!

describe('WSideSheet (modal)', () => {
  it('is a modal dialog labelled by its title, with focus moved inside and restored on close', async () => {
    const trigger = document.createElement('button')
    document.body.appendChild(trigger)
    trigger.focus()
    const a = mountSheet({}, false)
    a.open.value = true
    await flush()
    const dlg = document.querySelector<HTMLElement>('[role="dialog"]')
    expect(dlg).not.toBeNull()
    expect(dlg!.getAttribute('aria-modal')).toBe('true')
    const title = document.getElementById(dlg!.getAttribute('aria-labelledby')!)
    expect(title?.textContent).toBe('Filters')
    expect(dlg!.contains(document.activeElement)).toBe(true)
    a.open.value = false
    await flush()
    expect(document.activeElement).toBe(trigger)
  })

  it('closes on Esc, scrim, the close button and the actions slot (with reasons)', async () => {
    const a = mountSheet()
    await flush()
    panel().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    await flush()
    expect(a.open.value).toBe(false)
    a.open.value = true
    await flush()
    document.querySelector<HTMLElement>('.wk-side-sheet__scrim')!.click()
    await flush()
    a.open.value = true
    await flush()
    document.querySelector<HTMLElement>('.wk-side-sheet__close')!.click()
    await flush()
    a.open.value = true
    await flush()
    document.querySelector<HTMLElement>('.apply')!.click()
    await flush()
    expect(a.open.value).toBe(false)
    expect(a.reasons).toEqual(['esc', 'backdrop', 'close-button', 'action'])
  })

  it('show-back renders a labelled back button that emits back (and does not close)', async () => {
    const a = mountSheet({ showBack: true, backLabel: 'Previous step' })
    await flush()
    const back = document.querySelector<HTMLElement>('.wk-side-sheet__back')
    expect(back).not.toBeNull()
    expect(back!.getAttribute('aria-label')).toBe('Previous step')
    back!.click()
    await flush()
    expect(a.backs).toHaveLength(1)
    expect(a.open.value).toBe(true)
  })

  it('without a title, `label` names the dialog', async () => {
    mountSheet({ title: undefined, label: 'Details' })
    await flush()
    const dlg = document.querySelector('[role="dialog"]')!
    expect(dlg.getAttribute('aria-label')).toBe('Details')
    expect(dlg.hasAttribute('aria-labelledby')).toBe(false)
  })

  const swipe = (dx: number, dy = 0, target: Element = panel()) => {
    target.dispatchEvent(pointer('pointerdown', { clientX: 300, clientY: 100, pointerType: 'touch', bubbles: true }))
    target.dispatchEvent(pointer('pointermove', { clientX: 300 + dx / 2, clientY: 100 + dy / 2, pointerType: 'touch', bubbles: true }))
    target.dispatchEvent(pointer('pointermove', { clientX: 300 + dx, clientY: 100 + dy, pointerType: 'touch', bubbles: true }))
    target.dispatchEvent(pointer('pointerup', { clientX: 300 + dx, clientY: 100 + dy, pointerType: 'touch', bubbles: true }))
  }

  it('swipe toward its edge closes (end side, LTR = rightward); vertical and inward drags do not', async () => {
    const a = mountSheet()
    await flush()
    swipe(0, 200)
    await flush()
    expect(a.open.value).toBe(true)
    swipe(-200)
    await flush()
    expect(a.open.value).toBe(true)
    expect(document.querySelector<HTMLElement>('.wk-side-sheet')!.style.getPropertyValue('--_drag')).toBe('0px')
    swipe(200)
    await flush()
    expect(a.open.value).toBe(false)
    expect(a.reasons).toEqual(['drag'])
  })

  it('the closing direction follows side and writing direction', async () => {
    const a = mountSheet({ side: 'start' })
    await flush()
    swipe(200)
    await flush()
    expect(a.open.value).toBe(true)
    swipe(-200)
    await flush()
    expect(a.open.value).toBe(false)
    a.w.unmount()
    mounted.length = 0
    document.body.innerHTML = ''

    document.documentElement.setAttribute('dir', 'rtl')
    const trigger = document.createElement('button')
    document.body.appendChild(trigger)
    trigger.focus()
    const b = mountSheet({}, false)
    b.open.value = true
    await flush()
    expect(document.querySelector('.wk-side-sheet')!.getAttribute('dir')).toBe('rtl')
    swipe(-200)
    await flush()
    expect(b.open.value).toBe(false)
  })

  it('drags that start on a text field do not move the sheet', async () => {
    const a = mountSheet()
    await flush()
    swipe(300, 0, document.querySelector('.q')!)
    await flush()
    expect(a.open.value).toBe(true)
  })

  it('a cancelled swipe snaps back and never closes', async () => {
    const a = mountSheet()
    await flush()
    panel().dispatchEvent(pointer('pointerdown', { clientX: 100, clientY: 100, pointerType: 'touch' }))
    panel().dispatchEvent(pointer('pointermove', { clientX: 200, clientY: 100, pointerType: 'touch' }))
    panel().dispatchEvent(pointer('pointermove', { clientX: 400, clientY: 100, pointerType: 'touch' }))
    panel().dispatchEvent(pointer('pointercancel', { clientX: 400, clientY: 100, pointerType: 'touch' }))
    await flush()
    expect(a.open.value).toBe(true)
    expect(document.querySelector('.wk-side-sheet--dragging')).toBeNull()
  })
})

describe('WSideSheet (standard)', () => {
  it('renders an in-layout complementary landmark without dialog semantics', async () => {
    mountSheet({ modal: false })
    await flush()
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    const aside = document.querySelector('aside.wk-side-sheet--standard')
    expect(aside).not.toBeNull()
    expect(aside!.classList.contains('wk-side-sheet--open')).toBe(true)
    expect(document.getElementById(aside!.getAttribute('aria-labelledby')!)?.textContent).toBe('Filters')
  })

  it('closing keeps the content mounted (state preserved) and toggles the open class; Esc does nothing', async () => {
    const a = mountSheet({ modal: false })
    await flush()
    const input = document.querySelector<HTMLInputElement>('.q')!
    input.value = 'kept'
    document.querySelector<HTMLElement>('.wk-side-sheet__close')!.click()
    await flush()
    expect(a.open.value).toBe(false)
    expect(document.querySelector('.wk-side-sheet--open')).toBeNull()
    expect(document.querySelector<HTMLInputElement>('.q')!.value).toBe('kept')
    a.open.value = true
    await flush()
    panel().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    await flush()
    expect(a.open.value).toBe(true)
  })

  it('closing from inside gives focus back to the control that opened it (the sheet hides in place)', async () => {
    const opener = document.createElement('button')
    document.body.append(opener)
    opener.focus()
    const a = mountSheet({ modal: false }, false)
    a.open.value = true
    await nextTick()
    await nextTick()
    const close = document.querySelector<HTMLButtonElement>('aside .wk-side-sheet__close')!
    close.focus()
    close.click()
    await nextTick()
    expect(a.open.value).toBe(false)
    expect(document.activeElement).toBe(opener)
    opener.remove()
  })

  it('modal="auto" is modal in compact windows and standard from expanded up', async () => {
    setViewport(390)
    mountSheet({ modal: 'auto' })
    await flush()
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
    mounted.splice(0).forEach((w) => w.unmount())
    document.body.innerHTML = ''
    setViewport(1280)
    mountSheet({ modal: 'auto' })
    await flush()
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(document.querySelector('aside.wk-side-sheet--standard')).not.toBeNull()
  })
})

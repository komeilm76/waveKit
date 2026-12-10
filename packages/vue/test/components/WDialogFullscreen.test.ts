import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { mount, type VueWrapper } from '@vue/test-utils'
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
type Close = (reason?: string) => Promise<boolean>

function mountDialog(props: Record<string, unknown> = {}, extraSlots: Record<string, unknown> = {}) {
  const open = ref(true)
  const Host = defineComponent({
    setup: () => () =>
      h(
        WDialog,
        { open: open.value, 'onUpdate:open': (v: boolean) => (open.value = v), title: 'New event', ...props },
        {
          default: () => h('input', { id: 'field' }),
          confirm: ({ close }: { close: Close }) => h('button', { id: 'save', onClick: () => close('action') }, 'Save'),
          ...extraSlots,
        },
      ),
  })
  const w = mount(Host, { attachTo: document.body })
  mounted.push(w)
  return { w, open, dialog: () => w.findComponent(WDialog) }
}
const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector<T>(s)

describe('WDialog fullscreen (M3 full-screen dialog)', () => {
  beforeEach(() => setViewport(1280))
  afterEach(() => {
    mounted.splice(0).forEach((w) => w.unmount())
    expect(document.documentElement.style.overflow).toBe('')
    document.body.innerHTML = ''
  })

  it('fills the window: modifier classes, never a sheet, still a modal dialog', async () => {
    setViewport(390)
    mountDialog({ fullscreen: true })
    await flush()
    expect($('.wk-dialog--fullscreen')).toBeTruthy()
    expect($('.wk-dialog__panel--fullscreen')).toBeTruthy()
    expect($('.wk-dialog--sheet')).toBeNull()
    expect($('.wk-dialog__grabber')).toBeNull()
    const panel = $('.wk-dialog__panel')!
    expect(panel.getAttribute('role')).toBe('dialog')
    expect(panel.getAttribute('aria-modal')).toBe('true')
  })

  it('header order: close icon first, then the title, then the confirm action', async () => {
    mountDialog({ fullscreen: true })
    await flush()
    const header = $('.wk-dialog__header')!
    expect(header.children[0]!.classList.contains('wk-dialog__close')).toBe(true)
    expect(header.children[0]!.classList.contains('wk-dialog__close--start')).toBe(true)
    expect(header.children[1]!.classList.contains('wk-dialog__title')).toBe(true)
    expect(header.children[2]!.classList.contains('wk-dialog__confirm')).toBe(true)
    expect(header.querySelector('#save')).toBeTruthy()
    // the confirm action is not repeated in an actions row
    expect($('.wk-dialog__actions')).toBeNull()
    expect(document.querySelectorAll('.wk-dialog__close')).toHaveLength(1)
  })

  it("'compact': full screen only on compact windows, a basic dialog (confirm in the actions row) elsewhere", async () => {
    const { w } = mountDialog({ fullscreen: 'compact' })
    await flush()
    expect($('.wk-dialog--fullscreen')).toBeNull()
    expect($('.wk-dialog__actions #save')).toBeTruthy()
    expect($('.wk-dialog__close--start')).toBeNull()
    // the variant swaps when the window resizes
    setViewport(390)
    await flush()
    await w.vm.$nextTick()
    expect($('.wk-dialog--fullscreen')).toBeTruthy()
    expect($('.wk-dialog__header #save')).toBeTruthy()
    expect($('.wk-dialog--sheet')).toBeNull()
  })

  it('the header takes its on-scroll style once the body scrolls, and drops it at the top', async () => {
    mountDialog({ fullscreen: true })
    await flush()
    const body = $('.wk-dialog__body')!
    body.scrollTop = 40
    body.dispatchEvent(new Event('scroll'))
    await flush()
    expect($('.wk-dialog__panel--scrolled')).toBeTruthy()
    body.scrollTop = 0
    body.dispatchEvent(new Event('scroll'))
    await flush()
    expect($('.wk-dialog__panel--scrolled')).toBeNull()
  })

  it('the scrolled state does not leak into the next opening', async () => {
    const { open } = mountDialog({ fullscreen: true })
    await flush()
    const body = $('.wk-dialog__body')!
    body.scrollTop = 40
    body.dispatchEvent(new Event('scroll'))
    await flush()
    open.value = false
    await flush()
    open.value = true
    await flush()
    expect($('.wk-dialog__panel--scrolled')).toBeNull()
  })

  it('the actions slot learns which layout shows, so a dismiss-only Cancel can stay out of the full-screen one', async () => {
    const seen: boolean[] = []
    const actions = ({ close, fullscreen }: { close: Close; fullscreen: boolean }) => {
      seen.push(fullscreen)
      return fullscreen ? null : h('button', { id: 'cancel', onClick: () => close() }, 'Cancel')
    }
    setViewport(390)
    mountDialog({ fullscreen: 'compact' }, { actions })
    await flush()
    expect(seen.at(-1)).toBe(true)
    expect($('#cancel')).toBeNull()
    expect($('.wk-dialog__actions')!.children).toHaveLength(0) // hidden by :empty (no padded row)
    mounted.splice(0).forEach((w) => w.unmount())
    setViewport(1280)
    mountDialog({ fullscreen: 'compact' }, { actions })
    await flush()
    expect(seen.at(-1)).toBe(false)
    const row = [...$('.wk-dialog__actions')!.children].map((e) => e.id)
    expect(row).toEqual(['cancel', 'save']) // Cancel, then the confirm action last
    const css = readFileSync(join(__dirname, '../../../core/src/styles/components/dialog.css'), 'utf8')
    expect(css).toMatch(/\.wk-dialog__actions:empty\s*\{\s*display:\s*none;\s*\}/)
  })

  it('confirm closes with reason "action"', async () => {
    const { open, dialog } = mountDialog({ fullscreen: true })
    await flush()
    $('#save')!.click()
    await flush()
    expect(open.value).toBe(false)
    expect(dialog().emitted('close')?.[0]).toEqual(['action'])
  })

  it('a basic dialog without `fullscreen` keeps its DOM (no new classes or wrappers)', async () => {
    mountDialog({}, { confirm: undefined })
    await flush()
    const panel = $('.wk-dialog__panel')!
    expect(panel.className).not.toMatch(/fullscreen|scrolled/)
    expect($('.wk-dialog__confirm')).toBeNull()
  })
})

describe('WDialog beforeClose', () => {
  beforeEach(() => setViewport(1280))
  afterEach(() => {
    mounted.splice(0).forEach((w) => w.unmount())
    document.body.innerHTML = ''
  })

  it('a veto keeps the dialog open, for every reason; the reason is passed', async () => {
    const reasons: string[] = []
    const { open, dialog } = mountDialog({ fullscreen: true, beforeClose: (r: string) => (reasons.push(r), false) })
    await flush()
    $('.wk-dialog__close')!.click()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    $('#save')!.click()
    await flush()
    expect(reasons).toEqual(['close-button', 'esc', 'action'])
    expect(open.value).toBe(true)
    expect(dialog().emitted('close')).toBeUndefined()
  })

  it('async: waits for the answer, then closes; a second request meanwhile is ignored', async () => {
    let answer!: (v: boolean) => void
    let calls = 0
    const { open, dialog } = mountDialog({
      fullscreen: true,
      beforeClose: () => {
        calls++
        return new Promise<boolean>((r) => (answer = r))
      },
    })
    await flush()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await flush()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await flush()
    expect(calls).toBe(1)
    expect(open.value).toBe(true)
    answer(true)
    await flush()
    expect(open.value).toBe(false)
    expect(dialog().emitted('close')).toEqual([['esc']])
  })

  it('returning nothing (or true) closes', async () => {
    const { open } = mountDialog({ beforeClose: () => undefined })
    await flush()
    $<HTMLElement>('.wk-dialog__close')!.click()
    await flush()
    expect(open.value).toBe(false)
  })

  it('the slot close() resolves to whether the dialog closed', async () => {
    let veto = true
    let result: Promise<boolean> | undefined
    mountDialog(
      { beforeClose: () => !veto },
      { confirm: ({ close }: { close: Close }) => h('button', { id: 'save', onClick: () => (result = close('action')) }, 'Save') },
    )
    await flush()
    $('#save')!.click()
    expect(await result).toBe(false)
    veto = false
    $('#save')!.click()
    expect(await result).toBe(true)
  })

  it('a sheet dragged down but vetoed springs back', async () => {
    setViewport(390)
    const { open } = mountDialog({ beforeClose: () => false })
    await flush()
    const grabber = $('.wk-dialog__grabber')!
    grabber.dispatchEvent(new PointerEvent('pointerdown', { clientY: 100, pointerType: 'touch', bubbles: true }))
    grabber.dispatchEvent(new PointerEvent('pointermove', { clientY: 400, pointerType: 'touch', bubbles: true }))
    grabber.dispatchEvent(new PointerEvent('pointerup', { clientY: 400, pointerType: 'touch', bubbles: true }))
    await flush()
    expect(open.value).toBe(true)
    expect($('.wk-dialog__panel')!.style.transform || '').not.toMatch(/translateY\([1-9]/)
  })
})

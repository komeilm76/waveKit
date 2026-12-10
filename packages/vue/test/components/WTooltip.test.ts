import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WDialog from '../../src/components/WDialog/WDialog.vue'
import WTooltip from '../../src/components/WTooltip/WTooltip.vue'

const tip = () => document.querySelector<HTMLElement>('[role="tooltip"]')!
const visible = () => tip().style.display !== 'none'

describe('WTooltip', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    vi.useRealTimers()
    document.body.innerHTML = ''
  })

  const mountTip = (props = {}) =>
    mount(WTooltip, { attachTo: document.body, props: { text: 'Copy link', delay: 300, ...props }, slots: { default: () => h('button', 'Copy') } })

  it('links trigger and tooltip via aria-describedby', () => {
    const w = mountTip()
    expect(w.get('button').attributes('aria-describedby')).toBe(tip().id)
    expect(tip().textContent).toContain('Copy link')
  })

  it('mouse: shows after the delay, hides on leave', async () => {
    const w = mountTip()
    await w.get('.wk-tooltip-trigger').trigger('pointerenter', { pointerType: 'mouse' })
    vi.advanceTimersByTime(299)
    await nextTick()
    expect(visible()).toBe(false)
    vi.advanceTimersByTime(1)
    await nextTick()
    expect(visible()).toBe(true)
    await w.get('.wk-tooltip-trigger').trigger('pointerleave', { pointerType: 'mouse' })
    vi.advanceTimersByTime(150)
    await nextTick()
    expect(visible()).toBe(false)
  })

  it('touch: long-press shows, then auto-hides after release', async () => {
    const w = mountTip()
    const t = w.get('.wk-tooltip-trigger')
    await t.trigger('pointerenter', { pointerType: 'touch' })
    await t.trigger('pointerdown', { pointerType: 'touch' })
    vi.advanceTimersByTime(500)
    await nextTick()
    expect(visible()).toBe(true)
    await t.trigger('pointerup', { pointerType: 'touch' })
    vi.advanceTimersByTime(1500)
    await nextTick()
    expect(visible()).toBe(false)
  })

  it('Escape dismisses (WCAG 1.4.13)', async () => {
    const w = mountTip({ delay: 0 })
    await w.get('.wk-tooltip-trigger').trigger('pointerenter', { pointerType: 'mouse' })
    vi.advanceTimersByTime(0)
    await nextTick()
    expect(visible()).toBe(true)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    vi.advanceTimersByTime(0)
    await nextTick()
    expect(visible()).toBe(false)
  })

  it('inside a dialog, the first Escape dismisses only the tooltip and the next one the dialog', async () => {
    const dialogOpen = ref(true)
    const tipOpen = ref(false)
    mount(
      defineComponent({
        setup: () => () =>
          h(WDialog, { open: dialogOpen.value, 'onUpdate:open': (v: boolean) => (dialogOpen.value = v), title: 'Share' }, () =>
            h(WTooltip, { text: 'Copy link', open: tipOpen.value, 'onUpdate:open': (v: boolean) => (tipOpen.value = v) }, () => h('button', 'Copy')),
          ),
      }),
      { attachTo: document.body },
    )
    await vi.advanceTimersByTimeAsync(50)
    tipOpen.value = true
    await nextTick()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await vi.advanceTimersByTimeAsync(0)
    expect(tipOpen.value).toBe(false)
    expect(dialogOpen.value).toBe(true)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await vi.advanceTimersByTimeAsync(0)
    expect(dialogOpen.value).toBe(false)
  })

  it('disabled never shows', async () => {
    const w = mountTip({ disabled: true, delay: 0 })
    await w.get('.wk-tooltip-trigger').trigger('pointerenter', { pointerType: 'mouse' })
    vi.advanceTimersByTime(10)
    await nextTick()
    expect(visible()).toBe(false)
  })
})

describe('WTooltip — rich', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    vi.useRealTimers()
    document.body.innerHTML = ''
  })
  const mountRich = (withActions: boolean) =>
    mount(WTooltip, {
      attachTo: document.body,
      props: { variant: 'rich', title: 'Backup is off', text: 'Photos stay on this device.', delay: 0 },
      slots: {
        default: () => h('button', { class: 'trigger' }, 'Info'),
        ...(withActions ? { actions: ({ close }: { close: () => void }) => [h('button', { class: 'act1', onClick: close }, 'Turn on'), h('button', { class: 'act2' }, 'Later')] } : {}),
      },
    })
  const open = async (w: ReturnType<typeof mountRich>) => {
    ;(w.get('.trigger').element as HTMLElement).focus()
    await w.get('.wk-tooltip-trigger').trigger('focusin')
    vi.advanceTimersByTime(1)
    await nextTick()
  }
  const panel = () => document.querySelector<HTMLElement>('.wk-tooltip--rich')!
  const key = (el: Element, k: string, shiftKey = false) => {
    const e = new KeyboardEvent('keydown', { key: k, shiftKey, bubbles: true, cancelable: true })
    el.dispatchEvent(e)
    return e
  }

  it('without actions: still a tooltip, with title and supporting text', () => {
    const w = mountRich(false)
    expect(panel().getAttribute('role')).toBe('tooltip')
    expect(panel().querySelector('.wk-tooltip__title')!.textContent).toBe('Backup is off')
    expect(panel().querySelector('.wk-tooltip__supporting')!.textContent).toBe('Photos stay on this device.')
    expect(w.get('.trigger').attributes('aria-describedby')).toBe(panel().id)
  })

  it('with actions: a dialog labelled by its title; the trigger is described by the text only', () => {
    const w = mountRich(true)
    expect(panel().getAttribute('role')).toBe('dialog')
    expect(document.getElementById(panel().getAttribute('aria-labelledby')!)!.textContent).toBe('Backup is off')
    const desc = w.get('.trigger').attributes('aria-describedby')!
    expect(document.getElementById(desc)!.textContent).toBe('Photos stay on this device.')
  })

  it('Tab from the trigger enters the actions; Tab past the last returns to the trigger and closes; Shift+Tab on the first goes back', async () => {
    const w = mountRich(true)
    await open(w)
    expect(panel().style.display).not.toBe('none')
    const trigger = w.get('.trigger').element as HTMLElement
    const tabIn = key(trigger, 'Tab')
    expect(tabIn.defaultPrevented).toBe(true)
    expect(document.activeElement?.className).toBe('act1')
    const back = key(document.activeElement!, 'Tab', true)
    expect(back.defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(trigger)
    key(trigger, 'Tab')
    ;(document.querySelector('.act2') as HTMLElement).focus()
    const out = key(document.activeElement!, 'Tab')
    // Not prevented: the browser continues from the trigger to the next element in the page.
    expect(out.defaultPrevented).toBe(false)
    expect(document.activeElement).toBe(trigger)
  })

  it('focus moving from the trigger into the actions keeps it open; Esc closes and restores focus', async () => {
    const w = mountRich(true)
    await open(w)
    const act = document.querySelector<HTMLElement>('.act1')!
    await w.get('.wk-tooltip-trigger').trigger('focusout', { relatedTarget: act })
    act.focus()
    vi.advanceTimersByTime(500)
    await nextTick()
    expect(panel().style.display).not.toBe('none')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    vi.advanceTimersByTime(1)
    await nextTick()
    expect(panel().style.display).toBe('none')
    expect(document.activeElement).toBe(w.get('.trigger').element)
  })

  it('the actions slot receives close()', async () => {
    const w = mountRich(true)
    await open(w)
    document.querySelector<HTMLElement>('.act1')!.click()
    vi.advanceTimersByTime(1)
    await nextTick()
    expect(panel().style.display).toBe('none')
    void w
  })

  it('touch long-press opens and it persists after release until a tap elsewhere', async () => {
    const w = mountRich(true)
    const t = w.get('.wk-tooltip-trigger')
    await t.trigger('pointerdown', { pointerType: 'touch' })
    vi.advanceTimersByTime(500)
    await t.trigger('pointerup', { pointerType: 'touch' })
    vi.advanceTimersByTime(3000)
    await nextTick()
    expect(panel().style.display).not.toBe('none')
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }))
    vi.advanceTimersByTime(1)
    await nextTick()
    expect(panel().style.display).toBe('none')
  })
})

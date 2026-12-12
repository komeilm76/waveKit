import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WCalendar from '../../src/components/WCalendar/WCalendar.vue'
import WDatePicker from '../../src/components/WDatePicker/WDatePicker.vue'
import WClockDial from '../../src/components/WTimePicker/WClockDial.vue'
import WTimePicker from '../../src/components/WTimePicker/WTimePicker.vue'
import { pointer, setViewport } from '../helpers.ts'

const mounted: VueWrapper[] = []
const key = (el: Element, k: string, init: KeyboardEventInit = {}) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }))
const flush = async () => {
  await nextTick()
  await nextTick()
  await new Promise((r) => setTimeout(r, 0))
  await nextTick()
}
beforeEach(() => setViewport(1280))
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  document.body.innerHTML = ''
})

function host<V>(component: unknown, initial: V, props: Record<string, unknown> = {}) {
  const value = ref(initial) as { value: V }
  const changes: unknown[] = []
  const w = mount(
    defineComponent({
      setup: () => () =>
        h(component as never, { modelValue: value.value, 'onUpdate:modelValue': (v: V) => (value.value = v), onChange: (v: unknown) => changes.push(v), ...props }),
    }),
    { attachTo: document.body },
  )
  mounted.push(w)
  return { w, value, changes }
}
const day = (label: string) => document.querySelector<HTMLButtonElement>(`.wk-calendar__day[aria-label="${label}"]`)!
const active = () => document.activeElement as HTMLElement

describe('WCalendar', () => {
  it('renders a 6-week grid with locale weekday headers and one tab stop', () => {
    host(WCalendar, '2026-12-06', { locale: 'en-US' })
    expect(document.querySelectorAll('.wk-calendar__grid tbody tr')).toHaveLength(6)
    expect(document.querySelectorAll('.wk-calendar__day')).toHaveLength(42)
    expect(document.querySelectorAll('.wk-calendar__day[tabindex="0"]')).toHaveLength(1)
    expect(document.querySelector('.wk-calendar__weekday abbr')!.getAttribute('title')).toBe('Sunday')
    expect(day('Sunday, December 6, 2026').getAttribute('tabindex')).toBe('0')
    expect(document.querySelector('.wk-calendar__title')!.textContent).toContain('December 2026')
  })

  it('starts weeks on Monday for de-DE', () => {
    host(WCalendar, '2026-12-06', { locale: 'de-DE' })
    expect(document.querySelector('.wk-calendar__weekday abbr')!.getAttribute('title')).toBe('Montag')
  })

  it('selects with click and keyboard (arrows, PageDown, Enter)', async () => {
    const { value } = host(WCalendar, '2026-12-06', { locale: 'en-US' })
    day('Thursday, December 10, 2026').click()
    expect(value.value).toBe('2026-12-10')
    await flush()
    const start = day('Thursday, December 10, 2026')
    start.focus()
    key(start, 'ArrowRight')
    await flush()
    expect(active().getAttribute('aria-label')).toBe('Friday, December 11, 2026')
    key(active(), 'ArrowDown')
    await flush()
    expect(active().getAttribute('aria-label')).toBe('Friday, December 18, 2026')
    key(active(), 'PageDown')
    await flush()
    expect(active().getAttribute('aria-label')).toBe('Monday, January 18, 2027')
    expect(document.querySelector('.wk-calendar__title')!.textContent).toContain('January 2027')
    key(active(), 'Enter')
    expect(value.value).toBe('2027-01-18')
  })

  it('picking a day of the next / previous month keeps focus on it after the grid changes month', async () => {
    const { value } = host(WCalendar, '2026-12-06', { locale: 'en-US' })
    const outside = day('Monday, November 30, 2026')
    expect(outside.classList).toContain('wk-calendar__day--outside')
    outside.focus()
    key(outside, 'Enter')
    await flush()
    expect(value.value).toBe('2026-11-30')
    expect(document.querySelector('.wk-calendar__title')!.textContent).toContain('November 2026')
    expect(active().getAttribute('aria-label')).toBe('Monday, November 30, 2026')
    expect(active().isConnected).toBe(true)
    expect(active().classList).not.toContain('wk-calendar__day--outside')
  })

  it('CSS: days of the adjacent months are selectable, so their text is not faded below 4.5:1 with opacity', () => {
    const css = readFileSync(join(__dirname, '../../../core/src/styles/components/calendar.css'), 'utf8')
    const rule = css.match(/\.wk-calendar__day--outside\s*\{([^}]*)\}/)?.[1] ?? ''
    expect(rule).toContain('color: var(--wk-color-on-surface-variant)')
    expect(rule).not.toMatch(/opacity/)
  })

  it('a value set from outside does not steal focus', async () => {
    const { value } = host(WCalendar, '2026-12-06', { locale: 'en-US' })
    const other = document.createElement('button')
    document.body.append(other)
    other.focus()
    ;(value as { value: string }).value = '2027-02-01'
    await flush()
    expect(document.activeElement).toBe(other)
  })

  it('respects min/max and isDateDisabled', async () => {
    const weekend = (iso: string) => [0, 6].includes(new Date(`${iso}T00:00:00Z`).getUTCDay())
    const { value } = host(WCalendar, null, { locale: 'en-US', min: '2026-12-03', max: '2026-12-20', defaultMonth: '2026-12-10', isDateDisabled: weekend })
    expect(day('Tuesday, December 1, 2026').getAttribute('aria-disabled')).toBe('true')
    day('Tuesday, December 1, 2026').click()
    day('Saturday, December 5, 2026').click()
    expect(value.value).toBeNull()
    expect(document.querySelector<HTMLButtonElement>('[aria-label="Previous month"]')!.disabled).toBe(true)
    expect(document.querySelector<HTMLButtonElement>('[aria-label="Next month"]')!.disabled).toBe(true)
    // keyboard clamps at max
    const d = day('Thursday, December 17, 2026')
    d.click()
    await flush()
    d.focus()
    key(d, 'ArrowDown')
    await flush()
    expect(active().getAttribute('aria-label')).toBe('Sunday, December 20, 2026')
  })

  it('range mode: two clicks in any order, hover preview, select emitted only when complete', async () => {
    const selects: unknown[] = []
    const { value } = host(WCalendar, null, { range: true, locale: 'en-US', defaultMonth: '2026-12-01', onSelect: (v: unknown) => selects.push(v) })
    day('Tuesday, December 15, 2026').click()
    await nextTick()
    expect(value.value).toEqual(['2026-12-15', null])
    expect(selects).toHaveLength(0)
    day('Thursday, December 10, 2026').dispatchEvent(pointer('pointerenter', { bubbles: false }))
    await nextTick()
    expect(document.querySelectorAll('.wk-calendar__cell--in-range').length).toBe(6)
    day('Thursday, December 10, 2026').click()
    await nextTick()
    expect(value.value).toEqual(['2026-12-10', '2026-12-15'])
    expect(selects).toEqual([['2026-12-10', '2026-12-15']])
    expect(document.querySelector('.wk-calendar__cell--range-start [aria-label]')!.getAttribute('aria-label')).toContain('December 10')
  })

  it('month arrows and touch swipe change the month; mouse drags do not', async () => {
    host(WCalendar, '2026-12-06', { locale: 'en-US' })
    const title = () => document.querySelector('.wk-calendar__title')!.textContent
    document.querySelector<HTMLButtonElement>('[aria-label="Next month"]')!.click()
    await nextTick()
    expect(title()).toContain('January 2027')
    const vp = document.querySelector('.wk-calendar__viewport')!
    vp.dispatchEvent(pointer('pointerdown', { pointerType: 'touch', clientX: 200, clientY: 100 }))
    vp.dispatchEvent(pointer('pointerup', { pointerType: 'touch', clientX: 100, clientY: 105 }))
    await nextTick()
    expect(title()).toContain('February 2027')
    vp.dispatchEvent(pointer('pointerdown', { pointerType: 'touch', clientX: 100, clientY: 100 }))
    vp.dispatchEvent(pointer('pointerup', { pointerType: 'touch', clientX: 220, clientY: 100 }))
    await nextTick()
    expect(title()).toContain('January 2027')
    vp.dispatchEvent(pointer('pointerdown', { clientX: 200, clientY: 100 }))
    vp.dispatchEvent(pointer('pointerup', { clientX: 50, clientY: 100 }))
    await nextTick()
    expect(title()).toContain('January 2027')
  })

  it('year view: title toggles a year list and picking a year returns to days', async () => {
    host(WCalendar, '2026-12-06', { locale: 'en-US' })
    document.querySelector<HTMLButtonElement>('.wk-calendar__title')!.click()
    await flush()
    expect(document.querySelector('.wk-calendar__years')).not.toBeNull()
    expect(active().textContent?.trim()).toBe('2026')
    ;[...document.querySelectorAll<HTMLButtonElement>('.wk-calendar__year')].find((b) => b.textContent?.trim() === '2030')!.click()
    await flush()
    expect(document.querySelector('.wk-calendar__years')).toBeNull()
    expect(document.querySelector('.wk-calendar__title')!.textContent).toContain('December 2030')
  })

  it('marks today with aria-current="date"', () => {
    host(WCalendar, null)
    expect(document.querySelectorAll('[aria-current="date"]')).toHaveLength(1)
  })
})

describe('WDatePicker', () => {
  const input = () => document.querySelector<HTMLInputElement>('.wk-date-picker .wk-field input')!
  async function type(text: string) {
    input().value = text
    input().dispatchEvent(new Event('input', { bubbles: true }))
    await nextTick()
    input().dispatchEvent(new FocusEvent('blur'))
    await nextTick()
  }

  it('parses typed dates in the locale order and shows a locale placeholder', async () => {
    const { value, changes } = host(WDatePicker, null, { label: 'Date', locale: 'en-GB' })
    expect(input().placeholder).toBe('DD/MM/YYYY')
    await type('3/4/2026')
    expect(value.value).toBe('2026-04-03')
    expect(changes).toEqual(['2026-04-03'])
    expect(input().value).toBe('03/04/2026')
    await type('2026-12-24')
    expect(value.value).toBe('2026-12-24')
  })

  it('keeps invalid text and explains the format; enforces min/max', async () => {
    const { value } = host(WDatePicker, '2026-01-01', { label: 'Date', locale: 'en-US', max: '2026-12-31' })
    await type('31/31/2026')
    expect(value.value).toBe('2026-01-01')
    expect(input().value).toBe('31/31/2026')
    expect(input().getAttribute('aria-invalid')).toBe('true')
    expect(document.body.textContent).toContain('Enter a date like MM/DD/YYYY')
    await type('1/5/2027')
    expect(document.body.textContent).toContain('This date is not available')
    await type('')
    expect(value.value).toBeNull()
  })

  it('opens a popover calendar on desktop; a click commits and returns focus', async () => {
    const { value } = host(WDatePicker, '2026-12-06', { label: 'Date', locale: 'en-US' })
    document.querySelector<HTMLButtonElement>('.wk-date-picker__toggle')!.click()
    await flush()
    expect(document.querySelector('.wk-popover .wk-calendar, .wk-date-picker__popover .wk-calendar')).not.toBeNull()
    day('Friday, December 25, 2026').click()
    await flush()
    expect(value.value).toBe('2026-12-25')
    expect(active()).toBe(input())
  })

  it('Escape gives focus back to what opened the calendar (the toggle, or the field after Alt+↓), never <body>', async () => {
    host(WDatePicker, '2026-03-14', { label: 'Date', locale: 'en-US' })
    const toggle = document.querySelector<HTMLButtonElement>('.wk-date-picker__toggle')!
    const esc = async () => {
      document.querySelector<HTMLElement>('.wk-calendar [tabindex="0"]')!.focus()
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
      await flush()
      expect(document.querySelector('.wk-calendar')).toBeNull()
    }
    toggle.focus()
    toggle.click()
    await flush()
    await esc()
    expect(document.activeElement).toBe(toggle)
    input().focus()
    key(input(), 'ArrowDown', { altKey: true })
    await flush()
    await esc()
    expect(document.activeElement).toBe(input())
    // A clicked button that took no focus (Safari): the field.
    ;(document.activeElement as HTMLElement).blur()
    toggle.click()
    await flush()
    await esc()
    expect(document.activeElement).toBe(input())
  })

  it('Alt+ArrowDown opens the calendar from the field', async () => {
    host(WDatePicker, null, { label: 'Date' })
    key(input(), 'ArrowDown', { altKey: true })
    await flush()
    expect(document.querySelector('.wk-calendar')).not.toBeNull()
    expect(document.querySelector('.wk-date-picker__toggle')!.getAttribute('aria-expanded')).toBe('true')
  })

  it('uses a sheet with Cancel/OK on phones (selection staged until OK)', async () => {
    setViewport(400)
    const { value } = host(WDatePicker, '2026-12-06', { label: 'Date', locale: 'en-US' })
    document.querySelector<HTMLButtonElement>('.wk-date-picker__toggle')!.click()
    await flush()
    expect(document.querySelector('.wk-dialog .wk-calendar')).not.toBeNull()
    day('Friday, December 25, 2026').click()
    await nextTick()
    expect(value.value).toBe('2026-12-06')
    ;[...document.querySelectorAll<HTMLButtonElement>('.wk-date-picker__action')].find((b) => b.textContent === 'OK')!.click()
    await flush()
    expect(value.value).toBe('2026-12-25')
  })

  it('submits the ISO value through a hidden input', () => {
    host(WDatePicker, '2026-12-06', { name: 'start', locale: 'de-DE' })
    expect(document.querySelector<HTMLInputElement>('input[type="hidden"][name="start"]')!.value).toBe('2026-12-06')
    expect(input().value).toBe('06.12.2026')
  })
})

describe('WTimePicker', () => {
  const input = () => document.querySelector<HTMLInputElement>('.wk-time-picker .wk-field input')!
  async function type(text: string) {
    input().value = text
    input().dispatchEvent(new Event('input', { bubbles: true }))
    await nextTick()
    input().dispatchEvent(new FocusEvent('blur'))
    await nextTick()
  }
  const segments = () => [...document.querySelectorAll<HTMLInputElement>('.wk-time-panel__segment')]

  it('parses loose typed times and snaps to step', async () => {
    const { value } = host(WTimePicker, null, { label: 'Time', locale: 'en-US', step: 15 })
    await type('9:37 pm')
    expect(value.value).toBe('21:30')
    expect(input().value).toBe('9:30 PM')
    await type('nonsense')
    expect(value.value).toBe('21:30')
    expect(input().getAttribute('aria-invalid')).toBe('true')
  })

  it('formats 24-hour in de-DE', () => {
    host(WTimePicker, '21:05', { locale: 'de-DE' })
    expect(input().value).toBe('21:05')
  })

  it('panel: spinbuttons with arrow keys, AM/PM, OK commits', async () => {
    const { value } = host(WTimePicker, '09:30', { label: 'Time', locale: 'en-US', step: 5 })
    document.querySelector<HTMLButtonElement>('.wk-date-picker__toggle')!.click()
    await flush()
    const [hour, minute] = segments()
    expect(hour!.getAttribute('role')).toBe('spinbutton')
    expect(hour!.value).toBe('09')
    key(hour!, 'ArrowUp')
    await nextTick()
    expect(segments()[0]!.value).toBe('10')
    key(minute!, 'ArrowDown')
    await nextTick()
    expect(segments()[1]!.value).toBe('25')
    document.querySelector<HTMLButtonElement>('.wk-time-panel__period button[aria-pressed="false"]')!.click()
    await nextTick()
    ;[...document.querySelectorAll<HTMLButtonElement>('.wk-time-panel .wk-date-picker__action')].find((b) => b.textContent === 'OK')!.click()
    await flush()
    expect(value.value).toBe('22:25')
  })

  it('RTL: hh:mm sits in an LTR group (stylesheet-backed) while AM/PM stays outside it', async () => {
    host(WTimePicker, '09:30', { locale: 'en-US' })
    document.querySelector<HTMLButtonElement>('.wk-date-picker__toggle')!.click()
    await flush()
    const hm = document.querySelector('.wk-time-panel__hm')!
    expect(hm.querySelectorAll('.wk-time-panel__segment')).toHaveLength(2)
    expect(hm.querySelector('.wk-time-panel__period')).toBeNull()
    expect(document.querySelector('.wk-time-panel__period')).not.toBeNull()
    const css = readFileSync(join(__dirname, '../../../core/src/styles/components/time-picker.css'), 'utf8')
    expect(css).toMatch(/\.wk-time-panel__hm\s*\{[^}]*direction:\s*ltr/)
  })

  it('Escape closes the panel and gives focus back to the toggle (the popover anchor is a wrapper)', async () => {
    host(WTimePicker, '09:30', { label: 'Time', locale: 'en-US' })
    const toggle = document.querySelector<HTMLButtonElement>('.wk-date-picker__toggle')!
    toggle.focus()
    toggle.click()
    await flush()
    await new Promise((r) => setTimeout(r, 0))
    expect(document.activeElement?.classList.contains('wk-time-panel__segment')).toBe(true)
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    await flush()
    expect(document.querySelector('.wk-time-panel')).toBeNull()
    expect(document.activeElement).toBe(toggle)
  })

  /** Types like a browser does: the segment's text changes and an `input` event fires (no `change` until blur). */
  async function typeInto(el: HTMLInputElement, text: string) {
    el.value = text
    el.dispatchEvent(new InputEvent('input', { bubbles: true, data: text }))
    await nextTick()
  }
  async function openPanel() {
    document.querySelector<HTMLButtonElement>('.wk-date-picker__toggle')!.click()
    await flush()
  }

  it('typing into a segment and Enter confirms (Enter comes before any change event)', async () => {
    const { value } = host(WTimePicker, '09:30', { hour12: false })
    await openPanel()
    const [hour, minute] = segments()
    await typeInto(hour!, '18')
    await typeInto(minute!, '45')
    key(segments()[1]!, 'Enter')
    await flush()
    expect(value.value).toBe('18:45')
    expect(document.querySelector('.wk-time-panel__period')).toBeNull()
  })

  it('the reported bug: type 11 in the hour, press Enter → 11:30 (not the old 9:30)', async () => {
    const { value } = host(WTimePicker, '09:30', { locale: 'en-US' })
    await openPanel()
    const hour = segments()[0]!
    hour.focus()
    await typeInto(hour, '1')
    expect(segments()[0]!.value).toBe('1') // shown as typed, not re-rendered as "01" mid-entry
    await typeInto(hour, '11')
    expect(document.activeElement).toBe(segments()[1]) // a complete hour moves on to the minutes
    key(document.activeElement as HTMLElement, 'Enter')
    await flush()
    expect(value.value).toBe('11:30')
  })

  it('a single digit + Enter in the hour segment is applied too', async () => {
    const { value } = host(WTimePicker, '09:30', { hour12: false })
    await openPanel()
    await typeInto(segments()[0]!, '1')
    key(segments()[0]!, 'Enter')
    await flush()
    expect(value.value).toBe('01:30')
  })

  it('auto-advance: 12-hour "7" and 24-hour "3" are complete, 24-hour "2" is not', async () => {
    host(WTimePicker, '09:30', { locale: 'en-US' })
    await openPanel()
    await typeInto(segments()[0]!, '7')
    expect(document.activeElement).toBe(segments()[1])
    await flush()
    mounted.splice(0).forEach((w) => w.unmount())
    host(WTimePicker, '09:30', { hour12: false })
    await openPanel()
    segments()[0]!.focus()
    await typeInto(segments()[0]!, '2')
    expect(document.activeElement).toBe(segments()[0])
    await typeInto(segments()[0]!, '3')
    expect(document.activeElement).toBe(segments()[1])
  })

  it('an invalid entry (0 in 12-hour) is not applied and reverts on blur; full-width digits work; IME input waits', async () => {
    const { value } = host(WTimePicker, '09:30', { locale: 'en-US' })
    await openPanel()
    const hour = segments()[0]!
    await typeInto(hour, '0')
    expect(hour.value).toBe('0')
    hour.dispatchEvent(new FocusEvent('blur'))
    await nextTick()
    expect(segments()[0]!.value).toBe('09')
    // IME composition: ignored until committed
    segments()[1]!.value = '４'
    segments()[1]!.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true }))
    await nextTick()
    await typeInto(segments()[1]!, '４５') // committed full-width digits
    key(segments()[1]!, 'Enter')
    await flush()
    expect(value.value).toBe('09:45')
  })

  it('minute arrows move along the step grid; a typed off-grid minute snaps on OK', async () => {
    const { value } = host(WTimePicker, '09:07', { hour12: false, step: 15 })
    await openPanel()
    key(segments()[1]!, 'ArrowUp')
    await nextTick()
    expect(segments()[1]!.value).toBe('15')
    key(segments()[1]!, 'ArrowDown')
    await nextTick()
    expect(segments()[1]!.value).toBe('00')
    key(segments()[1]!, 'ArrowDown')
    await nextTick()
    expect(segments().map((s) => s.value)).toEqual(['08', '45'])
    await typeInto(segments()[1]!, '52')
    key(segments()[1]!, 'Enter')
    await flush()
    expect(value.value).toBe('08:45') // 52 → nearest 15-minute step
  })

  it('min / max: ↑/↓ stop at the bounds (on the step grid) instead of wrapping into an unconfirmable time', async () => {
    const { value } = host(WTimePicker, '16:30', { locale: 'en-US', min: '08:10', max: '17:10', step: 15 })
    await openPanel()
    const hm = () => segments().map((s) => s.value)
    key(segments()[0]!, 'ArrowUp')
    await nextTick()
    expect(hm()).toEqual(['05', '00']) // 17:30 would be past max: stops at 17:00 (the last grid time before 17:10)
    key(segments()[0]!, 'ArrowUp')
    await nextTick()
    key(segments()[1]!, 'ArrowUp')
    await nextTick()
    expect(hm()).toEqual(['05', '00']) // no further, and no wrap across midnight
    expect(document.querySelector('.wk-time-panel__period button[aria-pressed="true"]')!.textContent).toBe('PM')
    for (let i = 0; i < 12; i++) key(segments()[0]!, 'ArrowDown')
    await nextTick()
    expect(hm()).toEqual(['08', '15']) // the first step-grid time at or after 08:10
    ;[...document.querySelectorAll<HTMLButtonElement>('.wk-time-panel .wk-date-picker__action')].find((b) => b.textContent === 'OK')!.click()
    await flush()
    expect(value.value).toBe('08:15')
  })

  it('outside the range already (typed), the arrows move freely instead of jumping to a bound', async () => {
    host(WTimePicker, '09:30', { hour12: false, min: '08:00', max: '18:00' })
    await openPanel()
    await typeInto(segments()[0]!, '07')
    key(segments()[1]!, 'ArrowDown')
    await nextTick()
    expect(segments().map((s) => s.value)).toEqual(['07', '29'])
  })

  it('without a bound on that side the arrows still wrap around midnight', async () => {
    host(WTimePicker, '23:30', { hour12: false, min: '06:00' })
    await openPanel()
    key(segments()[0]!, 'ArrowUp')
    await nextTick()
    expect(segments()[0]!.value).toBe('00')
  })

  it('layout: landscape on request; auto switches to landscape only when portrait would scroll and there is room', async () => {
    host(WTimePicker, '09:30', { locale: 'en-US', layout: 'landscape' })
    await openPanel()
    expect(document.querySelector('.wk-time-panel')!.classList).toContain('wk-time-panel--landscape')
    mounted.splice(0).forEach((w) => w.unmount())
    await flush()

    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => window.setTimeout(() => cb(0), 1))
    const sh = vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(442)
    const ch = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(388)
    const style = window.getComputedStyle
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el, p) => {
      const cs = style(el, p)
      return (el as HTMLElement).classList?.contains('wk-popover') ? ({ ...cs, overflowY: 'auto', getPropertyValue: cs.getPropertyValue.bind(cs) } as CSSStyleDeclaration) : cs
    })
    host(WTimePicker, '09:30', { locale: 'en-US' })
    await openPanel()
    await new Promise((r) => setTimeout(r, 20))
    expect(document.querySelector('.wk-time-panel')!.classList).toContain('wk-time-panel--landscape')
    mounted.splice(0).forEach((w) => w.unmount())
    await flush()
    // fits → portrait
    sh.mockReturnValue(300)
    host(WTimePicker, '09:30', { locale: 'en-US' })
    await openPanel()
    await new Promise((r) => setTimeout(r, 20))
    expect(document.querySelector('.wk-time-panel')!.classList).not.toContain('wk-time-panel--landscape')
    raf.mockRestore(); sh.mockRestore(); ch.mockRestore()
  })
})

describe('WClockDial', () => {
  function dial(props: { mode: 'hour' | 'minute'; value: number; hour12?: boolean; step?: number }) {
    const w = mount(WClockDial, { props: { size: 200, ...props }, attachTo: document.body })
    mounted.push(w)
    const face = w.element as HTMLElement
    face.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 200, right: 200, bottom: 200, x: 0, y: 0, toJSON: () => ({}) })
    return { w, face }
  }
  it('maps a drag to hours (12h) and emits commit on release', async () => {
    const { w, face } = dial({ mode: 'hour', value: 12, hour12: true })
    face.dispatchEvent(pointer('pointerdown', { clientX: 190, clientY: 100 })) // 3 o'clock
    face.dispatchEvent(pointer('pointermove', { clientX: 100, clientY: 190 })) // 6
    face.dispatchEvent(pointer('pointerup', { clientX: 100, clientY: 190 }))
    expect(w.emitted('input')!.map((e) => e[0])).toEqual([3, 6])
    expect(w.emitted('commit')![0]).toEqual([6])
    expect(w.findAll('.wk-clock-dial__number')).toHaveLength(12)
  })
  it('24h inner ring and minute steps', () => {
    const h24 = dial({ mode: 'hour', value: 0, hour12: false })
    expect(h24.w.findAll('.wk-clock-dial__number')).toHaveLength(24)
    h24.face.dispatchEvent(pointer('pointerdown', { clientX: 130, clientY: 100 })) // inner ring, 3 o'clock
    h24.face.dispatchEvent(pointer('pointerup', { clientX: 130, clientY: 100 }))
    expect(h24.w.emitted('commit')![0]).toEqual([15])
    const m = dial({ mode: 'minute', value: 0, step: 5 })
    m.face.dispatchEvent(pointer('pointerdown', { clientX: 190, clientY: 100 }))
    m.face.dispatchEvent(pointer('pointerup', { clientX: 190, clientY: 100 }))
    expect(m.w.emitted('commit')![0]).toEqual([15])
  })
})

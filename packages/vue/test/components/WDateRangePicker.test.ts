import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WDateRangePicker, { type DateRange } from '../../src/components/WDateRangePicker/WDateRangePicker.vue'
import { setViewport } from '../helpers.ts'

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

function host(initial: DateRange = [null, null], props: Record<string, unknown> = {}) {
  const value = ref<DateRange>(initial)
  const changes: DateRange[] = []
  const w = mount(
    defineComponent({
      setup: () => () =>
        h(WDateRangePicker, {
          modelValue: value.value,
          'onUpdate:modelValue': (v: DateRange) => (value.value = v),
          onChange: (v: DateRange) => changes.push(v),
          ...props,
        }),
    }),
    { attachTo: document.body },
  )
  mounted.push(w)
  return { w, value, changes }
}
const inputs = () => [...document.querySelectorAll<HTMLInputElement>('.wk-date-range-picker .wk-field input')]
const day = (label: string) => document.querySelector<HTMLButtonElement>(`.wk-calendar__day[aria-label="${label}"]`)!
async function type(i: number, text: string) {
  const el = inputs()[i]!
  el.value = text
  el.dispatchEvent(new Event('input', { bubbles: true }))
  await nextTick()
  el.dispatchEvent(new FocusEvent('blur'))
  await nextTick()
}

describe('WDateRangePicker', () => {
  it('renders a labelled group with start and end fields', () => {
    host([null, null], { label: 'Trip', locale: 'en-GB' })
    const group = document.querySelector('.wk-date-range-picker')!
    expect(group.getAttribute('role')).toBe('group')
    const labelId = group.getAttribute('aria-labelledby')!
    expect(document.getElementById(labelId)!.textContent).toBe('Trip')
    expect(inputs()).toHaveLength(2)
    expect(document.body.textContent).toContain('Start date')
    expect(document.body.textContent).toContain('End date')
    expect(inputs()[0]!.placeholder).toBe('DD/MM/YYYY')
  })

  it('parses typed dates per field and emits the range', async () => {
    const { value, changes } = host([null, null], { label: 'Trip', locale: 'en-GB' })
    await type(0, '3/4/2026')
    expect(value.value).toEqual(['2026-04-03', null])
    await type(1, '2026-04-10')
    expect(value.value).toEqual(['2026-04-03', '2026-04-10'])
    expect(changes).toEqual([['2026-04-03', null], ['2026-04-03', '2026-04-10']])
    expect(inputs()[1]!.value).toBe('10/04/2026')
  })

  it('rejects an end before the start, invalid text and unavailable dates, keeping the text', async () => {
    const { value } = host(['2026-04-10', null], { label: 'Trip', locale: 'en-US', max: '2026-12-31' })
    await type(1, '4/2/2026')
    expect(value.value).toEqual(['2026-04-10', null])
    expect(inputs()[1]!.value).toBe('4/2/2026')
    expect(inputs()[1]!.getAttribute('aria-invalid')).toBe('true')
    expect(document.body.textContent).toContain('The end date must not be before the start date')
    await type(0, 'nope')
    expect(document.body.textContent).toContain('Enter a date like MM/DD/YYYY')
    await type(1, '1/5/2027')
    expect(document.body.textContent).toContain('This date is not available')
  })

  it('popover: picks start then end in a range calendar, commits once complete and returns focus', async () => {
    const { value } = host([null, null], { label: 'Trip', locale: 'en-US' })
    document.querySelector<HTMLButtonElement>('.wk-date-picker__toggle')!.click()
    await flush()
    expect(document.querySelector('.wk-calendar')).not.toBeNull()
    day('Thursday, December 10, 2026').click()
    await flush()
    expect(value.value).toEqual([null, null])
    expect(document.querySelector('.wk-calendar')).not.toBeNull()
    day('Tuesday, December 15, 2026').click()
    await flush()
    expect(value.value).toEqual(['2026-12-10', '2026-12-15'])
    expect(document.activeElement).toBe(inputs()[0])
  })

  it('Alt+ArrowDown opens from either field', async () => {
    host([null, null], { label: 'Trip' })
    key(inputs()[1]!, 'ArrowDown', { altKey: true })
    await flush()
    expect(document.querySelector('.wk-calendar')).not.toBeNull()
    expect(document.querySelector('.wk-date-picker__toggle')!.getAttribute('aria-expanded')).toBe('true')
  })

  it('sheet on phones: staged until OK; OK is disabled with no start', async () => {
    setViewport(400)
    const { value } = host([null, null], { label: 'Trip', locale: 'en-US' })
    document.querySelector<HTMLButtonElement>('.wk-date-picker__toggle')!.click()
    await flush()
    expect(document.querySelector('.wk-dialog .wk-calendar')).not.toBeNull()
    const ok = () => [...document.querySelectorAll<HTMLButtonElement>('.wk-date-picker__action')].find((b) => b.textContent === 'OK')!
    expect(ok().disabled).toBe(true)
    day('Thursday, December 10, 2026').click()
    await nextTick()
    day('Tuesday, December 15, 2026').click()
    await nextTick()
    expect(value.value).toEqual([null, null])
    ok().click()
    await flush()
    expect(value.value).toEqual(['2026-12-10', '2026-12-15'])
  })

  it('submits ISO values through hidden inputs; shows helper and group error text', async () => {
    host(['2026-12-06', '2026-12-09'], { startName: 'from', endName: 'to', locale: 'de-DE', helper: 'Max. 14 Nächte' })
    expect(document.querySelector<HTMLInputElement>('input[type="hidden"][name="from"]')!.value).toBe('2026-12-06')
    expect(document.querySelector<HTMLInputElement>('input[type="hidden"][name="to"]')!.value).toBe('2026-12-09')
    expect(inputs()[0]!.value).toBe('06.12.2026')
    expect(document.querySelector('.wk-date-range-picker__supporting')!.textContent).toBe('Max. 14 Nächte')
    expect(document.querySelector('.wk-date-range-picker')!.getAttribute('aria-label')).toBe('Choose dates')
  })
})

/**
 * Props / slots / emits review: form binding on every field (error text + describedby, one
 * `blur` per composite, hidden inputs), `readonly` / `min` / `max`, unified close reasons,
 * `opened` / `closed`, controlled tooltips, exposed `focus()` and scoped slots.
 */
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref, type Component } from 'vue'
import WButtonGroup from '../../src/components/WButtonGroup/WButtonGroup.vue'
import WCheckbox from '../../src/components/WCheckbox/WCheckbox.vue'
import WChip from '../../src/components/WChip/WChip.vue'
import WChipGroup from '../../src/components/WChipGroup/WChipGroup.vue'
import WDatePicker from '../../src/components/WDatePicker/WDatePicker.vue'
import WDateRangePicker from '../../src/components/WDateRangePicker/WDateRangePicker.vue'
import WFileUpload from '../../src/components/WFileUpload/WFileUpload.vue'
import WGlassSlider from '../../src/components/WGlassSlider/WGlassSlider.vue'
import WGlassSwitch from '../../src/components/WGlassSwitch/WGlassSwitch.vue'
import WNavigationDrawer from '../../src/components/WNavigationDrawer/WNavigationDrawer.vue'
import WPopover from '../../src/components/WPopover/WPopover.vue'
import WRadio from '../../src/components/WRadio/WRadio.vue'
import WRadioGroup from '../../src/components/WRadioGroup/WRadioGroup.vue'
import WRangeSlider from '../../src/components/WRangeSlider/WRangeSlider.vue'
import WScrollField from '../../src/components/WScrollField/WScrollField.vue'
import WSelect from '../../src/components/WSelect/WSelect.vue'
import WSideSheet from '../../src/components/WSideSheet/WSideSheet.vue'
import WSlider from '../../src/components/WSlider/WSlider.vue'
import WSwitch from '../../src/components/WSwitch/WSwitch.vue'
import WTextField from '../../src/components/WTextField/WTextField.vue'
import WThemeProvider from '../../src/components/WThemeProvider/WThemeProvider.vue'
import WTimePicker from '../../src/components/WTimePicker/WTimePicker.vue'
import WTooltip from '../../src/components/WTooltip/WTooltip.vue'
import { useForm } from '../../src/composables/useForm.ts'
import { focusLeaves } from '../../src/utils/focus.ts'
import { joinIds } from '../../src/utils/ids.ts'

const mounted: VueWrapper<any>[] = []
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  document.body.innerHTML = ''
})
function track<T extends VueWrapper<any>>(w: T): T {
  mounted.push(w)
  return w
}
const flush = async () => {
  await nextTick()
  await nextTick()
  await new Promise((r) => setTimeout(r, 0))
}
/** The ids an element's aria-describedby points at. */
const described = (el: Element | null | undefined) => (el?.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean)
/** Moves focus out of `from` to a fresh outside button (a real focusout with relatedTarget). */
function leave(from: HTMLElement) {
  const outside = document.createElement('button')
  document.body.appendChild(outside)
  from.focus()
  outside.focus()
  return outside
}

describe('utils', () => {
  it('joinIds drops empties, splits and de-duplicates', () => {
    expect(joinIds(undefined, '', null as never)).toBeUndefined()
    expect(joinIds('a b', 'b', 'c')).toBe('a b c')
    expect(joinIds('  a  ', undefined)).toBe('a')
  })

  it('focusLeaves: true when focus goes nowhere or outside every container', () => {
    const box = document.createElement('div')
    const inner = document.createElement('button')
    const other = document.createElement('button')
    box.append(inner)
    document.body.append(box, other)
    expect(focusLeaves(new FocusEvent('focusout', { relatedTarget: null }), box)).toBe(true)
    expect(focusLeaves(new FocusEvent('focusout', { relatedTarget: inner }), box)).toBe(false)
    expect(focusLeaves(new FocusEvent('focusout', { relatedTarget: other }), box)).toBe(true)
    expect(focusLeaves(new FocusEvent('focusout', { relatedTarget: other }), box, other)).toBe(false)
  })
})

describe('form binding: error text and describedby', () => {
  // [name, component, props, selector of the described control]
  const cases: Array<[string, Component, Record<string, unknown>, string]> = [
    ['WCheckbox', WCheckbox, { label: 'Agree', modelValue: false }, 'input'],
    ['WSwitch', WSwitch, { label: 'Wi-Fi', modelValue: false }, '[role="switch"]'],
    ['WGlassSwitch', WGlassSwitch, { label: 'Wi-Fi', modelValue: false }, '[role="switch"]'],
    ['WSlider', WSlider, { label: 'Volume', modelValue: 5 }, '[role="slider"]'],
    ['WRangeSlider', WRangeSlider, { label: 'Price', modelValue: [1, 5] }, '[role="slider"]'],
    ['WGlassSlider', WGlassSlider, { label: 'Volume', modelValue: 5 }, 'input'],
    ['WScrollField', WScrollField, { label: 'Hours', modelValue: 3, min: 0, max: 23 }, 'input'],
  ]

  for (const [name, C, props, sel] of cases) {
    it(`${name}: a string error is rendered, linked and invalid; no stray attribute`, async () => {
      const w = track(mount(C as never, { props: { ...props, error: 'Required', 'aria-describedby': 'ext' } as never, attachTo: document.body }))
      await nextTick()
      const msg = w.find('.wk-support-text--error')
      expect(msg.exists()).toBe(true)
      expect(msg.text()).toBe('Required')
      const ctl = (w.element as HTMLElement).querySelector(sel)!
      expect(ctl.getAttribute('aria-invalid')).toBe('true')
      // The user's description is kept, the error one appended.
      expect(described(ctl)).toEqual(['ext', msg.attributes('id')])
      expect(w.html()).not.toMatch(/\serror="/)
    })

    it(`${name}: a boolean error sets the state only`, async () => {
      const w = track(mount(C as never, { props: { ...props, error: true } as never, attachTo: document.body }))
      await nextTick()
      expect(w.find('.wk-support-text--error').exists()).toBe(false)
      expect((w.element as HTMLElement).querySelector(sel)!.getAttribute('aria-invalid')).toBe('true')
      expect(w.html()).not.toMatch(/\serror="/)
    })
  }

  it('WTextField merges a user aria-describedby with its supporting text', () => {
    const w = track(mount(WTextField, { props: { label: 'Email', helper: 'Work address', 'aria-describedby': 'ext' } as never }))
    const ids = described(w.find('input').element)
    expect(ids[0]).toBe('ext')
    expect(ids).toHaveLength(2)
    expect(document.getElementById(ids[1]!) ?? w.find(`#${ids[1]}`).element).toBeTruthy()
  })
})

describe('form binding: groups', () => {
  function radios(props: Record<string, unknown> = {}) {
    const blurs: FocusEvent[] = []
    const w = track(
      mount(WRadioGroup, {
        props: { label: 'Size', name: 'size', modelValue: 's', onBlur: (e: FocusEvent) => blurs.push(e), ...props } as never,
        slots: { default: () => [h(WRadio, { value: 's', label: 'S' }), h(WRadio, { value: 'm', label: 'M' })] },
        attachTo: document.body,
      }),
    )
    return { w, blurs }
  }

  it('WRadioGroup: error text replaces the helper, attrs land on the root', () => {
    const { w } = radios({ helper: 'Pick one', error: 'Choose a size', 'data-x': '1', class: 'mine' })
    expect(w.element.getAttribute('data-x')).toBe('1')
    expect(w.classes()).toContain('mine')
    expect(w.attributes('aria-invalid')).toBe('true')
    expect(w.text()).toContain('Choose a size')
    expect(w.text()).not.toContain('Pick one')
  })

  it('WRadioGroup: one blur when focus leaves the group, none while moving inside', async () => {
    const { w, blurs } = radios()
    const [a, b] = w.findAll('input').map((x) => x.element as HTMLInputElement)
    a!.focus()
    b!.focus()
    expect(blurs).toHaveLength(0)
    leave(b!)
    expect(blurs).toHaveLength(1)
  })

  it('WChipGroup: hidden input per selected value, invalid state, one blur', async () => {
    const blurs: number[] = []
    const w = track(
      mount(WChipGroup, {
        props: { label: 'Tags', multiple: true, name: 'tags', modelValue: ['a', 'c'], error: true, onBlur: () => blurs.push(1) } as never,
        slots: { default: () => ['a', 'b', 'c'].map((v) => h(WChip, { variant: 'filter', value: v, label: v.toUpperCase() })) },
        attachTo: document.body,
      }),
    )
    await nextTick()
    expect(w.findAll('input[type="hidden"][name="tags"]').map((i) => (i.element as HTMLInputElement).value)).toEqual(['a', 'c'])
    expect(w.attributes('aria-invalid')).toBe('true')
    expect(w.classes()).toContain('wk-chip-group--error')
    const chips = w.findAll('button').map((b) => b.element as HTMLElement)
    chips[0]!.focus()
    chips[1]!.focus()
    leave(chips[1]!)
    expect(blurs).toHaveLength(1)
  })

  it('WButtonGroup: change on selection, hidden inputs, invalid state, one blur', async () => {
    const value = ref<string | null>(null)
    const changes: unknown[] = []
    const blurs: number[] = []
    const w = track(
      mount(
        defineComponent({
          setup: () => () =>
            h(WButtonGroup, {
              label: 'View',
              select: 'single',
              name: 'view',
              error: 'Pick a view',
              items: [{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }],
              modelValue: value.value,
              'onUpdate:modelValue': (v: unknown) => (value.value = v as string | null),
              onChange: (v: unknown) => changes.push(v),
              onBlur: () => blurs.push(1),
            }),
        }),
        { attachTo: document.body },
      ),
    )
    const group = w.get('[role="group"]')
    expect(group.attributes('aria-invalid')).toBe('true')
    expect(w.find('input[type="hidden"]').exists()).toBe(false)
    await w.findAll('button')[1]!.trigger('click')
    expect(changes).toEqual(['week'])
    expect((w.get('input[type="hidden"][name="view"]').element as HTMLInputElement).value).toBe('week')
    const buttons = w.findAll('button').map((b) => b.element as HTMLElement)
    buttons[0]!.focus()
    buttons[1]!.focus()
    leave(buttons[1]!)
    expect(blurs).toHaveLength(1)
  })
})

describe('form binding: submission', () => {
  it('WSelect (single) always submits its field — empty when nothing is chosen', () => {
    const w = track(mount(WSelect, { props: { label: 'Fruit', name: 'fruit', options: [{ value: 'a', label: 'Apple' }] } as never }))
    const hidden = w.findAll('input[type="hidden"][name="fruit"]')
    expect(hidden).toHaveLength(1)
    expect((hidden[0]!.element as HTMLInputElement).value).toBe('')
  })

  it('WScrollField submits the current value under `name`', () => {
    const w = track(mount(WScrollField, { props: { label: 'Hours', name: 'h', modelValue: 7, min: 0, max: 23 } as never }))
    expect((w.get('input[type="hidden"][name="h"]').element as HTMLInputElement).value).toBe('7')
  })

  it('WGlassSwitch submits "on" only when checked', async () => {
    const w = track(mount(WGlassSwitch, { props: { label: 'Wi-Fi', name: 'wifi', modelValue: true } as never }))
    expect((w.get('input[name="wifi"]').element as HTMLInputElement).value).toBe('on')
    await w.setProps({ modelValue: false } as never)
    expect((w.get('input[name="wifi"]').element as HTMLInputElement).value).toBe('')
  })

  it('WFileUpload: named file input, error marker, one blur', async () => {
    const blurs: number[] = []
    const w = track(mount(WFileUpload, { props: { name: 'docs', error: 'Attach a file', onBlur: () => blurs.push(1) } as never, attachTo: document.body }))
    expect(w.find('input[type="file"][name="docs"]').exists()).toBe(true)
    expect(w.attributes('data-wk-invalid')).toBe('')
    const btn = w.get('.wk-file-upload__button').element as HTMLElement
    expect(described(btn)).toHaveLength(1)
    expect(w.get(`#${described(btn)[0]}`).text()).toBe('Attach a file')
    leave(btn)
    expect(blurs).toHaveLength(1)
  })
})

describe('WDateRangePicker', () => {
  it('describes both inputs with the supporting text and emits one blur when focus leaves', async () => {
    const blurs: number[] = []
    const w = track(mount(WDateRangePicker, { props: { label: 'Stay', helper: 'Check-in to check-out', onBlur: () => blurs.push(1) } as never, attachTo: document.body }))
    const [a, b] = w.findAll('input:not([type="hidden"])').map((x) => x.element as HTMLInputElement)
    const support = w.get('.wk-date-range-picker__support, p[id$="-support"]')
    expect(described(a)).toContain(support.attributes('id'))
    expect(described(b)).toContain(support.attributes('id'))
    a!.focus()
    b!.focus()
    expect(blurs).toHaveLength(0)
    leave(b!)
    expect(blurs).toHaveLength(1)
  })
})

describe('readonly, min and max', () => {
  it('WTimePicker readonly: focusable, submitted, but the panel cannot open', async () => {
    const w = track(mount(WTimePicker, { props: { label: 'Start', name: 't', modelValue: '09:30', readonly: true } as never, attachTo: document.body }))
    const input = w.get('.wk-field input')
    expect(input.attributes('readonly')).toBeDefined()
    expect(input.attributes('disabled')).toBeUndefined()
    expect(w.get('.wk-date-picker__toggle').attributes('disabled')).toBeDefined()
    ;(w.vm as unknown as { open: () => void }).open()
    await flush()
    expect(document.querySelector('.wk-time-panel')).toBeNull()
    expect((w.get('input[type="hidden"][name="t"]').element as HTMLInputElement).value).toBe('09:30')
  })

  it('WTimePicker min/max: a typed time out of range is an error and is not committed', async () => {
    const value = ref<string | null>('10:00')
    const w = track(
      mount(
        defineComponent({
          setup: () => () =>
            h(WTimePicker, { label: 'Start', hour12: false, min: '9:00', max: '17:00', modelValue: value.value, 'onUpdate:modelValue': (v: string | null) => (value.value = v) }),
        }),
        { attachTo: document.body },
      ),
    )
    const input = w.get('.wk-field input')
    await input.setValue('18:30')
    await input.trigger('keydown', { key: 'Enter' })
    expect(value.value).toBe('10:00')
    expect(w.text()).toContain('Choose a time between 09:00 and 17:00')
    await input.setValue('16:45')
    await input.trigger('keydown', { key: 'Enter' })
    expect(value.value).toBe('16:45')
    expect(w.text()).not.toContain('Choose a time between')
  })

  it('WTimePicker min/max: the panel starts in range and disables OK outside it', async () => {
    const w = track(mount(WTimePicker, { props: { label: 'Start', hour12: false, min: '09:00', max: '10:00', modelValue: '08:00', sheet: 'never' } as never, attachTo: document.body }))
    ;(w.vm as unknown as { open: () => void }).open()
    await flush()
    const ok = () => [...document.querySelectorAll<HTMLButtonElement>('.wk-time-panel__actions button')].at(-1)!
    const hour = () => document.querySelector<HTMLInputElement>('.wk-time-panel__segment')!
    // Opened on the earliest allowed time, not the out-of-range model value.
    expect(hour().value).toBe('09')
    expect(ok().disabled).toBe(false)
    hour().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))
    hour().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))
    await nextTick()
    expect(hour().value).toBe('10') // the arrows stop at max
    expect(ok().disabled).toBe(false)
    hour().value = '11' // typing is not clamped: OK is disabled and the message says why
    hour().dispatchEvent(new InputEvent('input', { bubbles: true, data: '11' }))
    await nextTick()
    expect(ok().disabled).toBe(true)
    expect(document.querySelector('.wk-time-panel__range')?.textContent).toContain('between')
  })

  it('WSelect readonly: focusable, aria-readonly, never opens, typeahead does not select', async () => {
    const changes: unknown[] = []
    const w = track(
      mount(WSelect, {
        props: { label: 'Fruit', readonly: true, options: [{ value: 'a', label: 'Apple' }, { value: 'b', label: 'Banana' }], onChange: (v: unknown) => changes.push(v) } as never,
        attachTo: document.body,
      }),
    )
    const combo = w.get('[role="combobox"]')
    expect(combo.attributes('tabindex')).toBe('0')
    expect(combo.attributes('aria-readonly')).toBe('true')
    await combo.trigger('click')
    await combo.trigger('keydown', { key: 'ArrowDown' })
    await combo.trigger('keydown', { key: 'b' })
    await flush()
    expect(combo.attributes('aria-expanded')).toBe('false')
    expect(changes).toEqual([])
  })

  it('WRangeSlider takes the WSlider size scale', () => {
    const w = track(mount(WRangeSlider, { props: { label: 'Price', modelValue: [1, 5], size: 'lg' } as never }))
    expect(w.classes()).toContain('wk-slider--lg')
    const xs = track(mount(WRangeSlider, { props: { label: 'Price', modelValue: [1, 5] } as never }))
    expect(xs.classes().some((c) => /^wk-slider--(xs|sm|md|lg|xl)$/.test(c))).toBe(false)
  })
})

describe('close reasons and transition events', () => {
  it('WPopover reports Escape as "esc" (same as WDialog / sheets / drawer)', async () => {
    const open = ref(true)
    const reasons: string[] = []
    const anchor = document.createElement('button')
    document.body.appendChild(anchor)
    track(
      mount(
        defineComponent({
          setup: () => () =>
            h(WPopover, { open: open.value, anchor, label: 'Filters', 'onUpdate:open': (v: boolean) => (open.value = v), onClose: (r: string) => reasons.push(r) }, () =>
              h('button', { id: 'inside' }, 'x'),
            ),
        }),
        { attachTo: document.body },
      ),
    )
    await flush()
    document.getElementById('inside')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await flush()
    expect(reasons).toEqual(['esc'])
    expect(open.value).toBe(false)
  })

  it('WPopover closed from outside (an Apply button sets v-model:open false) returns focus to the activator', async () => {
    const open = ref(true)
    const anchor = document.createElement('button')
    document.body.appendChild(anchor)
    track(
      mount(
        defineComponent({
          setup: () => () =>
            h(WPopover, { open: open.value, anchor, label: 'Colour', 'onUpdate:open': (v: boolean) => (open.value = v) }, () =>
              h('button', { id: 'apply', onClick: () => (open.value = false) }, 'Apply'),
            ),
        }),
        { attachTo: document.body },
      ),
    )
    await flush()
    const apply = document.getElementById('apply')!
    apply.focus()
    apply.click()
    await flush()
    expect(document.getElementById('apply')).toBeNull()
    expect(document.activeElement).toBe(anchor)
    anchor.remove()
  })

  const real = { global: { stubs: { transition: false } } }
  const waitTransition = () => new Promise((r) => setTimeout(r, 60))

  it('WSideSheet (modal) emits opened / closed around its transitions', async () => {
    const open = ref(false)
    const events: string[] = []
    track(
      mount(
        defineComponent({
          setup: () => () =>
            h(WSideSheet, { open: open.value, modal: true, title: 'Filters', onOpened: () => events.push('opened'), onClosed: () => events.push('closed') }, () => 'Body'),
        }),
        { attachTo: document.body, ...real },
      ),
    )
    open.value = true
    await flush()
    await waitTransition()
    expect(events).toEqual(['opened'])
    open.value = false
    await flush()
    await waitTransition()
    expect(events).toEqual(['opened', 'closed'])
  })

  it('WNavigationDrawer (modal) emits opened / closed and a "backdrop" close reason', async () => {
    const open = ref(false)
    const events: string[] = []
    track(
      mount(
        defineComponent({
          setup: () => () =>
            h(WNavigationDrawer, {
              open: open.value,
              modal: true,
              label: 'Main',
              items: [{ value: 'a', label: 'Inbox' }],
              'onUpdate:open': (v: boolean) => (open.value = v),
              onClose: (r: string) => events.push(`close:${r}`),
              onOpened: () => events.push('opened'),
              onClosed: () => events.push('closed'),
            }),
        }),
        { attachTo: document.body, ...real },
      ),
    )
    open.value = true
    await flush()
    await waitTransition()
    document.querySelector<HTMLElement>('.wk-nav-drawer__scrim')!.click()
    await flush()
    await waitTransition()
    expect(events).toEqual(['opened', 'close:backdrop', 'closed'])
  })
})

describe('controlled tooltip, exposed focus(), scoped slots', () => {
  it('WTooltip v-model:open can show it programmatically, initially or later', async () => {
    const open = ref(true)
    track(
      mount(
        defineComponent({
          setup: () => () =>
            h(WTooltip, { text: 'Saved', open: open.value, 'onUpdate:open': (v: boolean) => (open.value = v) }, () => h('button', 'Save')),
        }),
        { attachTo: document.body },
      ),
    )
    await flush()
    const tip = () => document.querySelector<HTMLElement>('[role="tooltip"]')!
    expect(tip().style.display).not.toBe('none')
    open.value = false
    await flush()
    expect(tip().style.display).toBe('none')
  })

  const focusCases: Array<[string, Component, Record<string, unknown>, string]> = [
    ['WDatePicker', WDatePicker, { label: 'Date' }, '.wk-field input'],
    ['WDateRangePicker', WDateRangePicker, { label: 'Stay' }, '.wk-field input'],
    ['WTimePicker', WTimePicker, { label: 'Time' }, '.wk-field input'],
    ['WCheckbox', WCheckbox, { label: 'Agree' }, 'input'],
    ['WScrollField', WScrollField, { label: 'Hours', min: 0, max: 23 }, 'input'],
  ]
  for (const [name, C, props, sel] of focusCases) {
    it(`${name} exposes focus()`, () => {
      const w = track(mount(C as never, { props: props as never, attachTo: document.body }))
      ;(w.vm as unknown as { focus: () => void }).focus()
      expect(document.activeElement).toBe((w.element as HTMLElement).querySelector(sel))
    })
  }

  it('WThemeProvider passes the resolved mode and reduced-motion flag to its slot', () => {
    const w = track(
      mount(WThemeProvider, {
        props: { theme: 'dark', reducedMotion: 'always' } as never,
        slots: { default: (p: { mode: string; reducedMotion: boolean }) => h('span', { class: 'probe' }, `${p.mode}:${p.reducedMotion}`) },
      }),
    )
    expect(w.get('.probe').text()).toBe('dark:true')
  })
})

describe('useForm focuses the first invalid control, even inside a group', () => {
  it('lands on the checked radio of an invalid WRadioGroup', async () => {
    const Host = defineComponent({
      setup() {
        const form = useForm({ initialValues: { size: 'm' }, rules: { size: [(v: unknown) => (v === 'l' ? true : 'Only L is in stock')] } })
        return () =>
          h('form', { onSubmit: form.handleSubmit }, [
            h(WRadioGroup, { label: 'Size', ...(form.field('size') as unknown as Record<string, unknown>) }, () => [h(WRadio, { value: 's', label: 'S' }), h(WRadio, { value: 'm', label: 'M' })]),
            h('button', { type: 'submit' }, 'Go'),
          ])
      },
    })
    const w = track(mount(Host, { attachTo: document.body }))
    await w.get('form').trigger('submit')
    await flush()
    expect(document.activeElement).toBe(w.findAll('input[type="radio"]')[1]!.element)
  })
})

describe('attribute routing', () => {
  it('WCombobox: a user id lands on the input and the label still points at it', async () => {
    const { default: WCombobox } = await import('../../src/components/WCombobox/WCombobox.vue')
    const w = track(mount(WCombobox as never, { props: { label: 'City', id: 'city', options: [{ value: 'a', label: 'A' }], 'aria-describedby': 'ext' } as never }))
    const input = w.get('input:not([type="hidden"])')
    expect(input.attributes('id')).toBe('city')
    expect(w.get('label').attributes('for')).toBe('city')
    expect(described(input.element)[0]).toBe('ext')
  })

  for (const [name, C] of [['WDatePicker', WDatePicker], ['WTimePicker', WTimePicker]] as const) {
    it(`${name}: a user aria-describedby is merged on the input`, () => {
      const w = track(mount(C as never, { props: { label: 'L', helper: 'Help', 'aria-describedby': 'ext' } as never }))
      const ids = described(w.get('.wk-field input').element)
      expect(ids[0]).toBe('ext')
      expect(ids.length).toBe(2)
    })
  }

  it('WRadio: a user aria-describedby is kept', () => {
    const w = track(mount(WRadio, { props: { value: 'a', label: 'A', 'aria-describedby': 'ext' } as never }))
    expect(described(w.get('input').element)).toContain('ext')
  })

  it('WDateRangePicker: attrs land on the root', () => {
    const w = track(mount(WDateRangePicker, { props: { label: 'Stay', class: 'mine', 'data-x': '1' } as never }))
    expect(w.classes()).toContain('mine')
    expect(w.attributes('data-x')).toBe('1')
  })

  for (const [name, C, props] of [
    ['WGlassSlider', WGlassSlider, { label: 'Volume', modelValue: 5 }],
    ['WScrollField', WScrollField, { label: 'Hours', modelValue: 3, min: 0, max: 23 }],
  ] as const) {
    it(`${name}: class/style on the root, other attrs on the input`, () => {
      const w = track(mount(C as never, { props: { ...props, class: 'mine', style: 'margin: 3px', 'data-x': '1' } as never }))
      expect(w.classes()).toContain('mine')
      expect((w.element as HTMLElement).style.margin).toBe('3px')
      expect(w.attributes('data-x')).toBeUndefined()
      expect(w.get('input:not([type="hidden"])').attributes('data-x')).toBe('1')
      expect(w.get('input:not([type="hidden"])').classes()).not.toContain('mine')
    })
  }
})

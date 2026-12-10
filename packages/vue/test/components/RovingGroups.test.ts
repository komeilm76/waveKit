import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WButton from '../../src/components/WButton/WButton.vue'
import WButtonGroup from '../../src/components/WButtonGroup/WButtonGroup.vue'
import WChip from '../../src/components/WChip/WChip.vue'
import WChipGroup from '../../src/components/WChipGroup/WChipGroup.vue'
import WSplitButton from '../../src/components/WSplitButton/WSplitButton.vue'
import WStepper from '../../src/components/WStepper/WStepper.vue'
import { useRovingFocus } from '../../src/composables/useRovingFocus.ts'

const mounted: VueWrapper[] = []
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  document.body.innerHTML = ''
})
function attach<T extends VueWrapper>(w: T): T {
  mounted.push(w)
  return w
}
const key = (el: Element, k: string, init: KeyboardEventInit = {}) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }))
const active = () => document.activeElement as HTMLElement
/** MutationObserver callbacks are microtasks. */
const settle = async () => {
  await nextTick()
  await new Promise((r) => setTimeout(r, 0))
}
const stops = (els: Element[]) => els.map((el) => (el as HTMLElement).tabIndex)
/** Focus moving out of the group to an outside button (jsdom fires focusout with relatedTarget). */
function focusOutside() {
  let out = document.getElementById('outside') as HTMLButtonElement | null
  if (!out) {
    out = document.createElement('button')
    out.id = 'outside'
    document.body.appendChild(out)
  }
  out.focus()
}

describe('useRovingFocus (composable)', () => {
  function harness(opts: { preferred?: () => Element | null; enabled?: () => boolean } = {}) {
    const on = ref(true)
    const w = attach(
      mount(
        defineComponent({
          setup() {
            const root = ref<HTMLElement | null>(null)
            const r = useRovingFocus(root, { orientation: 'horizontal', enabled: opts.enabled ?? (() => on.value), preferred: opts.preferred })
            return () =>
              h('div', { ref: root, onKeydown: r.onKeydown, onFocusin: r.onFocusIn }, [
                h('button', { class: 'a' }, 'A'),
                h('input', { type: 'hidden', name: 'x' }),
                h('input', { class: 'text', value: 'hello' }),
                h('button', { class: 'b' }, 'B'),
                h('p', { class: 'content', tabindex: 0 }, 'not an item'),
              ])
          },
        }),
        { attachTo: document.body },
      ),
    )
    return { w, on }
  }

  it('a text field keeps Home / End and arrows; hidden inputs are never stops; non-item keys are ignored', async () => {
    const { w } = harness()
    await settle()
    const [a, text, b] = [w.get('.a').element, w.get('.text').element, w.get('.b').element] as HTMLElement[]
    expect((w.get('input[type="hidden"]').element as HTMLElement).hasAttribute('tabindex')).toBe(false)
    expect(stops([a!, text!, b!])).toEqual([0, -1, -1])
    text!.focus()
    for (const k of ['Home', 'End', 'ArrowRight']) expect(key(text!, k)).toBe(true) // not prevented: the caret moves
    expect(active()).toBe(text)
    const p = w.get('.content').element as HTMLElement
    p.focus()
    expect(key(p, 'ArrowRight')).toBe(true)
    expect(active()).toBe(p)
    a!.focus()
    key(a!, 'End')
    expect(active()).toBe(b)
  })

  it('enabled=false removes the tabindex it set (every item is a tab stop again); true restores the pattern', async () => {
    const { w, on } = harness()
    await settle()
    const btns = w.findAll('button').map((b) => b.element)
    expect(stops(btns)).toEqual([0, -1])
    on.value = false
    await settle()
    expect(btns.map((b) => b.hasAttribute('tabindex'))).toEqual([false, false])
    key(btns[0]!, 'ArrowRight')
    expect(active()).not.toBe(btns[1])
    on.value = true
    await settle()
    expect(stops(btns)).toEqual([0, -1])
  })

  it('preferred: the tab stop returns to it when focus leaves the items', async () => {
    let want: string = '.b'
    const { w } = harness({ preferred: () => document.querySelector(want) })
    await settle()
    const [a, b] = [w.get('.a').element, w.get('.b').element] as HTMLElement[]
    expect(stops([a!, b!])).toEqual([-1, 0])
    a!.focus()
    expect(stops([a!, b!])).toEqual([0, -1]) // follows focus while inside
    focusOutside()
    expect(stops([a!, b!])).toEqual([-1, 0])
    want = '.a'
    w.get('.b').element.setAttribute('aria-pressed', 'false') // any watched attribute change re-syncs
    await settle()
    expect(stops([a!, b!])).toEqual([0, -1])
  })
})

describe('WButtonGroup roving focus', () => {
  const items = [
    { value: 'l', label: 'Left' },
    { value: 'c', label: 'Center' },
    { value: 'x', label: 'Off', disabled: true },
    { value: 'r', label: 'Right' },
  ]
  function group(props: Record<string, unknown>, initial: unknown = null) {
    const v = ref(initial)
    const w = attach(
      mount(
        defineComponent({
          setup: () => () => h(WButtonGroup as never, { items, label: 'Align', modelValue: v.value, 'onUpdate:modelValue': (x: unknown) => (v.value = x), ...props }),
        }),
        { attachTo: document.body },
      ),
    )
    return { w, v, buttons: () => w.findAll('button').map((b) => b.element as HTMLElement) }
  }

  it('single: one tab stop on the selected button; arrows move focus only (skipping disabled), Space/Enter toggles', async () => {
    const { buttons, v } = group({ select: 'single' }, 'c')
    await settle()
    expect(stops(buttons())).toEqual([-1, 0, -1, -1])
    buttons()[1]!.focus()
    key(buttons()[1]!, 'ArrowRight')
    expect(active()).toBe(buttons()[3]) // the disabled one is skipped
    expect(v.value).toBe('c') // focus moves, the selection does not
    key(active(), 'ArrowRight')
    expect(active()).toBe(buttons()[0]) // wraps
    key(active(), 'End')
    expect(active()).toBe(buttons()[3])
    buttons()[3]!.click()
    await settle()
    expect(v.value).toBe('r')
    buttons()[0]!.focus()
    focusOutside()
    expect(stops(buttons())).toEqual([-1, -1, -1, 0]) // back on the selection when leaving
  })

  it('single with nothing selected: the first enabled button is the stop; RTL mirrors the arrows', async () => {
    const { w, buttons } = group({ select: 'single' })
    await settle()
    expect(stops(buttons())).toEqual([0, -1, -1, -1])
    ;(w.element as HTMLElement).style.direction = 'rtl'
    buttons()[0]!.focus()
    key(buttons()[0]!, 'ArrowLeft')
    expect(active()).toBe(buttons()[1])
  })

  it('multiple: enters on the first selected; once inside, the last focused button keeps the stop', async () => {
    const { buttons } = group({ select: 'multiple' }, ['r', 'c'])
    await settle()
    expect(stops(buttons())).toEqual([-1, 0, -1, -1])
    buttons()[1]!.focus()
    key(buttons()[1]!, 'ArrowRight')
    expect(active()).toBe(buttons()[3])
    focusOutside()
    expect(stops(buttons())).toEqual([-1, -1, -1, 0])
  })

  it('actions (select none) keep every button in the Tab order unless `roving` opts in; `roving=false` opts a toggle group out', async () => {
    const actions = group({})
    await settle()
    expect(actions.buttons().map((b) => b.hasAttribute('tabindex'))).toEqual([false, false, false, false])
    mounted.splice(0).forEach((w) => w.unmount())
    const opted = group({ roving: true })
    await settle()
    expect(stops(opted.buttons())).toEqual([0, -1, -1, -1])
    mounted.splice(0).forEach((w) => w.unmount())
    const out = group({ select: 'single', roving: false }, 'c')
    await settle()
    expect(out.buttons().map((b) => b.hasAttribute('tabindex'))).toEqual([false, false, false, false])
  })

  it('slotted WButtons with values rove too (hidden form inputs are skipped)', async () => {
    const v = ref('b')
    const w = attach(
      mount(
        defineComponent({
          setup: () => () =>
            h(WButtonGroup as never, { select: 'single', name: 'pick', modelValue: v.value, 'onUpdate:modelValue': (x: string) => (v.value = x) }, () => [
              h(WButton, { value: 'a' }, () => 'A'),
              h(WButton, { value: 'b' }, () => 'B'),
            ]),
        }),
        { attachTo: document.body },
      ),
    )
    await settle()
    const btns = w.findAll('button').map((b) => b.element as HTMLElement)
    expect(stops(btns)).toEqual([-1, 0])
    btns[1]!.focus()
    key(btns[1]!, 'ArrowRight')
    expect(active()).toBe(btns[0])
  })
})

describe('WChipGroup roving focus', () => {
  function chips(props: Record<string, unknown>, initial: unknown, variant = 'filter') {
    const v = ref(initial)
    const w = attach(
      mount(
        defineComponent({
          setup: () => () =>
            h(WChipGroup as never, { label: 'Filters', modelValue: v.value, 'onUpdate:modelValue': (x: unknown) => (v.value = x), ...props }, () =>
              ['Red', 'Green', 'Blue'].map((c) => h(WChip as never, { variant, value: c, label: c })),
            ),
        }),
        { attachTo: document.body },
      ),
    )
    return { w, v, actions: () => w.findAll('.wk-chip__action').map((b) => b.element as HTMLElement) }
  }

  it('one tab stop on the selected chip; arrows / Home / End move; Space toggles; leaving returns to the selection', async () => {
    const { actions, v } = chips({}, 'Green')
    await settle()
    expect(stops(actions())).toEqual([-1, 0, -1])
    actions()[1]!.focus()
    key(actions()[1]!, 'Home')
    expect(active()).toBe(actions()[0])
    key(active(), 'ArrowLeft')
    expect(active()).toBe(actions()[2])
    actions()[2]!.click()
    await settle()
    expect(v.value).toBe('Blue')
    actions()[0]!.focus()
    focusOutside()
    expect(stops(actions())).toEqual([-1, -1, 0])
  })

  it('input chips: only the chip itself roves — its remove button stays out of the Tab order', async () => {
    const { w, actions } = chips({}, null, 'input')
    await settle()
    expect(stops(actions())).toEqual([0, -1, -1])
    expect(w.findAll('.wk-chip__remove').map((b) => b.attributes('tabindex'))).toEqual(['-1', '-1', '-1'])
    actions()[0]!.focus()
    key(actions()[0]!, 'ArrowRight')
    expect(active()).toBe(actions()[1])
  })

    it('multiple: first selected until entered; `:roving="false"` restores one stop per chip', async () => {
    const { actions } = chips({ multiple: true }, ['Blue'])
    await settle()
    expect(stops(actions())).toEqual([-1, -1, 0])
    mounted.splice(0).forEach((w) => w.unmount())
    const off = chips({ multiple: true, roving: false }, ['Blue'])
    await settle()
    expect(off.actions().map((b) => b.hasAttribute('tabindex'))).toEqual([false, false, false])
  })
})

describe('WStepper roving header focus', () => {
  const steps = [{ title: 'Account' }, { title: 'Profile' }, { title: 'Plan' }, { title: 'Review' }]
  function stepper(props: Record<string, unknown> = {}, start = 2) {
    const step = ref(start)
    const w = attach(
      mount(
        defineComponent({
          setup: () => () =>
            h(WStepper, { steps, linear: false, modelValue: step.value, 'onUpdate:modelValue': (v: number) => (step.value = v), ...props }, {
              default: (p: { step: { title: string } }) => h('div', [h('input', { class: 'field', value: p.step.title }), h('button', { class: 'inner' }, 'Inner')]),
            }),
        }),
        { attachTo: document.body },
      ),
    )
    const headers = () => w.findAll('.wk-stepper__header').map((x) => x.element as HTMLElement)
    return { w, step, headers }
  }

  it('the header nearest the current step (previous first) is the only stop; arrows and Home/End move; Enter goes there', async () => {
    const { w, step, headers } = stepper({ orientation: 'horizontal' })
    await settle()
    expect(headers()[2]!.tagName).toBe('DIV') // the current step is not a button
    expect(headers().map((x) => (x.tagName === 'BUTTON' ? x.tabIndex : null))).toEqual([-1, 0, null, -1])
    headers()[1]!.focus()
    key(headers()[1]!, 'ArrowRight')
    expect(active()).toBe(headers()[3]) // skips the current (non-button) header
    key(active(), 'Home')
    expect(active()).toBe(headers()[0])
    headers()[0]!.click()
    await settle()
    await new Promise((r) => setTimeout(r, 400))
    expect(step.value).toBe(0)
    // now on step 1: the nearest header is step 2
    expect(headers().map((x) => (x.tagName === 'BUTTON' ? x.tabIndex : null))).toEqual([null, 0, -1, -1])
    expect(w.find('.wk-stepper__panel').exists()).toBe(true)
  })

  it('keys inside a panel are left alone (vertical: the panel sits inside the step list)', async () => {
    const { w, headers } = stepper({ orientation: 'vertical' })
    await settle()
    const field = w.get('.field').element as HTMLInputElement
    field.focus()
    expect(key(field, 'ArrowDown')).toBe(true)
    expect(key(field, 'End')).toBe(true)
    expect(active()).toBe(field)
    const inner = w.get('.inner').element as HTMLElement
    inner.focus()
    expect(key(inner, 'ArrowUp')).toBe(true)
    expect(active()).toBe(inner)
    expect(inner.hasAttribute('tabindex')).toBe(false) // panel content is not managed
    headers()[1]!.focus()
    key(headers()[1]!, 'ArrowDown') // vertical axis
    expect(active()).toBe(headers()[3])
  })
})

describe('WSplitButton arrows', () => {
  it('→ / ← hop between the halves (mirrored in RTL); both stay in the Tab order', async () => {
    const w = attach(mount(WSplitButton, { attachTo: document.body, props: { label: 'Save', items: [{ value: 'a', label: 'Save as' }] } }))
    const main = w.get('.wk-split-button__main').element as HTMLElement
    const toggle = w.get('.wk-split-button__toggle').element as HTMLElement
    expect([main.hasAttribute('tabindex'), toggle.getAttribute('tabindex')]).toEqual([false, null])
    main.focus()
    key(main, 'ArrowRight')
    expect(active()).toBe(toggle)
    key(toggle, 'ArrowRight')
    expect(active()).toBe(toggle) // no wrap
    key(toggle, 'ArrowLeft')
    expect(active()).toBe(main)
    key(main, 'ArrowRight', { shiftKey: true })
    expect(active()).toBe(main) // modified arrows are not ours
    ;(w.element as HTMLElement).style.direction = 'rtl'
    w.element.setAttribute('dir', 'rtl')
    key(main, 'ArrowLeft')
    expect(active()).toBe(toggle)
  })
})

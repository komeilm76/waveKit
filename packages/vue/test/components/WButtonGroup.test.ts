import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WButton from '../../src/components/WButton/WButton.vue'
import WButtonGroup from '../../src/components/WButtonGroup/WButtonGroup.vue'
import type { ButtonGroupValue } from '../../src/components/WButtonGroup/types.ts'

type Model = ButtonGroupValue | ButtonGroupValue[] | null
/** A toggle group of slotted WButtons, v-model bound. */
function group(props: Record<string, unknown>, initial: Model, buttons: Array<{ value: string; disabled?: boolean }> = [{ value: 'b' }, { value: 'i' }, { value: 'u' }]) {
  const model = ref<Model>(initial)
  const changes: Model[] = []
  const shown = ref(buttons)
  const w = mount(
    defineComponent({
      setup: () => () =>
        h(
          WButtonGroup,
          { label: 'Style', ...props, modelValue: model.value, 'onUpdate:modelValue': (v: Model) => (model.value = v), onChange: (v: Model) => changes.push(v) },
          () => shown.value.map((b) => h(WButton, { key: b.value, value: b.value, variant: 'outlined', disabled: b.disabled }, () => b.value.toUpperCase())),
        ),
    }),
    { attachTo: document.body },
  )
  const btn = (v: string) => w.findAll('button').find((b) => b.text() === v.toUpperCase())!
  return { w, model, changes, shown, btn }
}

describe('WButtonGroup toggle group (slotted WButtons)', () => {
  it('single: the slotted buttons become toggle buttons of the group (aria-pressed, M3 toggle colours)', async () => {
    const { w, model, btn } = group({ select: 'single' }, 'b')
    expect(btn('b').attributes('aria-pressed')).toBe('true')
    expect(btn('i').attributes('aria-pressed')).toBe('false')
    expect(btn('b').classes()).toEqual(expect.arrayContaining(['wk-button--toggle', 'wk-button--selected', 'wk-button--outlined']))
    await btn('i').trigger('click')
    expect(model.value).toBe('i')
    expect(btn('b').attributes('aria-pressed')).toBe('false')
    await btn('i').trigger('click') // not mandatory: can be cleared
    expect(model.value).toBeNull()
    w.unmount()
  })

  it('mandatory keeps the last selection (single and multiple)', async () => {
    const one = group({ select: 'single', mandatory: true }, 'b')
    await one.btn('b').trigger('click')
    expect(one.model.value).toBe('b')
    expect(one.changes).toEqual([])
    const many = group({ select: 'multiple', mandatory: true }, ['b'])
    await many.btn('b').trigger('click')
    expect(many.model.value).toEqual(['b'])
    await many.btn('u').trigger('click')
    await many.btn('b').trigger('click')
    expect(many.model.value).toEqual(['u'])
    one.w.unmount()
    many.w.unmount()
  })

  it('multiple: the array follows document order, whatever the click order; max caps it', async () => {
    const { w, model, btn } = group({ select: 'multiple', max: 2 }, [])
    await btn('u').trigger('click')
    await btn('b').trigger('click')
    expect(model.value).toEqual(['b', 'u'])
    await btn('i').trigger('click') // a third is over max
    expect(model.value).toEqual(['b', 'u'])
    expect(btn('i').attributes('aria-pressed')).toBe('false')
    w.unmount()
  })

  it("mandatory='force' selects the first enabled button while nothing is selected", async () => {
    const { w, model } = group({ select: 'single', mandatory: 'force' }, null, [{ value: 'b', disabled: true }, { value: 'i' }, { value: 'u' }])
    await nextTick()
    expect(model.value).toBe('i')
    model.value = null // cleared from outside: chosen again
    await nextTick()
    await nextTick()
    expect(model.value).toBe('i')
    w.unmount()
  })

  it('disabled: every button is inert (aria-disabled), clicks change nothing', async () => {
    const { w, model, btn } = group({ select: 'single', disabled: true }, 'b')
    expect(btn('i').attributes('aria-disabled')).toBe('true')
    await btn('i').trigger('click')
    expect(model.value).toBe('b')
    w.unmount()
  })

  it('buttons added later join, in document order (not the order they mounted in); hidden inputs submit it', async () => {
    const { w, model, shown, btn } = group({ select: 'multiple', name: 'style' }, ['b'])
    shown.value = [{ value: 's' }, ...shown.value] // mounted last, rendered first
    await nextTick()
    await btn('s').trigger('click')
    expect(model.value).toEqual(['s', 'b'])
    expect(w.findAll('input[type="hidden"]').map((i) => i.attributes('value'))).toEqual(['s', 'b'])
    w.unmount()
  })

  it("select='none': slotted buttons stay plain buttons (no aria-pressed); a value outside a group is the native button value", () => {
    const { w, btn } = group({}, null)
    expect(btn('b').attributes('aria-pressed')).toBeUndefined()
    expect(btn('b').classes()).not.toContain('wk-button--toggle')
    w.unmount()
    const plain = mount(WButton, { props: { value: 'save', type: 'submit' }, attrs: { name: 'op' }, slots: { default: 'Save' } })
    expect(plain.get('button').attributes('value')).toBe('save')
    expect(plain.get('button').attributes('aria-pressed')).toBeUndefined()
  })

  it('items mode keeps working (and honours the group `disabled`)', async () => {
    const model = ref<Model>('day')
    const w = mount(WButtonGroup, {
      props: { items: [{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }], select: 'single', modelValue: model.value, 'onUpdate:modelValue': (v: Model) => (model.value = v) },
    })
    await w.findAll('button')[1]!.trigger('click')
    expect(model.value).toBe('week')
    await w.setProps({ disabled: true })
    expect(w.findAll('button')[0]!.attributes('aria-disabled')).toBe('true')
  })
})

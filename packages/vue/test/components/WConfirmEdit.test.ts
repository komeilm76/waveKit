import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref, type Component, type Ref, type VNode } from 'vue'
import WConfirmEdit from '../../src/components/WConfirmEdit/WConfirmEdit.vue'
import { cloneValue, deepEqual } from '../../src/utils/clone.ts'

interface Settings { name: string; tags: string[]; at: Date }
type SlotProps = { model: Ref<Settings>; save: () => void; cancel: () => void; isPristine: boolean; actions: VNode }

function setup(props: Record<string, unknown> = {}, slot?: (p: SlotProps) => unknown) {
  const value = ref<Settings>({ name: 'Ada', tags: ['a'], at: new Date(2026, 0, 1) })
  const events: string[] = []
  let last!: SlotProps
  const w = mount(
    defineComponent({
      setup: () => () =>
        h(
          'div',
          h(
            WConfirmEdit as never,
            { ...props, modelValue: value.value, 'onUpdate:modelValue': (v: Settings) => (value.value = v), onSave: () => events.push('save'), onCancel: () => events.push('cancel') },
            { default: (p: SlotProps) => ((last = p), slot ? slot(p) : h('input', { class: 'name', value: p.model.value.name, onInput: (e: Event) => (p.model.value.name = (e.target as HTMLInputElement).value) })) },
          ),
        ),
    }),
  )
  return { w, value, events, slot: () => last, buttons: () => w.findAll('.wk-confirm-edit__actions button') }
}

describe('WConfirmEdit', () => {
  it('edits a deep copy: the bound value is untouched until OK', async () => {
    const { w, value, events, slot, buttons } = setup()
    await w.get('input.name').setValue('Grace')
    slot().model.value.tags.push('b')
    await nextTick()
    expect(value.value.name).toBe('Ada')
    expect(value.value.tags).toEqual(['a'])
    expect(slot().isPristine).toBe(false)
    await buttons()[1]!.trigger('click') // OK
    expect(value.value).toMatchObject({ name: 'Grace', tags: ['a', 'b'] })
    expect(value.value.at).toBeInstanceOf(Date) // Dates survive the copy
    expect(events).toEqual(['save'])
    // further edits are drafts again
    slot().model.value.name = 'Linus'
    expect(value.value.name).toBe('Grace')
  })

  it('Cancel throws the edits away', async () => {
    const { w, value, events, slot, buttons } = setup()
    await w.get('input.name').setValue('Grace')
    await buttons()[0]!.trigger('click')
    await nextTick()
    expect(slot().model.value.name).toBe('Ada')
    expect(value.value.name).toBe('Ada')
    expect(events).toEqual(['cancel'])
  })

  it('actions are disabled while nothing changed, unless `disabled` decides', async () => {
    const pristine = setup()
    expect(pristine.buttons().map((b) => b.attributes('aria-disabled'))).toEqual(['true', 'true'])
    await pristine.w.get('input.name').setValue('Grace')
    expect(pristine.buttons().map((b) => b.attributes('aria-disabled'))).toEqual([undefined, undefined])
    expect(setup({ disabled: false }).buttons().map((b) => b.attributes('aria-disabled'))).toEqual([undefined, undefined])
    expect(setup({ disabled: ['save'] }).buttons().map((b) => b.attributes('aria-disabled'))).toEqual([undefined, 'true'])
    const texts = setup({ okText: 'Apply', cancelText: 'Discard' }).buttons().map((b) => b.text())
    expect(texts).toEqual(['Discard', 'Apply'])
  })

  it('a new value from outside replaces the draft', async () => {
    const { w, value, slot } = setup()
    await w.get('input.name').setValue('Grace')
    value.value = { ...value.value, name: 'Barbara' }
    await nextTick()
    expect(slot().model.value.name).toBe('Barbara')
    expect(slot().isPristine).toBe(true)
  })

  it('the slot places the actions itself by rendering `actions`; hideActions drops them', () => {
    const placed = setup({}, (p) => h('section', [h('p', 'body'), h('footer', [p.actions])]))
    expect(placed.w.findAll('.wk-confirm-edit__actions')).toHaveLength(1)
    expect(placed.w.find('footer .wk-confirm-edit__actions').exists()).toBe(true)
    expect(setup({ hideActions: true }).w.find('.wk-confirm-edit__actions').exists()).toBe(false)
  })

  it('exposes save / cancel / isPristine', async () => {
    const value = ref({ n: 1 })
    const w = mount(WConfirmEdit as unknown as Component, { props: { modelValue: value.value, 'onUpdate:modelValue': (v: { n: number }) => (value.value = v), hideActions: true }, slots: { default: () => 'x' } })
    const api = w.vm as unknown as { save: () => void; cancel: () => void; isPristine: boolean }
    expect(api.isPristine).toBe(true)
    api.save()
    expect(w.emitted('save')).toHaveLength(1)
  })
})

describe('clone / deepEqual', () => {
  it('copies deeply (Maps, Sets, Dates), keeps functions by reference, compares structurally', () => {
    const fn = () => 1
    const src = { m: new Map([['k', [1]]]), s: new Set([1]), d: new Date(5), f: fn, n: { a: [1, { b: 2 }] } }
    const copy = cloneValue(src)
    expect(copy).not.toBe(src)
    expect(copy.f).toBe(fn)
    expect(copy.n.a[1]).not.toBe(src.n.a[1])
    expect(deepEqual(copy, src)).toBe(true)
    expect(deepEqual({ d: new Date(5) }, { d: new Date(6) })).toBe(false)
    expect(deepEqual([1, 2], [1, 2, 3])).toBe(false)
    expect(deepEqual({ a: 1 }, { a: 1, b: undefined })).toBe(false)
    expect(deepEqual(new Map([[1, 'a']]), new Map([[1, 'b']]))).toBe(false)
  })
})

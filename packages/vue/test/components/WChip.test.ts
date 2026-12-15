import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref, TransitionGroup } from 'vue'
import WChip from '../../src/components/WChip/WChip.vue'
import WChipGroup from '../../src/components/WChipGroup/WChipGroup.vue'
import type { ChipValue } from '../../src/components/WChipGroup/context.ts'

type Model = ChipValue | ChipValue[] | null
import { setViewport } from '../helpers.ts'

describe('WChip', () => {
  it('assist chip is a button that emits click', async () => {
    const w = mount(WChip, { props: { label: 'Add to calendar' } })
    await w.get('button').trigger('click')
    expect(w.emitted('click')).toHaveLength(1)
    expect(w.get('button').attributes('aria-pressed')).toBeUndefined()
  })

  it('filter chip toggles aria-pressed and shows a check', async () => {
    const w = mount(WChip, { props: { label: 'Vegan', variant: 'filter' as const, selected: false, 'onUpdate:selected': (v: boolean) => w.setProps({ selected: v }) } })
    expect(w.get('button').attributes('aria-pressed')).toBe('false')
    await w.get('button').trigger('click')
    await nextTick()
    expect(w.get('button').attributes('aria-pressed')).toBe('true')
    expect(w.find('.wk-chip__check').exists()).toBe(true)
  })

  it('input chip removes via button and Backspace/Delete', async () => {
    const w = mount(WChip, { props: { label: 'ada@example.com', variant: 'input' } })
    expect(w.get('.wk-chip__remove').attributes('aria-label')).toBe('Remove ada@example.com')
    expect(w.get('.wk-chip__remove').attributes('tabindex')).toBe('-1')
    await w.get('.wk-chip__remove').trigger('click')
    await w.get('.wk-chip__action').trigger('keydown', { key: 'Backspace' })
    await w.get('.wk-chip__action').trigger('keydown', { key: 'Delete' })
    expect(w.emitted('remove')).toHaveLength(3)
  })

  it('removing a focused input chip hands focus to a neighbour (Backspace: previous; Delete / button: next)', async () => {
    const people = ref(['ada', 'grace', 'linus', 'alan'])
    let ignore = false
    const Host = defineComponent({
      setup: () => () =>
        h('div', { class: 'wk-chip-group' }, people.value.map((p) =>
          h(WChip, { key: p, variant: 'input', label: p, onRemove: () => { if (!ignore) people.value = people.value.filter((x) => x !== p) } }),
        )),
    })
    const w = mount(Host, { attachTo: document.body })
    const action = (label: string) => [...document.querySelectorAll<HTMLElement>('.wk-chip__action')].find((b) => b.textContent!.trim() === label)!
    const press = async (k: string) => {
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))
      await nextTick()
      await nextTick()
    }
    action('grace').focus()
    await press('Backspace')
    expect(people.value).toEqual(['ada', 'linus', 'alan'])
    expect(document.activeElement).toBe(action('ada'))
    await press('Backspace') // no previous chip: the next one
    expect(document.activeElement).toBe(action('linus'))
    await press('Delete')
    expect(document.activeElement).toBe(action('alan'))
    // The remove button (pointer users, or a screen reader's virtual cursor): the next chip, else previous.
    people.value = ['ada', 'grace', 'linus']
    await nextTick()
    const removeBtn = action('grace').parentElement!.querySelector<HTMLElement>('.wk-chip__remove')!
    removeBtn.focus()
    removeBtn.click()
    await nextTick()
    await nextTick()
    expect(document.activeElement).toBe(action('linus'))
    // The parent keeps the chip: focus stays where it was.
    ignore = true
    await press('Backspace')
    expect(people.value).toEqual(['ada', 'linus'])
    expect(document.activeElement).toBe(action('linus'))
    // Focus elsewhere (a click on another chip's remove button while typing): nothing is moved.
    ignore = false
    const outside = document.createElement('input')
    document.body.append(outside)
    outside.focus()
    action('ada').parentElement!.querySelector<HTMLElement>('.wk-chip__remove')!.click()
    await nextTick()
    await nextTick()
    expect(document.activeElement).toBe(outside)
    outside.remove()
    w.unmount()
  })

  it('skips disabled neighbours, and leaves focus alone when the parent moved it on purpose', async () => {
    const people = ref(['ada', 'grace', 'linus', 'alan'])
    const field = document.createElement('input')
    document.body.append(field)
    let focusField = false
    const Host = defineComponent({
      setup: () => () =>
        h('div', people.value.map((p) =>
          h(WChip, { key: p, variant: 'input', label: p, disabled: p === 'ada', onRemove: () => {
            people.value = people.value.filter((x) => x !== p)
            if (focusField) void nextTick(() => field.focus()) // e.g. a combobox: back to its text field
          } }),
        )),
    })
    const w = mount(Host, { attachTo: document.body })
    const action = (label: string) => [...document.querySelectorAll<HTMLElement>('.wk-chip__action')].find((b) => b.textContent!.trim() === label)!
    const press = async (k: string) => {
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))
      await nextTick()
      await nextTick()
    }
    action('grace').focus()
    await press('Backspace') // ada is disabled: the next chip instead
    expect(document.activeElement).toBe(action('linus'))
    focusField = true
    await press('Delete')
    expect(document.activeElement).toBe(field)
    field.remove()
    w.unmount()
  })

  it('…also while the removed chip is still leaving (real <TransitionGroup>), skipping leaving chips', async () => {
    const people = ref(['ada', 'grace', 'linus'])
    const Host = defineComponent({
      setup: () => () =>
        h(TransitionGroup, { name: 'scale', tag: 'div' }, () => people.value.map((p) =>
          h(WChip, { key: p, variant: 'input', label: p, onRemove: () => (people.value = people.value.filter((x) => x !== p)) }),
        )),
    })
    const w = mount(Host, { attachTo: document.body, global: { stubs: { 'transition-group': false } } })
    const action = (label: string) => [...document.querySelectorAll<HTMLElement>('.wk-chip__action')].find((b) => b.textContent!.trim() === label)!
    action('grace').focus()
    action('grace').dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true }))
    await nextTick()
    await nextTick()
    expect(action('grace')?.isConnected).toBe(true) // still leaving
    expect(document.activeElement).toBe(action('linus'))
    // Backspace on linus at once: its previous sibling (grace) is leaving — focus goes past it to ada.
    action('linus').dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true }))
    await nextTick()
    await nextTick()
    expect(document.activeElement).toBe(action('ada'))
    w.unmount()
  })

  it('loading: the label dims away, a spinner fills in place, aria-busy, clicks inert', async () => {
    const clicks: number[] = []
    const w = mount(WChip, { props: { label: 'Syncing', loading: true, loadingLabel: 'Syncing', onClick: () => clicks.push(1) } })
    const action = w.get('.wk-chip__action')
    expect(action.attributes('aria-busy')).toBe('true')
    expect(w.find('.wk-chip').classes()).toContain('wk-chip--loading')
    expect(w.find('.wk-chip__spinner').exists()).toBe(true)
    expect(w.find('.wk-chip__spinner').text()).toContain('Syncing')
    await action.trigger('click')
    expect(clicks).toEqual([])
    const idle = mount(WChip, { props: { label: 'x' } })
    expect(idle.find('.wk-chip__spinner').exists()).toBe(false)
    expect(idle.get('.wk-chip__action').attributes('aria-busy')).toBeUndefined()
  })

  it('disabled chip and link chips', () => {
    const w = mount(WChip, { props: { label: 'x', disabled: true } })
    expect(w.get('button').attributes('disabled')).toBeDefined()
    const a = mount(WChip, { props: { label: 'Docs', href: '/docs' } })
    expect(a.get('a').attributes('href')).toBe('/docs')
  })
})

describe('WChipGroup', () => {
  const mountGroup = (props: Record<string, unknown>, initial: Model) => {
    const v = ref<Model>(initial)
    const w = mount(() =>
      h(WChipGroup, { label: 'Diet', modelValue: v.value, 'onUpdate:modelValue': (x: Model) => (v.value = x), ...props }, () =>
        ['veg', 'vegan', 'gf'].map((value) => h(WChip, { variant: 'filter', value, label: value })),
      ),
    )
    return { w, v }
  }

  it('multiple selection with array model', async () => {
    const { w, v } = mountGroup({ multiple: true }, [])
    const btns = w.findAll('button')
    await btns[0]!.trigger('click')
    await btns[2]!.trigger('click')
    expect(v.value).toEqual(['veg', 'gf'])
    await btns[0]!.trigger('click')
    expect(v.value).toEqual(['gf'])
    expect(w.get('[role="group"]').attributes('aria-label')).toBe('Diet')
  })

  it('single selection toggles off unless mandatory', async () => {
    const { w, v } = mountGroup({}, null)
    await w.findAll('button')[1]!.trigger('click')
    expect(v.value).toBe('vegan')
    await w.findAll('button')[1]!.trigger('click')
    expect(v.value).toBeNull()
    const m = mountGroup({ mandatory: true }, 'veg')
    await m.w.findAll('button')[0]!.trigger('click')
    expect(m.v.value).toBe('veg')
  })

  it('scrolls on phones, wraps on larger windows', () => {
    setViewport(400)
    expect(mountGroup({}, null).w.get('[role="group"]').classes()).toContain('wk-chip-group--scroll')
    setViewport(1280)
    expect(mountGroup({}, null).w.get('[role="group"]').classes()).toContain('wk-chip-group--wrap')
  })
})

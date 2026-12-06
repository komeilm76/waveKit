import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { h, nextTick, ref } from 'vue'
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

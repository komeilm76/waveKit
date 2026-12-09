import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import { WAvatar, WAvatarGroup } from '../../src/index.ts'

const people = ['Ada Lovelace', 'Alan Turing', 'Grace Hopper', 'Katherine Johnson', 'Linus Torvalds']

describe('WAvatarGroup', () => {
  it('renders all avatars in a labelled group', () => {
    const w = mount(WAvatarGroup, { props: { label: 'Editors' }, slots: { default: () => people.map((n) => h(WAvatar, { name: n })) } })
    expect(w.attributes('role')).toBe('group')
    expect(w.attributes('aria-label')).toBe('Editors')
    expect(w.findAll('.wk-avatar')).toHaveLength(5)
  })

  it('max: first max-1 avatars plus a "+N" surplus with an accessible name', () => {
    const w = mount(WAvatarGroup, { props: { max: 3, size: 'sm' }, slots: { default: () => people.map((n) => h(WAvatar, { name: n })) } })
    const avatars = w.findAll('.wk-avatar')
    expect(avatars).toHaveLength(3)
    const surplus = w.find('.wk-avatar-group__surplus')
    expect(surplus.text()).toBe('+3')
    expect(surplus.attributes('role')).toBe('img')
    expect(surplus.attributes('aria-label')).toBe('and 3 more')
    const custom = mount(WAvatarGroup, { props: { max: 2, surplusLabel: (n: number) => `${n} weitere` }, slots: { default: () => people.map((n) => h(WAvatar, { name: n })) } })
    expect(custom.find('.wk-avatar-group__surplus').attributes('aria-label')).toBe('4 weitere')
  })
})

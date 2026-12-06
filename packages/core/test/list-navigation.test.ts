import { describe, expect, it } from 'vitest'
import { createTypeahead, findEnabledIndex, isTypeaheadKey, navigationIntent } from '../src/dom/list-navigation.ts'

const disabled = new Set([1, 3])
const isDisabled = (i: number) => disabled.has(i)

describe('findEnabledIndex', () => {
  it('skips disabled items and wraps', () => {
    expect(findEnabledIndex(isDisabled, 5, 0, 1)).toBe(2)
    expect(findEnabledIndex(isDisabled, 5, 4, 1)).toBe(0)
    expect(findEnabledIndex(isDisabled, 5, 0, -1)).toBe(4)
  })
  it('first / last', () => {
    expect(findEnabledIndex(() => false, 5, -1, 1)).toBe(0)
    expect(findEnabledIndex(isDisabled, 4, 4, -1)).toBe(2)
  })
  it('without loop stops at the ends', () => {
    expect(findEnabledIndex(() => false, 3, 2, 1, false)).toBe(2)
  })
  it('empty and all-disabled lists', () => {
    expect(findEnabledIndex(() => false, 0, 0, 1)).toBe(-1)
    expect(findEnabledIndex(() => true, 3, 1, 1)).toBe(1)
  })
})

describe('navigationIntent', () => {
  it('vertical', () => {
    expect(navigationIntent('ArrowDown')).toBe('next')
    expect(navigationIntent('ArrowRight')).toBeNull()
  })
  it('horizontal with RTL', () => {
    expect(navigationIntent('ArrowRight', 'horizontal')).toBe('next')
    expect(navigationIntent('ArrowRight', 'horizontal', true)).toBe('prev')
    expect(navigationIntent('ArrowDown', 'horizontal')).toBeNull()
  })
  it('Home / End', () => {
    expect(navigationIntent('Home', 'both')).toBe('first')
    expect(navigationIntent('End')).toBe('last')
  })
})

describe('createTypeahead', () => {
  const labels = ['Apple', 'Apricot', 'Banana', 'Blueberry', 'Cherry']
  it('jumps to the first match after the current item', () => {
    const t = createTypeahead()
    expect(t.search('b', labels, 0, undefined, 0)).toBe(2)
  })
  it('accumulates characters typed quickly', () => {
    const t = createTypeahead()
    t.search('b', labels, 0, undefined, 0)
    expect(t.search('l', labels, 2, undefined, 100)).toBe(3)
  })
  it('repeating a letter cycles through matches', () => {
    const t = createTypeahead()
    expect(t.search('a', labels, 4, undefined, 0)).toBe(0)
    expect(t.search('a', labels, 0, undefined, 100)).toBe(1)
    expect(t.search('a', labels, 1, undefined, 200)).toBe(0)
  })
  it('resets after the timeout', () => {
    const t = createTypeahead(500)
    t.search('b', labels, 0, undefined, 0)
    expect(t.search('c', labels, 2, undefined, 1000)).toBe(4)
  })
  it('skips disabled items and returns -1 without match', () => {
    const t = createTypeahead()
    expect(t.search('b', labels, 0, (i) => i === 2, 0)).toBe(3)
    expect(t.search('z', labels, 0, undefined, 5000)).toBe(-1)
  })
  it('isTypeaheadKey', () => {
    expect(isTypeaheadKey({ key: 'a', ctrlKey: false, metaKey: false, altKey: false })).toBe(true)
    expect(isTypeaheadKey({ key: ' ', ctrlKey: false, metaKey: false, altKey: false })).toBe(false)
    expect(isTypeaheadKey({ key: 'a', ctrlKey: true, metaKey: false, altKey: false })).toBe(false)
    expect(isTypeaheadKey({ key: 'Enter', ctrlKey: false, metaKey: false, altKey: false })).toBe(false)
  })
})

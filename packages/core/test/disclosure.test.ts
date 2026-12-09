import { describe, expect, it } from 'vitest'
import { isDisclosed, toggleDisclosure } from '../src/dom/disclosure.ts'

describe('disclosure groups', () => {
  it('isDisclosed handles single values, arrays and nothing', () => {
    expect(isDisclosed('a', 'a')).toBe(true)
    expect(isDisclosed('a', 'b')).toBe(false)
    expect(isDisclosed(['a', 2], 2)).toBe(true)
    expect(isDisclosed(null, 'a')).toBe(false)
    expect(isDisclosed(undefined, 'a')).toBe(false)
    expect(isDisclosed(0, 0)).toBe(true)
  })
  it('single mode: opening one closes the other; toggling the open one closes it', () => {
    expect(toggleDisclosure(null, 'a', false)).toBe('a')
    expect(toggleDisclosure('a', 'b', false)).toBe('b')
    expect(toggleDisclosure('a', 'a', false)).toBeNull()
    // an array model in single mode (e.g. switched from multiple) collapses to one value
    expect(toggleDisclosure(['a', 'b'], 'c', false)).toBe('c')
    expect(toggleDisclosure(['a', 'b'], 'a', false)).toBeNull()
  })
  it('multiple mode: adds and removes without mutating the input', () => {
    const before = ['a'] as const
    expect(toggleDisclosure(before, 'b', true)).toEqual(['a', 'b'])
    expect(toggleDisclosure(['a', 'b'], 'a', true)).toEqual(['b'])
    expect(toggleDisclosure(null, 1, true)).toEqual([1])
    expect(toggleDisclosure('a', 'b', true)).toEqual(['a', 'b'])
    expect(before).toEqual(['a'])
  })
})

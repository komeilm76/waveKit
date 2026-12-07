import { describe, expect, it } from 'vitest'
import { computeVirtualRange, scrollToReveal } from '../src/dom/virtual.ts'
import { filterByText, highlightSegments, matchText, normalizeText } from '../src/utils/search.ts'

describe('computeVirtualRange', () => {
  it('renders the visible window plus overscan', () => {
    const r = computeVirtualRange(1000, 40, 4000, 400, 5)
    expect(r.start).toBe(95)
    expect(r.end).toBe(100 + 11 + 5)
    expect(r.before).toBe(95 * 40)
    expect(r.after).toBe((1000 - r.end) * 40)
    expect(r.before + (r.end - r.start) * 40 + r.after).toBe(r.total)
  })
  it('clamps at both ends and handles empty lists', () => {
    expect(computeVirtualRange(1000, 40, -50, 400, 5).start).toBe(0)
    const end = computeVirtualRange(1000, 40, 1e9, 400, 5)
    expect(end.end).toBe(1000)
    expect(end.after).toBe(0)
    expect(computeVirtualRange(0, 40, 0, 400)).toEqual({ start: 0, end: 0, before: 0, after: 0, total: 0 })
    expect(computeVirtualRange(10, 40, 0, 400).end).toBe(10)
  })
})

describe('scrollToReveal', () => {
  it('moves minimally, like block: nearest', () => {
    expect(scrollToReveal(5, 40, 0, 400)).toBe(0) // visible
    expect(scrollToReveal(20, 40, 0, 400)).toBe(21 * 40 - 400) // below → align bottom
    expect(scrollToReveal(2, 40, 400, 400)).toBe(80) // above → align top
  })
})

describe('text search', () => {
  it('normalises case and accents with an index map', () => {
    const n = normalizeText('Café Zürich')
    expect(n.text).toBe('cafe zurich')
    expect(n.map[3]).toBe(3)
  })
  it('ranks exact > prefix > word prefix > substring and highlights the original text', () => {
    expect(matchText('Berlin', 'berlin')!.score).toBe(4)
    expect(matchText('Berlin', 'ber')!.score).toBe(3)
    expect(matchText('New York', 'york')!.score).toBe(2)
    expect(matchText('Hamburg', 'burg')!.score).toBe(1)
    expect(matchText('Zürich', 'zur')!.ranges).toEqual([[0, 3]])
    expect(matchText('Saint-Étienne', 'etie')!).toEqual({ score: 2, ranges: [[6, 10]] })
    expect(matchText('Oslo', 'x')).toBeNull()
  })
  it('prefers a word-boundary occurrence over an earlier mid-word one', () => {
    expect(matchText('Banana Ana', 'ana')).toEqual({ score: 2, ranges: [[7, 10]] })
  })
  it('filterByText ranks and keeps order for ties', () => {
    const cities = ['Hamburg', 'Bergen', 'Berlin', 'Heidelberg', 'Bern']
    expect(filterByText(cities, 'ber', (c) => c).map((r) => r.item)).toEqual(['Bergen', 'Berlin', 'Bern', 'Heidelberg'])
    expect(filterByText(cities, '', (c) => c)).toHaveLength(5)
  })
  it('highlightSegments', () => {
    expect(highlightSegments('Zürich', [[0, 3]])).toEqual([
      { text: 'Zür', match: true },
      { text: 'ich', match: false },
    ])
    expect(highlightSegments('abc', [])).toEqual([{ text: 'abc', match: false }])
  })
})

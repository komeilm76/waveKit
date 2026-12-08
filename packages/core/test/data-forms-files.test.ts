import { describe, expect, it } from 'vitest'
import {
  acceptsImages, filterRows, formatBytes, matchesAccept, nextSort, paginate, paginationItems, rules, shouldShowError,
  shouldValidateOnInput, sortRows, validateFiles, validateValue,
} from '../src/index.ts'

const people = [
  { id: 1, name: 'Zoë', age: 31, city: 'Zürich', joined: new Date(2020, 0, 1) },
  { id: 2, name: 'adam', age: null, city: 'Berlin', joined: new Date(2019, 0, 1) },
  { id: 3, name: 'Émile', age: 25, city: 'Paris', joined: new Date(2021, 0, 1) },
  { id: 4, name: 'item 10', age: 31, city: 'Berlin', joined: new Date(2018, 0, 1) },
  { id: 5, name: 'item 2', age: 40, city: '', joined: new Date(2022, 0, 1) },
]
const ids = (rows: typeof people) => rows.map((r) => r.id)

describe('sortRows', () => {
  it('locale-aware, case/accent-insensitive, natural numbers', () => {
    expect(ids(sortRows(people, [{ key: 'name', dir: 'asc' }], { locale: 'en' }))).toEqual([2, 3, 5, 4, 1])
  })
  it('empty values go last in both directions; ties keep original order (stable)', () => {
    expect(ids(sortRows(people, [{ key: 'age', dir: 'asc' }]))).toEqual([3, 1, 4, 5, 2])
    expect(ids(sortRows(people, [{ key: 'age', dir: 'desc' }]))).toEqual([5, 1, 4, 3, 2])
    expect(ids(sortRows(people, [{ key: 'city', dir: 'desc' }])).at(-1)).toBe(5)
  })
  it('multi-key, dates, nested keys and custom comparators', () => {
    expect(ids(sortRows(people, [{ key: 'age', dir: 'desc' }, { key: 'name', dir: 'desc' }]))).toEqual([5, 1, 4, 3, 2])
    expect(ids(sortRows(people, [{ key: 'joined', dir: 'asc' }]))).toEqual([4, 2, 1, 3, 5])
    const nested = [{ a: { b: 2 } }, { a: { b: 1 } }, { a: null }]
    expect(sortRows(nested, [{ key: 'a.b', dir: 'asc' }])).toEqual([{ a: { b: 1 } }, { a: { b: 2 } }, { a: null }])
    expect(ids(sortRows(people, [{ key: 'name', dir: 'asc' }], { compare: { name: (a, b) => String(a).length - String(b).length } }))).toEqual([1, 2, 3, 5, 4])
    expect(sortRows([true, false].map((v) => ({ v })), [{ key: 'v', dir: 'asc' }])[0]!.v).toBe(false)
    expect(ids(sortRows(people, []))).toEqual([1, 2, 3, 4, 5])
  })
  it('nextSort cycles asc → desc → none, multi keeps other columns', () => {
    expect(nextSort([], 'a')).toEqual([{ key: 'a', dir: 'asc' }])
    expect(nextSort([{ key: 'a', dir: 'asc' }], 'a')).toEqual([{ key: 'a', dir: 'desc' }])
    expect(nextSort([{ key: 'a', dir: 'desc' }], 'a')).toEqual([])
    expect(nextSort([{ key: 'a', dir: 'asc' }], 'b')).toEqual([{ key: 'b', dir: 'asc' }])
    expect(nextSort([{ key: 'a', dir: 'asc' }], 'b', true)).toEqual([{ key: 'a', dir: 'asc' }, { key: 'b', dir: 'asc' }])
    expect(nextSort([{ key: 'a', dir: 'asc' }, { key: 'b', dir: 'asc' }], 'a', true)).toEqual([{ key: 'a', dir: 'desc' }, { key: 'b', dir: 'asc' }])
    expect(nextSort([{ key: 'a', dir: 'desc' }, { key: 'b', dir: 'asc' }], 'a', true)).toEqual([{ key: 'b', dir: 'asc' }])
  })
})

describe('filterRows', () => {
  it('every word must match some column, accent-insensitive', () => {
    expect(ids(filterRows(people, 'zurich', ['name', 'city']))).toEqual([1])
    expect(ids(filterRows(people, 'berlin item', ['name', 'city']))).toEqual([4])
    expect(ids(filterRows(people, 'emile', ['name']))).toEqual([3])
    expect(ids(filterRows(people, '  ', ['name']))).toHaveLength(5)
    expect(ids(filterRows(people, '31', ['age'], { format: (v) => (v == null ? '—' : `${v} years`) }))).toEqual([1, 4])
  })
})

describe('pagination', () => {
  it('paginate clamps pages', () => {
    expect(paginate(95, 10, 10)).toEqual({ page: 10, pageCount: 10, start: 90, end: 95 })
    expect(paginate(95, 50, 10).page).toBe(10)
    expect(paginate(0, 3, 10)).toEqual({ page: 1, pageCount: 1, start: 0, end: 0 })
    expect(paginate(10, Number.NaN, 5).page).toBe(1)
  })
  it('items have a constant length and sensible ellipses', () => {
    expect(paginationItems(1, 5)).toEqual([1, 2, 3, 4, 5])
    expect(paginationItems(1, 20)).toEqual([1, 2, 3, 4, 5, 'end-ellipsis', 20])
    expect(paginationItems(4, 20)).toEqual([1, 2, 3, 4, 5, 'end-ellipsis', 20])
    expect(paginationItems(5, 20)).toEqual([1, 'start-ellipsis', 4, 5, 6, 'end-ellipsis', 20])
    expect(paginationItems(17, 20)).toEqual([1, 'start-ellipsis', 16, 17, 18, 19, 20])
    expect(paginationItems(20, 20)).toEqual([1, 'start-ellipsis', 16, 17, 18, 19, 20])
    for (let p = 1; p <= 30; p++) expect(paginationItems(p, 30)).toHaveLength(7)
    expect(paginationItems(10, 30, 2, 2)).toHaveLength(11)
  })
})

describe('validation', () => {
  it('built-in rules', async () => {
    const v = (rule: ReturnType<typeof rules.required>, value: unknown, values = {}) => rule(value, values)
    expect(v(rules.required(), '')).toBe('This field is required')
    expect(v(rules.required(), [])).toBe('This field is required')
    expect(v(rules.required('Pflicht'), false)).toBe('Pflicht')
    expect(v(rules.required(), 0)).toBe(true)
    expect(v(rules.minLength(3), 'ab')).toBe('Use at least 3 characters')
    expect(v(rules.minLength(3), '👩‍👩‍👧a')).toBe('Use at least 3 characters') // graphemes: 2, not 6 code points
    expect(v(rules.maxLength(2), '👩‍👩‍👧a')).toBe(true)
    expect(v(rules.minLength(3), '')).toBe(true) // empty is required()'s job
    expect(v(rules.maxLength(2), 'abc')).toBe('Use at most 2 characters')
    expect(v(rules.pattern(/^\d+$/), '12a')).toBe('Invalid format')
    expect(v(rules.email(), 'a@b')).toBe('Enter a valid email address')
    expect(v(rules.email(), 'a@b.de')).toBe(true)
    expect(v(rules.min(18), '17')).toBe('Must be at least 18')
    expect(v(rules.max(5), 6)).toBe('Must be at most 5')
    expect(v(rules.integer(), '2.5')).toBe('Enter a whole number')
    expect(v(rules.sameAs('password'), 'x', { password: 'y' })).toBe('Values do not match')
    expect(v(rules.after('2026-01-01'), '2025-12-31')).toBe('Must be after 2026-01-01')
    expect(v(rules.before('12:00'), '11:59')).toBe(true)
  })
  it('validateValue returns the first error, awaiting async rules in order', async () => {
    const calls: string[] = []
    const slow = async () => (calls.push('slow'), 'Taken')
    expect(await validateValue('', [rules.required(), slow], {})).toBe('This field is required')
    expect(calls).toEqual([])
    expect(await validateValue('kim', [rules.required(), slow], {})).toBe('Taken')
    expect(await validateValue('kim', [rules.required()], {})).toBeNull()
  })
  it('timing policy: reward early, punish late', () => {
    expect(shouldShowError({ touched: false, submitted: false })).toBe(false)
    expect(shouldShowError({ touched: true, submitted: false })).toBe(true)
    expect(shouldValidateOnInput('blur', { touched: false, submitted: false, hasError: false })).toBe(false)
    expect(shouldValidateOnInput('blur', { touched: true, submitted: false, hasError: true })).toBe(true)
    expect(shouldValidateOnInput('blur', { touched: true, submitted: true, hasError: false })).toBe(true)
    expect(shouldValidateOnInput('submit', { touched: true, submitted: true, hasError: false })).toBe(false)
    expect(shouldValidateOnInput('input', { touched: false, submitted: false, hasError: false })).toBe(true)
  })
})

describe('files', () => {
  const f = (name: string, type: string, size = 1000) => ({ name, type, size })
  it('matches accept like the browser', () => {
    expect(matchesAccept(f('a.PNG', 'image/png'), 'image/*')).toBe(true)
    expect(matchesAccept(f('a.pdf', 'application/pdf'), '.pdf, .docx')).toBe(true)
    expect(matchesAccept(f('a.txt', 'text/plain'), 'image/*,.pdf')).toBe(false)
    expect(matchesAccept(f('a.heic', ''), '.heic')).toBe(true)
    expect(matchesAccept(f('x', 'application/json'), 'application/json')).toBe(true)
    expect(matchesAccept(f('x', ''), '')).toBe(true)
  })
  it('formats sizes with Intl units', () => {
    expect(formatBytes(512, 'en')).toBe('512 bytes')
    expect(formatBytes(1536, 'en')).toBe('1.5 kB')
    expect(formatBytes(25_000_000, 'en')).toBe('25 MB')
    expect(formatBytes(1_500_000, 'de')).toBe('1,5 MB')
  })
  it('validates a batch: type, size, then count', () => {
    const r = validateFiles([f('a.png', 'image/png'), f('b.txt', 'text/plain'), f('c.jpg', 'image/jpeg', 9e9), f('d.png', 'image/png'), f('e.png', 'image/png')], {
      accept: 'image/*',
      maxSize: 1e6,
      maxFiles: 3,
      existing: 1,
    })
    expect(r.accepted.map((x) => x.name)).toEqual(['a.png', 'd.png'])
    expect(r.rejected.map((x) => [x.file.name, x.reason])).toEqual([['b.txt', 'type'], ['c.jpg', 'size'], ['e.png', 'count']])
  })
  it('acceptsImages', () => {
    expect(acceptsImages('image/*')).toBe(true)
    expect(acceptsImages('.pdf,.JPG')).toBe(true)
    expect(acceptsImages('.pdf')).toBe(false)
    expect(acceptsImages()).toBe(true)
  })
})

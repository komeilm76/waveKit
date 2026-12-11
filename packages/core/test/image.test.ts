import { describe, expect, it, vi } from 'vitest'
import { parseAspectRatio, settleImage } from '../src/index.ts'

describe('parseAspectRatio', () => {
  it('reads ratios written as w/h, w:h, a decimal string or a number', () => {
    expect(parseAspectRatio('16/9')).toBeCloseTo(16 / 9, 12)
    expect(parseAspectRatio(' 4 : 3 ')).toBeCloseTo(4 / 3, 12)
    expect(parseAspectRatio('1.5')).toBe(1.5)
    expect(parseAspectRatio('.75')).toBe(0.75)
    expect(parseAspectRatio(2)).toBe(2)
  })
  it('anything that is not a positive finite ratio is null', () => {
    for (const v of [undefined, null, '', 'wide', '16/0', '0', 0, -1, Number.NaN, Infinity, '1/2/3', '-4/3', '16/9px', '1e3']) expect(parseAspectRatio(v as never), String(v)).toBeNull()
  })
})

describe('settleImage', () => {
  const fake = (o: Partial<HTMLImageElement>) => o as HTMLImageElement
  it('still downloading (or lazily deferred): leaves it to the element events', () => {
    const done = vi.fn()
    const decode = vi.fn()
    settleImage(fake({ complete: false, naturalWidth: 0, decode }), done)
    expect(done).not.toHaveBeenCalled()
    expect(decode).not.toHaveBeenCalled() // decode() would force a deferred image to load
  })
  it('finished with pixels: loaded, synchronously', () => {
    const done = vi.fn()
    settleImage(fake({ complete: true, naturalWidth: 10 }), done)
    expect(done).toHaveBeenCalledWith('loaded')
  })
  it('finished without pixels: decode() decides (size-less SVG → loaded, broken → error)', async () => {
    const ok = vi.fn()
    settleImage(fake({ complete: true, naturalWidth: 0, decode: () => Promise.resolve() }), ok)
    const bad = vi.fn()
    settleImage(fake({ complete: true, naturalWidth: 0, decode: () => Promise.reject(new Error('broken')) }), bad)
    await new Promise((r) => setTimeout(r))
    expect(ok.mock.calls).toEqual([['loaded']])
    expect(bad.mock.calls).toEqual([['error']])
  })
  it('cancelled before decode() settles: never calls back', async () => {
    const done = vi.fn()
    const cancel = settleImage(fake({ complete: true, naturalWidth: 0, decode: () => Promise.resolve() }), done)
    cancel()
    await new Promise((r) => setTimeout(r))
    expect(done).not.toHaveBeenCalled()
  })
  it('no decode() (old engines, jsdom): waits for events instead of guessing', () => {
    const done = vi.fn()
    settleImage(fake({ complete: true, naturalWidth: 0 }), done)
    expect(done).not.toHaveBeenCalled()
  })
})

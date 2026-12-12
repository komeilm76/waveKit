/**
 * WGlass refraction path (Chromium), React twin of the Vue test. jsdom has no canvas and no SVG
 * backdrop filters, so the engine check, the canvas and the layout size are faked.
 */
import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WGlass } from '../../src/index.ts'

const CHROME_UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const originalUA = navigator.userAgent
const originalGetContext = HTMLCanvasElement.prototype.getContext
const originalToDataURL = HTMLCanvasElement.prototype.toDataURL

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  Object.defineProperty(navigator, 'userAgent', { value: CHROME_UA, configurable: true })
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(() => 200)
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(() => 100)
  HTMLCanvasElement.prototype.getContext = (() => ({
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: () => {},
  })) as unknown as HTMLCanvasElement['getContext']
  let n = 0
  HTMLCanvasElement.prototype.toDataURL = function () {
    return `data:image/png;base64,map${++n}-${this.width}x${this.height}`
  }
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
  Object.defineProperty(navigator, 'userAgent', { value: originalUA, configurable: true })
  HTMLCanvasElement.prototype.getContext = originalGetContext
  HTMLCanvasElement.prototype.toDataURL = originalToDataURL
})

async function renderGlass(props: Record<string, unknown> = {}) {
  const r = render(<WGlass {...props}>Hi</WGlass>)
  await act(async () => {
    vi.advanceTimersByTime(80)
  })
  return r.container.firstElementChild as HTMLElement
}

describe('WGlass refraction (Chromium)', () => {
  it('bevel (default): a refraction layer inside a clipping lens, larger by the blur’s reach; the element itself unfiltered', async () => {
    const el = await renderGlass({ refraction: 0.5, specular: 0.5 })
    expect([...el.classList]).toEqual(expect.arrayContaining(['wk-glass--refraction', 'wk-glass--layered', 'wk-glass--lit']))
    expect(el.style.backdropFilter).toBe('none')
    const filter = el.querySelector('filter')!
    const layer = el.querySelector<HTMLElement>('.wk-glass__lens > .wk-glass__backdrop')!
    expect(layer.style.backdropFilter.replace(/"/g, '')).toBe(`url(#${filter.id})`)
    const pad = Math.ceil(3 * 2) + 1 // the blur's 3 σ: the bevel samples inward only
    expect(layer.dataset.pad).toBe(String(pad))
    expect(layer.style.getPropertyValue('--_reach')).toBe(`${pad}px`)
    expect(filter.getAttribute('width')).toBe(String(200 + 2 * pad))
    for (const img of el.querySelectorAll('feImage')) expect([img.getAttribute('x'), img.getAttribute('width')]).toEqual([String(pad), '200'])
    expect(layer.style.maskImage).toContain('data:image/svg+xml')
    // The system bevel reaches a whole band (18) in at the edge: scale 36 × refraction.
    expect(Number(el.querySelector('feDisplacementMap')!.getAttribute('scale'))).toBeCloseTo(18)
    expect(filter.lastElementChild!.getAttribute('type')).toBe('saturate')
    // The rim light: a white map over the wash, before the content, at `specular` × 1.6.
    const rim = el.querySelector<HTMLElement>('.wk-glass__rim')!
    expect(rim.getAttribute('aria-hidden')).toBe('true')
    expect(rim.style.backgroundImage).toContain('data:image/png')
    expect(Number(rim.style.opacity)).toBeCloseTo(0.8)
    expect(rim.nextElementSibling!.classList.contains('wk-glass__content')).toBe(true)
  })

  it('`bezel="auto"` is three tenths of the shorter side; `bend` scales the reach', async () => {
    const auto = await renderGlass({ bezel: 'auto' })
    const bent = await renderGlass({ bezel: 'auto', bend: 0.5 })
    const sc = (el: HTMLElement) => Number(el.querySelector('feDisplacementMap')!.getAttribute('scale'))
    expect(sc(auto)).toBeCloseTo(60)
    expect(sc(bent)).toBeCloseTo(30)
  })

  it('`edge="magnify"`: the element itself filters at its own size, with no layer', async () => {
    const el = await renderGlass({ edge: 'magnify' })
    expect(el.classList.contains('wk-glass--layered')).toBe(false)
    expect(el.querySelector('.wk-glass__lens')).toBeNull()
    const filter = el.querySelector('filter')!
    expect(el.style.backdropFilter.replace(/"/g, '')).toBe(`url(#${filter.id})`)
    expect(filter.getAttribute('width')).toBe('200')
  })
})

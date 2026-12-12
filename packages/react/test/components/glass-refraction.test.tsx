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
  it('adhering (default): an oversized refraction layer inside a clipping lens, the element itself unfiltered', async () => {
    const el = await renderGlass({ refraction: 0.5, specular: 0.8 })
    expect(el.classList.contains('wk-glass--refraction')).toBe(true)
    expect(el.classList.contains('wk-glass--adhere')).toBe(true)
    expect(el.style.backdropFilter).toBe('none')
    const filter = el.querySelector('filter')!
    const layer = el.querySelector<HTMLElement>('.wk-glass__lens > .wk-glass__backdrop')!
    expect(layer.style.backdropFilter.replace(/"/g, '')).toBe(`url(#${filter.id})`)
    const pad = Number(layer.dataset.pad)
    expect(pad).toBeGreaterThan(0)
    expect(layer.style.inset).toBe(`${-pad}px`)
    expect(filter.getAttribute('width')).toBe(String(200 + 2 * pad))
    for (const img of el.querySelectorAll('feImage')) expect([img.getAttribute('x'), img.getAttribute('width')]).toEqual([String(pad), '200'])
    expect(layer.style.maskImage).toContain('data:image/svg+xml')
    expect(el.querySelector('feColorMatrix[result="glowMask"]')!.getAttribute('values')!.trim().split(/\s+/).slice(15).map(Number)).toEqual([1.6, 0, 0, 0, 0])
  })

  it('`edge="magnify"`: the element itself filters at its own size, with no layer', async () => {
    const el = await renderGlass({ edge: 'magnify' })
    expect(el.classList.contains('wk-glass--adhere')).toBe(false)
    expect(el.querySelector('.wk-glass__lens')).toBeNull()
    const filter = el.querySelector('filter')!
    expect(el.style.backdropFilter.replace(/"/g, '')).toBe(`url(#${filter.id})`)
    expect(filter.getAttribute('width')).toBe('200')
  })
})

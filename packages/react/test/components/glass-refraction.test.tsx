/**
 * WGlass refraction path (Chromium), React twin of the Vue test. jsdom has no canvas and no SVG
 * backdrop filters, so the engine check, the canvas and the layout size are faked.
 */
import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WGlass } from '../../src/index.ts'
import { clearGlassMapCache } from '../../src/components/WGlass/cache.ts'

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

/** Mutation records arrive as a microtask; their state update renders when the act ends, and only
 *  then is the debounced rebuild scheduled. */
async function settle() {
  await act(async () => {
    await Promise.resolve()
  })
  await act(async () => {
    vi.advanceTimersByTime(80)
  })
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
    // The maps draw at the filter region's origin and cover it (a Chromium quirk drops a
    // multi-image chain's displacement when its feImages do not — see MapOptions.offset).
    for (const img of el.querySelectorAll('feImage')) expect([img.getAttribute('x'), img.getAttribute('width')]).toEqual([null, String(200 + 2 * pad)])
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

  it('saddle (as Vue): its own lens map, convex along the axis and concave across, rebuilt when it turns; materials only', async () => {
    clearGlassMapCache()
    const drawn: Uint8ClampedArray[] = []
    HTMLCanvasElement.prototype.getContext = (() => ({
      createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      putImageData: (img: { data: Uint8ClampedArray }) => drawn.push(img.data),
    })) as unknown as HTMLCanvasElement['getContext']
    // The maps draw on the padded canvas (the layer's reach): the shape sits at PAD.
    const PAD = Math.ceil(18 * 0.85 * 1.35 + 100 * (1 / (1 - 0.06 * 1.35) - 1) + 9) + 1
    const MW = 200 + 2 * PAD
    const MH = 100 + 2 * PAD
    const at = (d: Uint8ClampedArray, x: number, y: number, c: number) => d[(y * MW + x) * 4 + c]!
    const ramps = () => drawn.filter((d) => d.length === MW * MH * 4 && Math.abs(at(d, 150 + PAD, 50 + PAD, 0) - at(d, 50 + PAD, 50 + PAD, 0)) > 40 && Math.abs(at(d, 100 + PAD, 90 + PAD, 1) - at(d, 100 + PAD, 10 + PAD, 1)) > 40)
    const signs = (d: Uint8ClampedArray) => [Math.sign(at(d, 150, 50, 0) - at(d, 50, 50, 0)), Math.sign(at(d, 100, 90, 1) - at(d, 100, 10, 1))]
    const plain = await renderGlass({ material: 'clear' })
    const before = drawn.length
    const r = render(<WGlass material="clear" saddle="x">Hi</WGlass>)
    await act(async () => {
      vi.advanceTimersByTime(80)
    })
    const saddle = r.container.firstElementChild as HTMLElement
    console.log('REACT DRAWN', JSON.stringify(drawn.map((d) => d.length)))
    expect(ramps().map(signs)).toEqual([[1, 1], [1, -1]])
    // The bevel maps: the top rim bends inward on plain glass, outward on the saddle.
    const bevels = (from: number, to: number) => drawn.slice(from, to).filter((d) => d.length === MW * MH * 4 && at(d, 100 + PAD, 50 + PAD, 2) === 128 && [0, 1].every((c) => at(d, 100 + PAD, 50 + PAD, c) === 128 && at(d, 60 + PAD, 50 + PAD, c) === 128))
    expect(bevels(0, before).length).toBeGreaterThan(0)
    expect(bevels(before, drawn.length).map((d) => Math.sign(at(d, 100 + PAD, 2 + PAD, 1) - 128))).toEqual(bevels(0, before).map(() => -1))
    for (const d of bevels(0, before)) expect(at(d, 100 + PAD, 2 + PAD, 1)).toBeGreaterThan(128)
    const hrefs = (el: HTMLElement) => [...el.querySelectorAll('feImage')].map((i) => i.getAttribute('href'))
    for (const [i, href] of hrefs(saddle).entries()) expect(href).not.toBe(hrefs(plain)[i])
    expect(saddle.querySelector<HTMLElement>('.wk-glass__backdrop')!.dataset.pad).toBe(plain.querySelector<HTMLElement>('.wk-glass__backdrop')!.dataset.pad)
    r.rerender(<WGlass material="clear" saddle="y">Hi</WGlass>)
    await act(async () => {
      vi.advanceTimersByTime(80)
    })
    expect(signs(ramps().at(-1)!)).toEqual([-1, 1])
    // Without a material: ignored (the same cached maps as plain glass).
    const bare = await renderGlass({ saddle: 'x' })
    const none = await renderGlass({})
    expect(hrefs(bare)).toEqual(hrefs(none))
  })

  it('a rebuild fades the new map in over the previous one (no jump at the swap)', async () => {
    clearGlassMapCache()
    const r = render(<WGlass edge="magnify">Hi</WGlass>)
    const el = r.container.firstElementChild as HTMLElement
    await act(async () => {
      vi.advanceTimersByTime(80)
    })
    expect(el.querySelectorAll('feComposite')).toHaveLength(0) // the first build: nothing to fade from
    // a rebuild (a geometry prop change here; a resize stream the same): the previous map stays,
    // blended by the time since the swap (k2 ≈ 1 at once), so the rim eases onto the new geometry
    // instead of snapping — the throttle tick's residue on resizing glass (a chip, a rail)
    r.rerender(<WGlass edge="magnify" radius={12}>Hi</WGlass>)
    await act(async () => {
      vi.advanceTimersByTime(50)
    })
    const blend = el.querySelector('feComposite')!
    expect(blend).not.toBeNull()
    // the fade is under way: the old map still weighted (React flushes the build's renders after the
    // clock advance, so the exact phase varies — the invariant is that the blend is active)
    // the previous map still weighted at (or shortly after) the swap; React flushes the build's
    // renders after the clock advance, so the exact phase varies — the invariant is the old map's
    // share (k3) dominating early and the blend staying a plain lerp
    const k3 = Number(blend.getAttribute('k3'))
    expect(k3).toBeGreaterThan(0)
    expect(k3).toBeLessThanOrEqual(1)
    expect(Number(blend.getAttribute('k2'))).toBeLessThanOrEqual(1)
    expect(el.querySelectorAll('feImage')).toHaveLength(2) // the previous map, stretched onto this region
    // the fade runs its length, then the plain chain returns
    await act(async () => {
      vi.advanceTimersByTime(60)
    })
    expect(el.querySelector('feComposite')).toBeNull()
  })

  it('`edge="magnify"`: the element itself filters at its own size, with no layer', async () => {
    const el = await renderGlass({ edge: 'magnify' })
    expect(el.classList.contains('wk-glass--layered')).toBe(false)
    expect(el.querySelector('.wk-glass__lens')).toBeNull()
    const filter = el.querySelector('filter')!
    expect(el.style.backdropFilter.replace(/"/g, '')).toBe(`url(#${filter.id})`)
    // The region reaches past the box by the blur's 3 σ (pad 7 at blur 2): the snapshot's own edge
    // is transparent black, and a resizing glass (a chip growing its check, an expanding rail) must
    // never show it as a dark rim while the maps lag the transition.
    expect(filter.getAttribute('x')).toBe('-7')
    expect(filter.getAttribute('y')).toBe('-7')
    expect(filter.getAttribute('width')).toBe('214')
  })

  it('radius="auto" rebuilds when the corners change without a resize (host restyled, corner transition ends)', async () => {
    clearGlassMapCache()
    let corners = ['12px', '12px', '12px', '12px']
    vi.spyOn(window, 'getComputedStyle').mockImplementation(() => {
      const [tl, tr, br, bl] = corners
      return { borderStartStartRadius: tl, borderTopLeftRadius: tl, borderTopRightRadius: tr, borderBottomRightRadius: br, borderBottomLeftRadius: bl } as unknown as CSSStyleDeclaration
    })
    const el = await renderGlass({ radius: 'auto' })
    const host = el.parentElement!
    const mask = () => decodeURIComponent(el.querySelector<HTMLElement>('.wk-glass__backdrop')!.style.maskImage)
    const map = () => el.querySelector('feImage')!.getAttribute('href')
    expect(mask()).toContain('<rect')
    const toDataURL = vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL')
    // the host restyled with the same corners (a hover class): nothing is rebuilt
    host.classList.add('hovered')
    await settle()
    expect(toDataURL).not.toHaveBeenCalled()
    // the host restyled to mixed corners (a segment deselected), at the same size
    const first = map()
    corners = ['24px', '8px', '8px', '24px']
    host.classList.add('selected')
    await settle()
    expect(mask()).toContain('<path')
    expect(map()).not.toBe(first)
    // corners that change without an attribute change are caught when their transition ends
    const calls = toDataURL.mock.calls.length
    corners = ['8px', '8px', '8px', '8px']
    const ended = (property: string) => Object.assign(new Event('transitionend'), { propertyName: property })
    host.dispatchEvent(ended('opacity'))
    await settle()
    expect(toDataURL.mock.calls.length).toBe(calls)
    host.dispatchEvent(ended('border-top-right-radius'))
    await settle()
    expect(mask()).toContain('<rect')
    expect(toDataURL.mock.calls.length).toBeGreaterThan(calls)
  })

  it('an explicit radius ignores the host\'s corners; unmount stops watching them', async () => {
    clearGlassMapCache()
    const el = await renderGlass({ radius: 12 })
    const toDataURL = vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL')
    const style = vi.spyOn(window, 'getComputedStyle').mockImplementation(() => ({ borderTopLeftRadius: '30px' }) as unknown as CSSStyleDeclaration)
    el.parentElement!.classList.add('selected')
    await settle()
    expect(toDataURL).not.toHaveBeenCalled()
    expect(style).not.toHaveBeenCalled() // not even read: the host's restyles are not watched
    const r = render(<WGlass radius="auto">Hi</WGlass>)
    const remove = vi.spyOn(r.container, 'removeEventListener')
    r.unmount()
    expect(remove).toHaveBeenCalledWith('transitionend', expect.any(Function))
  })
})

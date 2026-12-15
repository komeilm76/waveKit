/**
 * WGlass refraction path (Chromium). jsdom has no canvas and no SVG backdrop filters, so the engine
 * check, the canvas and ResizeObserver are faked; the physics itself is tested in core (glass.test.ts).
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import WGlass from '../../src/components/WGlass/WGlass.vue'
import WCard from '../../src/components/WCard/WCard.vue'
import { createWaveKit } from '../../src/plugin.ts'
import { clearGlassMapCache } from '../../src/components/WGlass/cache.ts'

const CHROME_UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const originalUA = navigator.userAgent
const originalGetContext = HTMLCanvasElement.prototype.getContext
const originalToDataURL = HTMLCanvasElement.prototype.toDataURL
const OriginalRO = globalThis.ResizeObserver

let roCallback: ResizeObserverCallback | null = null
const disconnect = vi.fn()
let rect = { width: 200, height: 100 }
const mounted: VueWrapper[] = []

function setUA(ua: string) {
  Object.defineProperty(navigator, 'userAgent', { value: ua, configurable: true })
}
function resize(w: number, h: number, withBorderBox = true) {
  const entry = {
    borderBoxSize: withBorderBox ? [{ inlineSize: w, blockSize: h }] : undefined,
    contentRect: { width: w, height: h },
  } as unknown as ResizeObserverEntry
  roCallback?.([entry], {} as ResizeObserver)
}

beforeEach(() => {
  clearGlassMapCache()
  vi.useFakeTimers({ shouldAdvanceTime: true })
  setUA(CHROME_UA)
  rect = { width: 200, height: 100 }
  // `rect` is the layout size. The on-screen box is drawn mid-transform (scale 0.3, as in a popover's
  // enter transition): the maps must be built at the layout size, which the transform scales anyway.
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(() => rect.width)
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(() => rect.height)
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    () => ({ width: rect.width * 0.3, height: rect.height * 0.3, x: 0, y: 0, top: 0, left: 0, right: rect.width * 0.3, bottom: rect.height * 0.3, toJSON() {} }) as DOMRect,
  )
  HTMLCanvasElement.prototype.getContext = (() => ({
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: () => {},
  })) as unknown as HTMLCanvasElement['getContext']
  let n = 0
  HTMLCanvasElement.prototype.toDataURL = function () {
    return `data:image/png;base64,map${++n}-${this.width}x${this.height}`
  }
  globalThis.ResizeObserver = class {
    constructor(cb: ResizeObserverCallback) {
      roCallback = cb
    }
    observe() {}
    unobserve() {}
    disconnect = disconnect
  } as unknown as typeof ResizeObserver
})
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  vi.restoreAllMocks()
  vi.useRealTimers()
  setUA(originalUA)
  HTMLCanvasElement.prototype.getContext = originalGetContext
  HTMLCanvasElement.prototype.toDataURL = originalToDataURL
  globalThis.ResizeObserver = OriginalRO
  roCallback = null
  disconnect.mockClear()
})

function mountGlass(props: Record<string, unknown> = {}) {
  const w = mount(WGlass, { props, slots: { default: 'Hi' }, attachTo: document.body })
  mounted.push(w)
  return w
}
const el = (w: VueWrapper) => w.element as HTMLElement

describe('WGlass refraction (Chromium)', () => {
  it('bevel (default): a refraction layer inside a clipping lens, larger by the blur’s reach; the element itself unfiltered', async () => {
    const w = mountGlass({ refraction: 0.5, specular: 0.5 })
    await nextTick()
    expect(w.classes()).toEqual(expect.arrayContaining(['wk-glass--refraction', 'wk-glass--layered', 'wk-glass--lit']))
    const filter = w.find('filter')
    expect(filter.exists()).toBe(true)
    // The element must not filter: it would be the layer's backdrop root, so the layer would see nothing.
    expect(el(w).style.backdropFilter).toBe('none')
    const lens = w.find('.wk-glass__lens')
    expect(lens.attributes('aria-hidden')).toBe('true')
    const layer = lens.find('.wk-glass__backdrop').element as HTMLElement
    expect(layer.style.backdropFilter.replace(/"/g, '')).toBe(`url(#${filter.attributes('id')})`)
    // The bevel samples inward only: the layer reaches past the glass by the blur's 3 σ alone.
    const pad = Math.ceil(3 * 2) + 1
    expect(layer.style.getPropertyValue('--_reach')).toBe(`${pad}px`)
    expect(layer.dataset.pad).toBe(String(pad))
    expect(filter.attributes('width')).toBe(String(200 + 2 * pad))
    expect(filter.attributes('height')).toBe(String(100 + 2 * pad))
    // The maps draw at the filter region's origin and cover it (a Chromium quirk drops a
    // multi-image chain's displacement when its feImages do not — see MapOptions.offset).
    for (const img of w.findAll('feImage')) {
      expect([img.attributes('x'), img.attributes('y'), img.attributes('width'), img.attributes('height')]).toEqual([undefined, undefined, String(200 + 2 * pad), String(100 + 2 * pad)])
    }
    // The outline is the layer's own mask too (a rounded overflow clip fails inside 3-D transforms).
    expect(layer.style.maskImage || layer.style.getPropertyValue('mask-image')).toContain('data:image/svg+xml')
    expect(layer.style.maskPosition || layer.style.getPropertyValue('mask-position')).toBe(`${pad}px ${pad}px`)
    expect(layer.style.maskSize || layer.style.getPropertyValue('mask-size')).toBe('200px 100px')
    // The system bevel reaches a whole band (`bezel`, 18) in at the edge: the filter scale is twice that.
    const scale = Number(w.find('feDisplacementMap').attributes('scale')) / 0.5
    expect(scale).toBeCloseTo(36)
    // `refraction` animates cheaply: only the scale changes; the layer does not move.
    await w.setProps({ refraction: 1 })
    expect(Number(w.find('feDisplacementMap').attributes('scale'))).toBeCloseTo(scale)
    expect(layer.style.getPropertyValue('--_reach')).toBe(`${pad}px`)
    // The filter ends in the system's saturation boost; no light is mixed into the backdrop itself.
    const last = filter.element.lastElementChild!
    expect([last.tagName, last.getAttribute('type'), last.getAttribute('values')]).toEqual(['feColorMatrix', 'saturate', '1.6'])
    expect(w.find('feComponentTransfer').exists()).toBe(false)
  })

  it('`bezel="auto"` is three tenths of the shorter side (at most 36 px); `bend` scales the reach', async () => {
    const auto = mountGlass({ bezel: 'auto' })
    const bent = mountGlass({ bezel: 'auto', bend: 0.5 })
    await nextTick()
    const sc = (w: VueWrapper) => Number(w.find('feDisplacementMap').attributes('scale'))
    expect(sc(auto)).toBeCloseTo(2 * 30) // 0.3 × 100
    expect(sc(bent)).toBeCloseTo(30)
    rect = { width: 400, height: 300 }
    const big = mountGlass({ bezel: 'auto' })
    await nextTick()
    expect(sc(big)).toBeCloseTo(2 * 36)
  })

  it('`edge="magnify"`: the element itself filters, at its own size, and no layer is added', async () => {
    const w = mountGlass({ edge: 'magnify', refraction: 0.5 })
    await nextTick()
    expect(w.classes()).toContain('wk-glass--refraction')
    expect(w.classes()).not.toContain('wk-glass--layered')
    expect(w.find('.wk-glass__lens').exists()).toBe(false)
    const filter = w.find('filter')
    expect(el(w).style.backdropFilter.replace(/"/g, '')).toBe(`url(#${filter.attributes('id')})`)
    // The region reaches past the box by the blur's 3 σ (pad 7 at blur 2): the snapshot's own edge
    // is transparent black, and a resizing glass (a chip growing its check, an expanding rail) must
    // never show it as a dark rim while the maps lag the transition.
    expect(filter.attributes('x')).toBe('-7')
    expect(filter.attributes('y')).toBe('-7')
    expect(filter.attributes('width')).toBe('214')
    expect(w.findAll('feImage').every((i) => i.attributes('x') === '-7' && i.attributes('y') === '-7' && i.attributes('width') === '214')).toBe(true)
    expect(w.findAll('feImage')[0]!.attributes('href')).toContain('214x114') // the maps draw at the padded size
    // The ray-traced profile and the system bevel are different curves: they never share maps.
    const bevel = mountGlass({ refraction: 0.5 })
    await nextTick()
    expect(bevel.findAll('feImage')[0]!.attributes('href')).not.toBe(w.findAll('feImage')[0]!.attributes('href'))
  })

  it('rim light: a white map painted over the wash (`.wk-glass__rim`), its opacity the `specular` strength', async () => {
    const w = mountGlass({ specular: 0.5 })
    await nextTick()
    const rim = w.find('.wk-glass__rim')
    expect(rim.attributes('aria-hidden')).toBe('true')
    const style = (rim.element as HTMLElement).style
    expect(style.backgroundImage).toMatch(/^url\("?data:image\/png;base64,map\d+-200x100"?\)$/)
    expect(Number(style.opacity)).toBeCloseTo(0.8) // specular × 1.6
    // It is not part of the filter, so it lights the fallback alike.
    expect(w.findAll('feImage').map((i) => i.attributes('href'))).not.toContain(style.backgroundImage.replace(/^url\("?|"?\)$/g, ''))
    expect(w.findAll('feImage')).toHaveLength(1)
    await w.setProps({ specular: 1 })
    expect((w.find('.wk-glass__rim').element as HTMLElement).style.opacity).toBe('1') // capped
    // Before the content, under it.
    const kids = [...el(w).children].map((c) => c.className.toString())
    expect(kids.indexOf('wk-glass__rim')).toBeLessThan(kids.indexOf('wk-glass__content'))
  })

  it('the rim light is drawn at the screen’s density (up to 2×), so the line stays crisp', async () => {
    const dpr = vi.spyOn(window, 'devicePixelRatio', 'get').mockReturnValue(3)
    const w = mountGlass()
    await nextTick()
    expect((w.find('.wk-glass__rim').element as HTMLElement).style.backgroundImage).toContain('400x200')
    dpr.mockRestore()
  })

  it('maps are drawn on a CPU canvas (a GPU one stalls toDataURL for hundreds of ms behind the compositor)', async () => {
    const seen: unknown[] = []
    const stub = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...a: unknown[]) {
      seen.push(a[1])
      return (stub as (...x: unknown[]) => unknown).apply(this, a)
    } as unknown as HTMLCanvasElement['getContext']
    mountGlass()
    await nextTick()
    expect(seen.length).toBeGreaterThan(0)
    expect(seen.every((o) => (o as { willReadFrequently?: boolean } | undefined)?.willReadFrequently === true)).toBe(true)
  })

  it('`dispersion`: one displacement per colour channel, each kept to its channel and summed back up', async () => {
    const w = mountGlass({ dispersion: 0.3, refraction: 0.5 })
    await nextTick()
    const images = w.findAll('feImage').map((i) => i.attributes('href'))
    expect(images).toHaveLength(3) // r, g, b maps (the rim light is a layer of its own)
    expect(new Set(images).size).toBe(3)
    const shifts = w.findAll('feDisplacementMap')
    expect(shifts.map((d) => d.attributes('in2'))).toEqual(['map-r', 'map-g', 'map-b'])
    expect(new Set(shifts.map((d) => d.attributes('scale'))).size).toBe(1) // one shared scale
    expect(w.findAll('feColorMatrix[type="matrix"]').map((m) => m.attributes('result')).slice(0, 3)).toEqual(['only-r', 'only-g', 'only-b'])
    const sums = w.findAll('feComposite').slice(0, 2)
    expect(sums.map((c) => [c.attributes('in'), c.attributes('in2'), c.attributes('result')])).toEqual([
      ['only-r', 'only-g', 'rg'],
      ['rg', 'only-b', 'refracted'],
    ])
    expect(w.find('feColorMatrix[type="saturate"]').attributes('in')).toBe('refracted')
    const scale = Number(shifts[0]!.attributes('scale'))
    await w.setProps({ refraction: 1 })
    expect(Number(w.findAll('feDisplacementMap')[0]!.attributes('scale'))).toBeCloseTo(scale * 2)
    await w.setProps({ dispersion: 0 })
    vi.advanceTimersByTime(80)
    await nextTick()
    expect(w.findAll('feDisplacementMap')).toHaveLength(1)
    vi.advanceTimersByTime(60) // the rebuild's fade runs out, then the plain chain returns
    await nextTick()
    expect(w.find('feDisplacementMap').attributes('in2')).toBe('map')
  })

  it('`feather`: a soft outline as a mask image at the layout size; 0 removes it', async () => {
    // Layered (bevel), it masks the refraction layer, placed over the glass's own box.
    const a = mountGlass({ feather: 0.6 })
    await nextTick()
    const layer = a.find('.wk-glass__backdrop').element as HTMLElement
    const pad = layer.dataset.pad
    expect(layer.style.maskImage || layer.style.getPropertyValue('mask-image')).toMatch(/^url\("?data:image\/png;base64,map\d+-200x100"?\)$/)
    expect(layer.style.maskPosition || layer.style.getPropertyValue('mask-position')).toBe(`${pad}px ${pad}px`)
    expect(el(a).style.maskImage || el(a).style.getPropertyValue('mask-image')).toBe('')
    // Magnifying, the element itself.
    const w = mountGlass({ feather: 0.6, edge: 'magnify' })
    await nextTick()
    const s = el(w).style
    expect(s.maskImage || s.getPropertyValue('mask-image')).toMatch(/^url\("?data:image\/png;base64,map\d+-200x100"?\)$/)
    expect(s.maskSize || s.getPropertyValue('mask-size')).toBe('100% 100%')
    await w.setProps({ feather: 0 })
    vi.advanceTimersByTime(80)
    await nextTick()
    expect(el(w).style.maskImage || el(w).style.getPropertyValue('mask-image')).toBe('')
  })

  it('`minScale` reaches the ray-traced profile (magnify): a harder rim (lower minScale) refracts further at the edge', async () => {
    const soft = mountGlass({ edge: 'magnify', minScale: 0.6 })
    const hard = mountGlass({ edge: 'magnify', minScale: 0.1 })
    await nextTick()
    const sc = (w: VueWrapper) => Number(w.find('feDisplacementMap').attributes('scale'))
    expect(sc(hard)).toBeGreaterThan(sc(soft))
  })

  it('rebuilds (debounced) when the element is resized, reading borderBoxSize or contentRect', async () => {
    const w = mountGlass({ edge: 'magnify' })
    await nextTick()
    resize(300, 120)
    resize(320, 140) // coalesced into one rebuild
    await nextTick()
    expect(w.find('filter').attributes('width')).toBe('214') // the region moves at the builds' cadence…
    const before = w.findAll('feImage')[0]!.attributes('href')
    expect(before).toContain('214x114') // …still the mount build's map before the debounce
    vi.advanceTimersByTime(80)
    await nextTick()
    // 80 ms after the mount build this is a resize stream (§32): a panel's map is built at half
    // size — the feImage stretches it over the region and the consumed scale compensates
    expect(w.findAll('feImage')[0]!.attributes('href')).toContain('167x77')
    expect(w.find('filter').attributes('width')).toBe('334') // the region catches up with the build
    resize(320, 140) // same size: no rebuild scheduled
    resize(240, 90, false)
    vi.advanceTimersByTime(80)
    await nextTick()
    expect(w.findAll('feImage')[0]!.attributes('href')).toContain('127x52')
    // the box goes quiet: the settle build restores the full-size map
    vi.advanceTimersByTime(400)
    await nextTick()
    expect(w.findAll('feImage')[0]!.attributes('href')).toContain('254x104')
  })

  it('a rebuild during a resize fades the new map in over the previous one (no jump at the swap)', async () => {
    const w = mountGlass({ edge: 'magnify' })
    await nextTick()
    expect(w.find('feComposite').exists()).toBe(false) // the first build: nothing to fade from
    resize(300, 120)
    vi.advanceTimersByTime(50) // the throttle's first tick builds at once (the mount build was the last)
    await nextTick()
    // the swap keeps the previous map: the filter blends it into the new one by the time since the
    // swap, so the rim eases onto the new geometry instead of snapping (the throttle tick's residue)
    const blend = w.find('feComposite')
    expect(blend.exists()).toBe(true)
    // the fade just started: the previous map rules (k3 weights it), the new one eases in
    expect(Number(blend.attributes('k2'))).toBeLessThan(0.1)
    expect(Number(blend.attributes('k3'))).toBeGreaterThan(0.9)
    const prevHref = w.findAll('feImage')[1]!.attributes('href')
    expect(prevHref).not.toBe(w.findAll('feImage')[0]!.attributes('href'))
    expect(w.findAll('feImage')[1]!.attributes('width')).toBe('314') // stretched onto the current region
    // the fade runs its length, then the plain chain returns
    vi.advanceTimersByTime(60)
    await nextTick()
    expect(w.find('feComposite').exists()).toBe(false)
  })

  it('a small glass streams reduced too: its map builds at half size mid-stream and the settle restores it', async () => {
    // A FAB extending under a rail morph streams an RO event per frame; its three dispersion maps
    // + encodes at full size stole ~13 ms a tick. Small glasses take the panels' reduced path.
    const w = mountGlass({ edge: 'magnify', dispersion: 0.3 })
    await nextTick()
    resize(180, 80) // 14400 px² — not a panel: before §38 this built full maps on every tick
    vi.advanceTimersByTime(50)
    await nextTick()
    const mid = w.findAll('feImage')[0]!.attributes('href') as string
    const dims = mid.match(/(\d+)x(\d+)/)!.slice(1).map(Number) as [number, number]
    // the settle build restores the full-size map
    vi.advanceTimersByTime(500)
    await nextTick()
    const full = w.findAll('feImage')[0]!.attributes('href') as string
    const fdims = full.match(/(\d+)x(\d+)/)!.slice(1).map(Number) as [number, number]
    expect(fdims[0]).toBeGreaterThan(Number(dims[0]))
    expect(Number(dims[0])).toBe(Math.round(fdims[0] / 2)) // exactly the half build
  })

  it('a rim swap fades the previous rim-light map out under the new one', async () => {
    const w = mountGlass()
    await nextTick()
    expect(w.findAll('.wk-glass__rim')).toHaveLength(1)
    resize(180, 80) // small enough not to read as a panel: the rim rebuilds (and swaps) mid-stream
    vi.advanceTimersByTime(80)
    await nextTick()
    // two stacked rim spans while the old glow fades out under the new one
    expect(w.findAll('.wk-glass__rim')).toHaveLength(2)
    const rims = w.findAll('.wk-glass__rim')
    expect((rims[1]!.element as HTMLElement).style.backgroundImage).not.toBe((rims[0]!.element as HTMLElement).style.backgroundImage)
    vi.advanceTimersByTime(60)
    await nextTick()
    expect(w.findAll('.wk-glass__rim')).toHaveLength(1)
  })

  it('mid-stream a panel keeps its rim light (it stretches with the box) until the settle build restores it', async () => {
    const w = mountGlass()
    await nextTick()
    const rim = (w.findAll('.wk-glass__rim')[0]!.element as HTMLElement).style.backgroundImage
    resize(400, 300) // a panel (> STREAM_AREA): builds mid-stream keep the previous rim
    vi.advanceTimersByTime(80)
    await nextTick()
    expect(w.findAll('.wk-glass__rim')).toHaveLength(1)
    expect((w.findAll('.wk-glass__rim')[0]!.element as HTMLElement).style.backgroundImage).toBe(rim)
    // the box goes quiet: the settle build rebuilds the rim at the new size (one span, no fade pair —
    // the stretch carried it through the morph)
    vi.advanceTimersByTime(400)
    await nextTick()
    expect(w.findAll('.wk-glass__rim')).toHaveLength(1)
    expect((w.findAll('.wk-glass__rim')[0]!.element as HTMLElement).style.backgroundImage).not.toBe(rim)
  })

  it('shape props rebuild the maps; `fallback` drops them (no stale data URLs kept)', async () => {
    const w = mountGlass()
    await nextTick()
    const first = w.findAll('feImage')[0]!.attributes('href')
    await w.setProps({ radius: 8 })
    vi.advanceTimersByTime(80)
    await nextTick()
    expect(w.findAll('feImage')[0]!.attributes('href')).not.toBe(first)
    expect(el(w).style.getPropertyValue('--wk-glass-radius')).toBe('8px')
    await w.setProps({ fallback: true })
    await nextTick()
    expect(w.classes()).not.toContain('wk-glass--refraction')
    expect(el(w).style.backdropFilter).toBe('')
    vi.advanceTimersByTime(80)
    await nextTick()
    expect(w.find('filter').exists()).toBe(false)
  })

  it('stays frosted when the surface is too small or there is no 2D canvas', async () => {
    rect = { width: 3, height: 100 }
    const tiny = mountGlass()
    await nextTick()
    expect(tiny.classes()).not.toContain('wk-glass--refraction')
    rect = { width: 200, height: 100 }
    HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext']
    const noCanvas = mountGlass()
    await nextTick()
    expect(noCanvas.classes()).not.toContain('wk-glass--refraction')
    expect(noCanvas.find('filter').exists()).toBe(false)
  })

  it('non-Chromium engines get the frosted fallback; unmount disconnects the observer and cancels a pending build', async () => {
    setUA('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15')
    const safari = mountGlass()
    await nextTick()
    expect(safari.classes()).not.toContain('wk-glass--refraction')
    setUA(CHROME_UA)
    const w = mountGlass()
    await nextTick()
    resize(500, 500)
    const build = vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL')
    w.unmount()
    mounted.splice(mounted.indexOf(w), 1)
    vi.advanceTimersByTime(100)
    expect(build).not.toHaveBeenCalled()
    expect(disconnect).toHaveBeenCalled()
  })
})

describe('WGlass map cache, radius="auto" and markup', () => {
  it('surfaces of the same geometry share their maps; a different size builds its own', async () => {
    const toDataURL = vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL')
    const a = mountGlass()
    await nextTick()
    const built = toDataURL.mock.calls.length
    expect(built).toBeGreaterThan(0)
    const b = mountGlass()
    await nextTick()
    expect(toDataURL.mock.calls.length).toBe(built) // nothing rebuilt
    expect(b.find('feImage').attributes('href')).toBe(a.find('feImage').attributes('href'))
    rect = { width: 120, height: 40 }
    mountGlass()
    await nextTick()
    expect(toDataURL.mock.calls.length).toBeGreaterThan(built)
  })

  it('a failed build (no 2D canvas) is not cached', async () => {
    HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext']
    const first = mountGlass()
    await nextTick()
    expect(first.classes()).not.toContain('wk-glass--refraction')
    HTMLCanvasElement.prototype.getContext = (() => ({
      createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      putImageData: () => {},
    })) as unknown as HTMLCanvasElement['getContext']
    const second = mountGlass()
    await nextTick()
    expect(second.classes()).toContain('wk-glass--refraction')
  })

  it('radius="auto" reads the computed corner radius (px or %) and sets no --wk-glass-radius', async () => {
    // All four physical corners, as an engine reports them (equal corners resolve to one radius).
    const corners = (r: string) => ({ borderStartStartRadius: r, borderTopLeftRadius: r, borderTopRightRadius: r, borderBottomRightRadius: r, borderBottomLeftRadius: r }) as unknown as CSSStyleDeclaration
    const style = vi.spyOn(window, 'getComputedStyle')
    style.mockImplementation(() => corners('12px'))
    const w = mountGlass({ radius: 'auto' })
    await nextTick()
    expect(el(w).style.getPropertyValue('--wk-glass-radius')).toBe('')
    expect(w.classes()).toContain('wk-glass--refraction')
    const toDataURL = vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL')
    // the same geometry with an explicit 12 px radius hits the cache: auto resolved to 12
    mountGlass({ radius: 12 })
    await nextTick()
    expect(toDataURL).not.toHaveBeenCalled()
    style.mockImplementation(() => corners('50%'))
    mountGlass({ radius: 'auto' })
    await nextTick()
    const before = toDataURL.mock.calls.length
    mountGlass({ radius: 50 }) // 50 % of min(200, 100) = 50 px
    await nextTick()
    expect(toDataURL.mock.calls.length).toBe(before)
  })

  it('radius="auto" rebuilds when the corners change without a resize (host restyled, corner transition ends)', async () => {
    let corners = ['12px', '12px', '12px', '12px']
    vi.spyOn(window, 'getComputedStyle').mockImplementation(() => {
      const [tl, tr, br, bl] = corners
      return { borderStartStartRadius: tl, borderTopLeftRadius: tl, borderTopRightRadius: tr, borderBottomRightRadius: br, borderBottomLeftRadius: bl } as unknown as CSSStyleDeclaration
    })
    const w = mountGlass({ radius: 'auto' })
    await nextTick()
    const host = el(w).parentElement!
    const mask = () => decodeURIComponent(w.find<HTMLElement>('.wk-glass__backdrop').element.style.maskImage)
    const map = () => w.findAll('feImage')[0]!.attributes('href')
    const settle = async () => {
      await Promise.resolve() // mutation records are delivered as a microtask
      vi.advanceTimersByTime(80)
      await nextTick()
    }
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
    const w = mountGlass({ radius: 12 })
    await nextTick()
    const host = el(w).parentElement!
    const toDataURL = vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL')
    const style = vi.spyOn(window, 'getComputedStyle').mockImplementation(() => ({ borderTopLeftRadius: '30px' }) as unknown as CSSStyleDeclaration)
    host.classList.add('selected')
    await Promise.resolve()
    vi.advanceTimersByTime(80)
    await nextTick()
    expect(toDataURL).not.toHaveBeenCalled()
    expect(style).not.toHaveBeenCalled() // not even read: the host's restyles are not watched
    const auto = mountGlass({ radius: 'auto' })
    await nextTick()
    const autoHost = el(auto).parentElement!
    const remove = vi.spyOn(autoHost, 'removeEventListener')
    auto.unmount()
    mounted.splice(mounted.indexOf(auto), 1)
    expect(remove).toHaveBeenCalledWith('transitionend', expect.any(Function))
  })

  it('wraps its content in a span when rendered as a phrasing element (a div cannot sit in a button)', () => {
    expect(mountGlass({ as: 'span' }).find('.wk-glass__content').element.tagName).toBe('SPAN')
    expect(mountGlass().find('.wk-glass__content').element.tagName).toBe('DIV')
  })
})

describe('glass CSS contract (bevel and rim light)', () => {
  const css = (name: string) => readFileSync(join(__dirname, '../../../core/src/styles/components', name), 'utf8').replace(/\s+/g, ' ')
  const glass = css('glass.css')
  const card = css('card.css')
  const styles = (name: string) => readFileSync(join(__dirname, '../../../core/src/styles', name), 'utf8').replace(/\s+/g, ' ')

  it('layered glass paints nothing under its lens; the shadow comes from ::after, above the refracting layer', () => {
    expect(glass).toContain('.wk-glass.wk-glass--layered { background-color: transparent; box-shadow: none; }')
    expect(glass).toMatch(/\.wk-glass\.wk-glass--layered::after \{[^}]*z-index: -1;[^}]*box-shadow: var\(--_drop\);/)
    // Larger than the lens by its reach on every side, less any shape the lens is cut to (the morph's insets).
    expect(glass).toMatch(/\.wk-glass__backdrop \{ position: absolute; inset: calc\(-1 \* \(var\(--_reach, 0px\) \+ var\(--_clip-t, 0px\)\)\)[^}]*background-color: var\(--_wash\); \}/)
    expect(glass).toMatch(/\.wk-glass__lens \{[^}]*overflow: hidden;[^}]*border-radius: inherit;/)
  })

  it('the rim light replaces the fallback’s inset hairlines; it covers the glass and ignores the pointer', () => {
    expect(glass).toContain('.wk-glass--lit { box-shadow: var(--_drop); }')
    expect(glass).toMatch(/\.wk-glass__rim \{[^}]*position: absolute;[^}]*inset: 0;[^}]*border-radius: inherit;[^}]*background-size: 100% 100%;[^}]*pointer-events: none;/)
    // More contrast drops every decorative layer (the rim light included).
    expect(styles('preferences.css')).toContain(':is(.wk-card__glare, .wk-glass__defs, .wk-glass__lens, .wk-glass__rim, .wk-glass__sheen, .wk-glass__grain) { display: none; }')
  })

  it('the clear tier (media, cards): a thin wash, light and dark, combinable with a thickness tier', () => {
    expect(glass).toContain('.wk-glass-layer--clear.wk-glass--light { --_wash: color-mix(in srgb, var(--wk-color-surface-container) var(--wk-glass-wash-clear), transparent); }')
    expect(glass).toContain('.wk-glass-layer--clear.wk-glass--dark { --_wash: var(--wk-glass-dark-clear); }')
  })

  it('no backdrop roots on glass hosts: the glass card glare blends normally; entrances never fill forwards', () => {
    // A child with a non-normal blend mode, or a forward-filled opacity animation, makes its parent a
    // backdrop root in Chromium: glass inside would then see nothing behind the card and stay crisp.
    expect(card).toMatch(/\.wk-card--glass > \.wk-card__glare \{[^}]*mix-blend-mode: normal;/)
    const motion = styles('motion.css')
    expect(motion).toMatch(/\.wk-animate \{[^}]*animation-fill-mode: backwards;/)
    expect(motion).toContain('.wk-animate:is(.wk-animate--fade-out, .wk-animate--fade-out-up, .wk-animate--fade-out-down, .wk-animate--scale-out, .wk-animate--zoom-out, .wk-animate--blur-out) { animation-fill-mode: both; }')
    expect(motion).toMatch(/\.wk-reveal--in \{[^}]*backwards;/)
    expect(motion).not.toMatch(/wk-fade-in-up\) [^;]*\bboth;/)
  })

  it('materials set the depth of the shadow: thin is shallower than the default, thick deeper', () => {
    expect(glass).toMatch(/\.wk-glass-layer--thin \{ --_drop: 0 4px 14px/)
    expect(glass).toMatch(/\.wk-glass-layer--thick \{ --_drop: 0 18px 44px/)
  })

  it('a glass card casts no shadow of its own (its glass would gather it in as a dark rim); its layer does', () => {
    expect(card).toMatch(/\.wk-card--glass \{[^}]*--_shadow: none;[^}]*--_shadow-hover: none;/)
    expect(card).toMatch(/\.wk-card--glass > \.wk-glass-layer \{ --_drop: /)
    expect(card).toMatch(/@media \(hover: hover\) \{[^@]*\.wk-card--glass\.wk-card--interactive:hover > \.wk-glass-layer \{ --_drop: /)
  })

  it('glass card media sit inset with concentric corners, so the rim runs unbroken; padding="none" stays edge to edge', () => {
    expect(card).toMatch(/\.wk-card--glass:not\(\.wk-card--pad-none\) > \.wk-card__media \{ margin: var\(--_inset\) var\(--_inset\) 0; border-radius: max\(0px, calc\(var\(--wk-card-radius, var\(--wk-radius-lg\)\) - var\(--_inset\)\)\);/)
    expect(card).toContain('.wk-card--glass.wk-card--horizontal:not(.wk-card--pad-none) > .wk-card__media { margin: var(--_inset); margin-inline-end: 0; }')
    expect(card).toContain('border-radius: var(--wk-card-radius, var(--wk-radius-lg));')
  })
})

describe('WGlass materials (named settings, morphing)', () => {
  const scaleOf = (w: VueWrapper, i: number) => Number(w.findAll('feDisplacementMap')[i]!.attributes('scale'))
  const opacity = (w: VueWrapper, cls: string) => Number((w.find(cls).element as HTMLElement).style.opacity)

  it('a material sets classes, a lens pass before the bevel, and the finish’s layers', async () => {
    const w = mountGlass({ material: 'regular' })
    await nextTick()
    expect(w.classes()).toEqual(
      expect.arrayContaining(['wk-glass--material', 'wk-glass--finish-glossy', 'wk-glass--curve-convex', 'wk-glass--depth-regular', 'wk-glass--clarity-regular', 'wk-glass--layered']),
    )
    const [lensImg, bevelImg] = w.findAll('feImage')
    expect(lensImg!.attributes('result')).toBe('lens')
    expect(bevelImg!.attributes('result')).toBe('map')
    const [lens, bevel] = w.findAll('feDisplacementMap')
    expect(lens!.attributes()).toMatchObject({ in: 'blurred', in2: 'lens', result: 'zoomed' })
    expect(bevel!.attributes()).toMatchObject({ in: 'zoomed', in2: 'map' })
    // Regular: medium frost (7 px), the system bevel (bend 1: scale 2 × 18), magnified 5 % about the
    // centre. The lens map spans the padded canvas, so its scale is the padded extent's (the glass's
    // zoom itself is unchanged: every point of the glass samples d/zoom from its centre).
    expect(w.find('feGaussianBlur').attributes('stdDeviation')).toBe('7')
    expect(scaleOf(w, 1)).toBeCloseTo(36)
    const mapPad = Math.ceil(18 * 0.85 * 1.35 + 100 * (1 / (1 - 0.06 * 1.35) - 1) + 3 * 7) + 1
    expect(scaleOf(w, 0)).toBeCloseTo((200 + 2 * mapPad) * (1 / 1.05 - 1))
    expect(w.find('feColorMatrix[type="saturate"]').attributes('values')).toBe('1.7')
    expect(el(w).style.getPropertyValue('--wk-glass-blur')).toBe('7px')
    // Glossy: full rim and sheen, no grain; the layers sit under the rim light, before the content.
    expect(opacity(w, '.wk-glass__rim')).toBe(1)
    expect(opacity(w, '.wk-glass__sheen')).toBe(1)
    expect(opacity(w, '.wk-glass__grain')).toBe(0)
    expect(w.find('.wk-glass__grain').attributes('style')).toContain('data:image/png')
    const kids = [...el(w).children].map((c) => c.className.toString())
    expect(kids.slice(-4)).toEqual(['wk-glass__sheen', 'wk-glass__grain', 'wk-glass__rim', 'wk-glass__content'])
  })

  it('concave reuses the convex map with a negative scale (no rebuild) and minifies; flat does neither', async () => {
    const convex = mountGlass({ material: { preset: 'regular', curvature: 'convex' } })
    const concave = mountGlass({ material: { preset: 'regular', curvature: 'concave' } })
    const flat = mountGlass({ material: { preset: 'regular', curvature: 'flat' } })
    await nextTick()
    expect(concave.findAll('feImage')[1]!.attributes('href')).toBe(convex.findAll('feImage')[1]!.attributes('href'))
    expect(scaleOf(concave, 1)).toBeCloseTo(-0.85 * 36)
    expect(scaleOf(concave, 0)).toBeGreaterThan(0) // minify: sample away from the centre
    expect([scaleOf(flat, 0), scaleOf(flat, 1)]).toEqual([0, 0])
    expect(concave.classes()).toContain('wk-glass--curve-concave')
  })

  it('saddle: its own lens and bevel maps (convex along the axis, concave across), rebuilt when it turns; materials only', async () => {
    const drawn: Uint8ClampedArray[] = []
    HTMLCanvasElement.prototype.getContext = (() => ({
      createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      putImageData: (img: { data: Uint8ClampedArray }) => drawn.push(img.data),
    })) as unknown as HTMLCanvasElement['getContext']
    const plain = mountGlass({ material: 'clear' })
    await nextTick()
    const before = drawn.length
    const saddle = mountGlass({ material: 'clear', saddle: 'x' })
    await nextTick()
    const PAD = Math.ceil(18 * 0.85 * 1.35 + 100 * (1 / (1 - 0.06 * 1.35) - 1) + 9) + 1
    const hrefs = (w: VueWrapper) => w.findAll('feImage').map((i) => i.attributes('href'))
    expect(hrefs(saddle)).toHaveLength(hrefs(plain).length)
    for (const [i, href] of hrefs(saddle).entries()) expect(href).not.toBe(hrefs(plain)[i]) // no map shared
    // The maps draw on the padded canvas (the layer's reach — the same PAD as the layer test
    // below): the shape sits at PAD, the margin is what the displaced sampling reads.
    const MW = 200 + 2 * PAD
    const MH = 100 + 2 * PAD
    // The lens map (a ramp along the middle row): R rises across the width as before, G now falls
    // down the height (minify across the bar); a plain lens map rises on both.
    const at = (d: Uint8ClampedArray, x: number, y: number, c: number) => d[(y * MW + x) * 4 + c]!
    const lenses = drawn.filter((d) => d.length === MW * MH * 4 && at(d, 150 + PAD, 50 + PAD, 0) - at(d, 50 + PAD, 50 + PAD, 0) > 40)
    expect(lenses.map((d) => Math.sign(at(d, 100 + PAD, 90 + PAD, 1) - at(d, 100 + PAD, 10 + PAD, 1)))).toEqual([1, -1])
    // The bevel maps (flat, neutral middle; every dispersion channel): the top rim bends inward (+y)
    // on plain glass, outward (−y) on the saddle; the round ends bend inward on both.
    const bevels = (from: number, to: number) => drawn.slice(from, to).filter((d) => d.length === MW * MH * 4 && at(d, 100 + PAD, 50 + PAD, 2) === 128 && [0, 1].every((c) => at(d, 100 + PAD, 50 + PAD, c) === 128 && at(d, 60 + PAD, 50 + PAD, c) === 128))
    expect(bevels(0, before).length).toBeGreaterThan(0)
    expect(bevels(before, drawn.length)).toHaveLength(bevels(0, before).length)
    for (const d of bevels(0, before)) expect(at(d, 100 + PAD, 2 + PAD, 1)).toBeGreaterThan(128)
    for (const d of bevels(before, drawn.length)) {
      expect(at(d, 100 + PAD, 2 + PAD, 1)).toBeLessThan(128)
      expect(at(d, 2 + PAD, 50 + PAD, 0)).toBeGreaterThan(128)
    }
    // Same geometry, the same layer: the concave axis's reach is inside a material's padding.
    expect(saddle.find('.wk-glass__backdrop').attributes('data-pad')).toBe(plain.find('.wk-glass__backdrop').attributes('data-pad'))
    // Turning it rebuilds; the scales are the material's (the bend lives in the maps).
    const scales = (w: VueWrapper) => w.findAll('feDisplacementMap').map((m) => m.attributes('scale'))
    expect(scales(saddle)).toEqual(scales(plain))
    await saddle.setProps({ saddle: 'y' })
    vi.advanceTimersByTime(80)
    await nextTick()
    expect(hrefs(saddle)[0]).not.toBe(hrefs(plain)[0])
    const last = drawn.filter((d) => d.length === (200 + 2 * PAD) * (100 + 2 * PAD) * 4 && at(d, 100 + PAD, 90 + PAD, 1) - at(d, 100 + PAD, 10 + PAD, 1) > 40).pop()!
    expect(at(last, 150 + PAD, 50 + PAD, 0)).toBeLessThan(at(last, 50 + PAD, 50 + PAD, 0)) // now concave across the width
    // Without a material there is no padding for the concave axis to reach into: ignored.
    const bare = mountGlass({ saddle: 'x' })
    const none = mountGlass({})
    await nextTick()
    expect(hrefs(bare).map((h) => h?.replace(/map\d+/, ''))).toEqual(hrefs(none).map((h) => h?.replace(/map\d+/, '')))
    expect(bare.findAll('feImage')[0]!.attributes('href')).toBe(none.findAll('feImage')[0]!.attributes('href')) // the same cached map
  })

  it('the layer reaches past the glass by the furthest a concave rim and a minifying lens may sample, plus the blur', async () => {
    const w = mountGlass({ material: 'clear' })
    await nextTick()
    // band 18 (min(bezel, …)) × 1.1475 + 100 × (1 / 0.919 − 1) + 3 × 3 px of blur.
    const pad = Math.ceil(18 * 0.85 * 1.35 + 100 * (1 / (1 - 0.06 * 1.35) - 1) + 9) + 1
    expect((w.find('.wk-glass__backdrop').element as HTMLElement).dataset.pad).toBe(String(pad))
    expect(w.find('filter').attributes('width')).toBe(String(200 + 2 * pad))
  })

  it('changing the material morphs: values pass through the way between, then land; the classes switch at once', async () => {
    const w = mountGlass({ material: 'clear' })
    await nextTick()
    const from = scaleOf(w, 1)
    await w.setProps({ material: { preset: 'clear', curvature: 'concave' } })
    expect(w.classes()).toContain('wk-glass--curve-concave')
    vi.advanceTimersByTime(48)
    await nextTick()
    const mid = scaleOf(w, 1)
    expect(mid).toBeLessThan(from)
    expect(mid).toBeGreaterThan(-0.85 * from)
    vi.advanceTimersByTime(800)
    await nextTick()
    expect(scaleOf(w, 1)).toBeCloseTo(-0.85 * from) // the same map, its scale mirrored and shortened
    // Finish: the sheen fades out while the grain fades in.
    await w.setProps({ material: { preset: 'clear', curvature: 'concave', finish: 'matte' } })
    vi.advanceTimersByTime(48)
    await nextTick()
    expect(opacity(w, '.wk-glass__sheen')).toBeGreaterThan(0)
    expect(opacity(w, '.wk-glass__sheen')).toBeLessThan(1)
    vi.advanceTimersByTime(800)
    await nextTick()
    expect([opacity(w, '.wk-glass__sheen'), opacity(w, '.wk-glass__grain'), opacity(w, '.wk-glass__rim')]).toEqual([0, 1, 0.4])
  })

  it('a re-render with an equal material (a new object literal) does not restart anything', async () => {
    const w = mountGlass({ material: { preset: 'clear' } })
    await nextTick()
    const raf = vi.spyOn(window, 'requestAnimationFrame')
    await w.setProps({ material: { preset: 'clear' } })
    expect(raf).not.toHaveBeenCalled()
  })

  it('energized deepens the lens and brightens the light, faster than a material change', async () => {
    const w = mountGlass({ material: 'satin' })
    await nextTick()
    const rest = scaleOf(w, 1)
    await w.setProps({ energized: true })
    vi.advanceTimersByTime(400)
    await nextTick()
    expect(scaleOf(w, 1)).toBeCloseTo(rest * 1.15)
    expect(opacity(w, '.wk-glass__rim')).toBeCloseTo(0.9)
  })

  it('a new dispersion rebuilds the maps: three channels after the lens', async () => {
    const w = mountGlass({ material: { preset: 'regular' } })
    await nextTick()
    expect(w.findAll('feImage')).toHaveLength(2)
    await w.setProps({ material: { preset: 'regular', dispersion: 'prism' } })
    vi.advanceTimersByTime(80)
    await nextTick()
    expect(w.findAll('feImage').map((i) => i.attributes('result'))).toEqual(['lens', 'map-r', 'map-g', 'map-b'])
    expect(w.findAll('feDisplacementMap').slice(1).every((d) => d.attributes('in') === 'zoomed')).toBe(true)
  })

  it('reduced motion applies a new material at once', async () => {
    const w = mount(WGlass, { props: { material: 'clear' }, slots: { default: 'Hi' }, attachTo: document.body, global: { plugins: [createWaveKit({ reducedMotion: 'always' })] } })
    mounted.push(w)
    await nextTick()
    await w.setProps({ material: 'frosted' })
    await nextTick()
    expect(w.find('feGaussianBlur').attributes('stdDeviation')).toBe('16')
  })

  it('without SVG backdrop filters the material still sets the frost, the light and the finish', async () => {
    setUA('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15')
    const w = mountGlass({ material: 'frosted' })
    await nextTick()
    expect(w.find('filter').exists()).toBe(false)
    expect(el(w).style.getPropertyValue('--wk-glass-blur')).toBe('16px')
    expect(opacity(w, '.wk-glass__grain')).toBe(1)
    expect(w.classes()).toEqual(expect.arrayContaining(['wk-glass--finish-matte', 'wk-glass--clarity-regular', 'wk-glass--depth-thin']))
  })
})

describe('WCard glassMaterial', () => {
  const card = (props: Record<string, unknown>) => {
    const w = mount(WCard, { props: { glass: true, ...props }, slots: { default: 'Body' }, attachTo: document.body })
    mounted.push(w)
    return w
  }

  it('a glass card defaults to the clear material; glassMaterial sets another', async () => {
    const w = card({})
    await nextTick()
    const layer = w.find('.wk-glass-layer')
    expect(layer.classes()).toEqual(expect.arrayContaining(['wk-glass--material', 'wk-glass--clarity-clear', 'wk-glass--depth-regular']))
    await w.setProps({ glassMaterial: { preset: 'crystal', curvature: 'concave' } })
    expect(w.find('.wk-glass-layer').classes()).toEqual(expect.arrayContaining(['wk-glass--curve-concave', 'wk-glass--depth-thick', 'wk-glass--finish-glossy']))
  })

  it('a live card energises its glass under a mouse and while pressed; a static card does not', async () => {
    const w = card({ interactive: true })
    const glass = () => w.findComponent(WGlass)
    expect(glass().props('energized')).toBe(false)
    await w.trigger('pointerenter', { pointerType: 'mouse' })
    expect(glass().props('energized')).toBe(true)
    await w.trigger('pointerleave')
    expect(glass().props('energized')).toBe(false)
    await w.trigger('pointerenter', { pointerType: 'touch' })
    expect(glass().props('energized')).toBe(false) // touch: no hover
    await w.trigger('pointerdown', { isPrimary: true, pointerType: 'touch' })
    expect(glass().props('energized')).toBe(true)
    const still = card({})
    await still.trigger('pointerenter', { pointerType: 'mouse' })
    expect(still.findComponent(WGlass).props('energized')).toBe(false)
  })
})

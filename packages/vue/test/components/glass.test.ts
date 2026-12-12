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
  it('adhering (default): an oversized refraction layer inside a clipping lens, the element itself unfiltered', async () => {
    const w = mountGlass({ refraction: 0.5, specular: 0.8 })
    await nextTick()
    expect(w.classes()).toEqual(expect.arrayContaining(['wk-glass--refraction', 'wk-glass--adhere']))
    const filter = w.find('filter')
    expect(filter.exists()).toBe(true)
    // The element must not filter: it would be the layer's backdrop root, so the layer would see nothing.
    expect(el(w).style.backdropFilter).toBe('none')
    const lens = w.find('.wk-glass__lens')
    expect(lens.attributes('aria-hidden')).toBe('true')
    const layer = lens.find('.wk-glass__backdrop').element as HTMLElement
    expect(layer.style.backdropFilter.replace(/"/g, '')).toBe(`url(#${filter.attributes('id')})`)
    // It reaches past the glass by the refraction at its strongest (1.5 × the half scale) plus 3 σ of blur.
    const scale = Number(w.find('feDisplacementMap').attributes('scale')) / 0.5
    const pad = Math.ceil(scale * 0.75 + 3 * 2) + 1
    expect(layer.style.inset).toBe(`${-pad}px`)
    expect(layer.dataset.pad).toBe(String(pad))
    expect(filter.attributes('width')).toBe(String(200 + 2 * pad))
    expect(filter.attributes('height')).toBe(String(100 + 2 * pad))
    // The maps cover the glass's own box, at the layer's offset.
    for (const img of w.findAll('feImage')) {
      expect([img.attributes('x'), img.attributes('y'), img.attributes('width'), img.attributes('height')]).toEqual([String(pad), String(pad), '200', '100'])
    }
    // The outline is the layer's own mask too (a rounded overflow clip fails inside 3-D transforms).
    expect(layer.style.maskImage || layer.style.getPropertyValue('mask-image')).toContain('data:image/svg+xml')
    expect(layer.style.maskPosition || layer.style.getPropertyValue('mask-position')).toBe(`${pad}px ${pad}px`)
    expect(layer.style.maskSize || layer.style.getPropertyValue('mask-size')).toBe('200px 100px')
    // `refraction` animates cheaply: only the scale changes; the layer does not move.
    await w.setProps({ refraction: 1 })
    expect(Number(w.find('feDisplacementMap').attributes('scale'))).toBeCloseTo(scale)
    expect(layer.style.inset).toBe(`${-pad}px`)
  })

  it('`edge="magnify"`: the element itself filters, at its own size, and no layer is added', async () => {
    const w = mountGlass({ edge: 'magnify', refraction: 0.5 })
    await nextTick()
    expect(w.classes()).toContain('wk-glass--refraction')
    expect(w.classes()).not.toContain('wk-glass--adhere')
    expect(w.find('.wk-glass__lens').exists()).toBe(false)
    const filter = w.find('filter')
    expect(el(w).style.backdropFilter.replace(/"/g, '')).toBe(`url(#${filter.attributes('id')})`)
    expect(filter.attributes('width')).toBe('200')
    expect(w.findAll('feImage').every((i) => i.attributes('x') === '0')).toBe(true)
    // Magnifying and adhering glass sample opposite ways, so they never share maps.
    const adhering = mountGlass({ refraction: 0.5 })
    await nextTick()
    expect(adhering.findAll('feImage')[0]!.attributes('href')).not.toBe(w.findAll('feImage')[0]!.attributes('href'))
  })

  it('rim light: one map lifts the backdrop toward white (glow, R) and adds a white hairline (G), scaled by `specular`', async () => {
    const w = mountGlass({ specular: 0.8 })
    await nextTick()
    const [disp, light] = w.findAll('feImage').map((i) => i.attributes('href'))
    expect(disp).toMatch(/^data:image\/png/)
    expect(light).toMatch(/^data:image\/png/)
    expect(disp).not.toBe(light)
    const matrix = (result: string) => w.find(`feColorMatrix[result="${result}"]`).attributes('values')!.trim().split(/\s+/).map(Number)
    expect(matrix('glowMask').slice(15)).toEqual([1.6, 0, 0, 0, 0]) // alpha = R × specular × 2
    expect(matrix('line').slice(15)).toEqual([0, expect.closeTo(1.36, 5), 0, 0, 0]) // alpha = G × specular × 1.7
    expect(matrix('line').slice(0, 15).filter((v, i) => i % 5 === 4)).toEqual([1, 1, 1]) // white
    // The glow is the refracted backdrop itself, lifted: it takes the colour of what is behind the rim.
    expect(w.find('feComponentTransfer').attributes('in')).toBe('vivid')
    expect(w.find('feComposite[result="glow"]').attributes()).toMatchObject({ in: 'lifted', in2: 'glowMask', operator: 'in' })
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
    expect(images).toHaveLength(4) // r, g, b maps + rim light
    expect(new Set(images).size).toBe(4)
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
    expect(w.find('feDisplacementMap').attributes('in2')).toBe('map')
  })

  it('`feather`: a soft outline as a mask image at the layout size; 0 removes it', async () => {
    // Adhering, it masks the refraction layer, placed over the glass's own box.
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

  it('`minScale` reaches the profile: a harder rim (lower minScale) refracts further at the edge', async () => {
    const soft = mountGlass({ minScale: 0.6 })
    const hard = mountGlass({ minScale: 0.1 })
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
    expect(w.find('filter').attributes('width')).toBe('320') // size applies immediately…
    const before = w.findAll('feImage')[0]!.attributes('href')
    expect(before).toContain('200x100') // …the maps catch up after the debounce
    vi.advanceTimersByTime(80)
    await nextTick()
    expect(w.findAll('feImage')[0]!.attributes('href')).toContain('320x140')
    resize(320, 140) // same size: no rebuild scheduled
    resize(240, 90, false)
    vi.advanceTimersByTime(80)
    await nextTick()
    expect(w.findAll('feImage')[0]!.attributes('href')).toContain('240x90')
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
    const style = vi.spyOn(window, 'getComputedStyle')
    style.mockImplementation(() => ({ borderStartStartRadius: '12px', borderTopLeftRadius: '12px' }) as unknown as CSSStyleDeclaration)
    const w = mountGlass({ radius: 'auto' })
    await nextTick()
    expect(el(w).style.getPropertyValue('--wk-glass-radius')).toBe('')
    expect(w.classes()).toContain('wk-glass--refraction')
    const toDataURL = vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL')
    // the same geometry with an explicit 12 px radius hits the cache: auto resolved to 12
    mountGlass({ radius: 12 })
    await nextTick()
    expect(toDataURL).not.toHaveBeenCalled()
    style.mockImplementation(() => ({ borderStartStartRadius: '50%', borderTopLeftRadius: '50%' }) as unknown as CSSStyleDeclaration)
    mountGlass({ radius: 'auto' })
    await nextTick()
    const before = toDataURL.mock.calls.length
    mountGlass({ radius: 50 }) // 50 % of min(200, 100) = 50 px
    await nextTick()
    expect(toDataURL.mock.calls.length).toBe(before)
  })

  it('wraps its content in a span when rendered as a phrasing element (a div cannot sit in a button)', () => {
    expect(mountGlass({ as: 'span' }).find('.wk-glass__content').element.tagName).toBe('SPAN')
    expect(mountGlass().find('.wk-glass__content').element.tagName).toBe('DIV')
  })
})

describe('glass CSS contract (edge adhesion)', () => {
  const css = (name: string) => readFileSync(join(__dirname, '../../../core/src/styles/components', name), 'utf8').replace(/\s+/g, ' ')
  const glass = css('glass.css')
  const card = css('card.css')

  it('adhering glass paints nothing under its lens; the shadow comes from ::after, above the refracting layer', () => {
    expect(glass).toContain('.wk-glass.wk-glass--adhere { background-color: transparent; box-shadow: none; }')
    expect(glass).toMatch(/\.wk-glass\.wk-glass--adhere::after \{[^}]*z-index: -1;[^}]*box-shadow: var\(--_drop\);/)
    expect(glass).toContain('.wk-glass__backdrop { position: absolute; background-color: var(--_wash); }')
    expect(glass).toMatch(/\.wk-glass__lens \{[^}]*overflow: hidden;[^}]*border-radius: inherit;/)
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

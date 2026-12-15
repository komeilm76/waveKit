import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { createSSRApp, h, nextTick } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { WAvatar, WImg } from '../../src/index.ts'

const SRC = 'https://example.test/photo.jpg'
const img = (w: ReturnType<typeof mount>) => w.find('img.wk-img__img').element as HTMLImageElement
/** What a browser reports for an image that has already finished (load fired before we listened). */
function finished(el: HTMLImageElement, naturalWidth: number, decode?: () => Promise<void>) {
  Object.defineProperty(el, 'complete', { value: true, configurable: true })
  Object.defineProperty(el, 'naturalWidth', { value: naturalWidth, configurable: true })
  if (decode) Object.defineProperty(el, 'decode', { value: decode, configurable: true })
}
/** jsdom serialises `aspect-ratio` as "w / h"; NaN when unset. */
const ar = (el: Element) => {
  const v = (el as HTMLElement).style.aspectRatio
  if (!v) return NaN
  const [a, b = '1'] = v.split('/')
  return Number(a) / Number(b)
}
function transitionEnd(el: Element, propertyName = 'opacity') {
  const e = new Event('transitionend')
  Object.defineProperty(e, 'propertyName', { value: propertyName })
  el.dispatchEvent(e)
}

describe('WImg', () => {
  it('renders a lazy, async-decoded <img> with its alt, srcset and sizes; the box is reserved by the ratio', async () => {
    const w = mount(WImg, { props: { src: SRC, alt: 'A bay at dusk', srcset: `${SRC} 1x, x2.jpg 2x`, sizes: '50vw', aspectRatio: '16/9' } })
    await nextTick() // classes reflect the status once mounted (server markup has none)
    const el = img(w)
    expect(el.getAttribute('src')).toBe(SRC)
    expect(el.getAttribute('alt')).toBe('A bay at dusk')
    expect(el.getAttribute('srcset')).toBe(`${SRC} 1x, x2.jpg 2x`)
    expect(el.getAttribute('sizes')).toBe('50vw')
    expect(el.getAttribute('loading')).toBe('lazy')
    expect(el.getAttribute('decoding')).toBe('async')
    expect(w.classes()).toEqual(expect.arrayContaining(['wk-img', 'wk-img--loading', 'wk-img--fill', 'wk-img--fit-cover']))
    expect(ar(w.element)).toBeCloseTo(16 / 9, 4)
  })

  it('alt="" (decorative) is kept as an empty attribute, not dropped', () => {
    const w = mount(WImg, { props: { src: SRC, alt: '' } })
    expect(img(w).hasAttribute('alt')).toBe(true)
    expect(img(w).getAttribute('alt')).toBe('')
  })

  it('load: emits, then keeps what was underneath until the fade has ended', async () => {
    const w = mount(WImg, { props: { src: SRC, alt: 'x', aspectRatio: 1, lazySrc: 'thumb.jpg' }, slots: { placeholder: '<i class="ph">…</i>' } })
    expect(w.find('.wk-img__lazy').exists()).toBe(true)
    expect(w.find('.ph').exists()).toBe(true)
    await w.find('img.wk-img__img').trigger('load')
    expect(w.emitted('load')).toHaveLength(1)
    expect(w.classes()).toContain('wk-img--loaded')
    expect(w.classes()).toContain('wk-img--revealing')
    expect(w.find('.wk-img__lazy').exists()).toBe(true)
    expect(w.find('.ph').exists()).toBe(true)
    transitionEnd(w.find('.wk-img__lazy').element, 'opacity') // another element's transition: ignored
    transitionEnd(img(w), 'transform') // another property: ignored
    await nextTick()
    expect(w.classes()).toContain('wk-img--revealing')
    transitionEnd(img(w))
    await nextTick()
    expect(w.classes()).not.toContain('wk-img--revealing')
    expect(w.find('.wk-img__lazy').exists()).toBe(false)
    expect(w.find('.ph').exists()).toBe(false)
  })

  it('a cancelled fade (e.g. the image is hidden mid-way) also ends the reveal', async () => {
    const w = mount(WImg, { props: { src: SRC, alt: 'x', aspectRatio: 1 } })
    await w.find('img.wk-img__img').trigger('load')
    const e = new Event('transitioncancel')
    Object.defineProperty(e, 'propertyName', { value: 'opacity' })
    img(w).dispatchEvent(e)
    await nextTick()
    expect(w.classes()).not.toContain('wk-img--revealing')
  })

  it('transition=false: no fade and nothing lingers', async () => {
    const w = mount(WImg, { props: { src: SRC, alt: 'x', aspectRatio: 1, lazySrc: 't.jpg', transition: false } })
    expect(w.classes()).toContain('wk-img--instant')
    await w.find('img.wk-img__img').trigger('load')
    expect(w.classes()).not.toContain('wk-img--revealing')
    expect(w.find('.wk-img__lazy').exists()).toBe(false)
  })

  it('error: emits, shows the default glyph (or the error slot); alt stays on the <img>', async () => {
    const w = mount(WImg, { props: { src: SRC, alt: 'Team photo', aspectRatio: 1, lazySrc: 't.jpg' } })
    await w.find('img.wk-img__img').trigger('error')
    expect(w.emitted('error')).toHaveLength(1)
    expect(w.classes()).toContain('wk-img--error')
    expect(w.find('.wk-img__error svg').attributes('aria-hidden')).toBe('true')
    expect(w.find('.wk-img__lazy').exists()).toBe(false)
    expect(img(w).getAttribute('alt')).toBe('Team photo')
    // a late load event for the failed request cannot flip it back
    await w.find('img.wk-img__img').trigger('load')
    expect(w.classes()).toContain('wk-img--error')

    const custom = mount(WImg, { props: { src: SRC, alt: 'x' }, slots: { error: '<b class="gone">Unavailable</b>' } })
    await custom.find('img.wk-img__img').trigger('error')
    expect(custom.find('.gone').exists()).toBe(true)
    expect(custom.find('.wk-img__error svg').exists()).toBe(false)
  })

  it('no source yet: idle, no <img>, the placeholder shows; a source arriving starts loading', async () => {
    const w = mount(WImg, { props: { alt: 'x', aspectRatio: 1 }, slots: { placeholder: '<i class="ph" />' } })
    await nextTick() // classes reflect the status once mounted (server markup has none)
    expect(w.classes()).toContain('wk-img--idle')
    expect(w.find('img').exists()).toBe(false)
    expect(w.find('.ph').exists()).toBe(true)
    await w.setProps({ src: SRC })
    expect(w.classes()).toContain('wk-img--loading')
    expect(w.find('img.wk-img__img').exists()).toBe(true)
  })

  it('a new source resets the status and any reveal in progress', async () => {
    const w = mount(WImg, { props: { src: SRC, alt: 'x', aspectRatio: 1 } })
    await w.find('img.wk-img__img').trigger('load')
    expect(w.classes()).toContain('wk-img--revealing')
    await w.setProps({ src: 'other.jpg' })
    expect(w.classes()).toContain('wk-img--loading')
    expect(w.classes()).not.toContain('wk-img--revealing')
    await w.setProps({ src: 'other.jpg', srcset: 'other@2x.jpg 2x' }) // srcset is part of the source
    expect(w.classes()).toContain('wk-img--loading')
  })

  it('a new source that is already cached is picked up even if its load event was missed', async () => {
    const w = mount(WImg, { props: { src: SRC, alt: 'x', aspectRatio: 1 } })
    await w.setProps({ src: 'cached.jpg' })
    finished(img(w), 640)
    await nextTick()
    await nextTick()
    expect(w.classes()).toContain('wk-img--loaded')
  })

  describe('box shape', () => {
    const style = (props: Record<string, unknown>) => {
      const w = mount(WImg, { props: { src: SRC, alt: 'x', ...props } })
      return { w, s: (w.element as HTMLElement).style, fill: w.classes().includes('wk-img--fill') }
    }
    it('aspectRatio accepts 16/9, "16:9", "1.5" and 1.5; nonsense is ignored', () => {
      expect(ar(style({ aspectRatio: '16:9' }).w.element)).toBeCloseTo(16 / 9, 4)
      expect(ar(style({ aspectRatio: '1.5' }).w.element)).toBe(1.5)
      expect(ar(style({ aspectRatio: 1.5 }).w.element)).toBe(1.5)
      const bad = style({ aspectRatio: 'wide' })
      expect(bad.s.aspectRatio).toBe('')
      expect(bad.fill).toBe(false)
    })
    it('numeric width and height reserve their ratio; lengths in px or CSS units', () => {
      const a = style({ width: 320, height: 180 })
      expect(a.s.inlineSize).toBe('320px')
      expect(a.s.blockSize).toBe('180px')
      expect(ar(a.w.element)).toBeCloseTo(16 / 9, 4)
      const b = style({ width: '50%' })
      expect(b.s.inlineSize).toBe('50%')
      expect(b.s.aspectRatio).toBe('')
      expect(b.fill).toBe(false) // in flow: the image keeps its own proportions
      expect(style({ height: '12rem' }).fill).toBe(true) // a set height is a set shape
    })
    it('the lazy preview lends its proportions until the image arrives, then the image keeps its own', async () => {
      const { w } = style({ lazySrc: 't.jpg' })
      expect(w.classes()).not.toContain('wk-img--fill')
      const lazy = w.find('.wk-img__lazy').element as HTMLImageElement
      Object.defineProperty(lazy, 'naturalWidth', { value: 16 })
      Object.defineProperty(lazy, 'naturalHeight', { value: 9 })
      await w.find('.wk-img__lazy').trigger('load')
      expect(ar(w.element)).toBeCloseTo(16 / 9, 4)
      expect(w.classes()).toContain('wk-img--fill')
      await w.find('img.wk-img__img').trigger('load')
      expect((w.element as HTMLElement).style.aspectRatio).toBe('')
      expect(w.classes()).not.toContain('wk-img--fill')
    })
    it('fit, position and rounded', () => {
      const { w, s } = style({ aspectRatio: 1, fit: 'contain', position: 'top', rounded: 'xl' })
      expect(w.classes()).toEqual(expect.arrayContaining(['wk-img--fit-contain', 'wk-img--rounded-xl']))
      expect(s.getPropertyValue('--_position')).toBe('top')
      expect(style({}).w.classes().some((c) => c.startsWith('wk-img--rounded'))).toBe(false)
    })
  })

  it('sources render a <picture>, with the <img> as its fallback', () => {
    const w = mount(WImg, { props: { src: SRC, alt: 'x', sources: [{ srcset: 'a.avif', type: 'image/avif' }, { srcset: 'wide.jpg', media: '(min-width: 600px)', sizes: '100vw' }] } })
    const pic = w.find('picture.wk-img__picture')
    const sources = pic.findAll('source')
    expect(sources.map((s) => [s.attributes('srcset'), s.attributes('type'), s.attributes('media'), s.attributes('sizes')])).toEqual([
      ['a.avif', 'image/avif', undefined, undefined],
      ['wide.jpg', undefined, '(min-width: 600px)', '100vw'],
    ])
    expect(pic.find('img.wk-img__img').exists()).toBe(true)
  })

  it('a sources-only picture loads (no src needed)', async () => {
    const w = mount(WImg, { props: { alt: 'x', sources: [{ srcset: 'a.webp', type: 'image/webp' }] } })
    await nextTick() // classes reflect the status once mounted (server markup has none)
    expect(w.classes()).toContain('wk-img--loading')
    expect(w.find('picture img').exists()).toBe(true)
  })

  it('gradient: shorthand stops become a linear-gradient; a full gradient passes through', () => {
    const a = mount(WImg, { props: { src: SRC, alt: '', gradient: 'to top, black, transparent' } })
    expect((a.find('.wk-img__gradient').element as HTMLElement).style.backgroundImage).toBe('linear-gradient(to top, black, transparent)')
    expect(a.find('.wk-img__gradient').attributes('aria-hidden')).toBe('true')
    const b = mount(WImg, { props: { src: SRC, alt: '', gradient: 'radial-gradient(circle, red, blue)' } })
    expect((b.find('.wk-img__gradient').element as HTMLElement).style.backgroundImage).toBe('radial-gradient(circle, red, blue)')
  })

  it('default slot overlays content and receives the status', async () => {
    const w = mount(WImg, { props: { src: SRC, alt: 'x' }, slots: { default: '<template #default="{ status }"><p class="cap">{{ status }}</p></template>' } })
    expect(w.find('.wk-img__content .cap').text()).toBe('loading')
    await w.find('img.wk-img__img').trigger('load')
    expect(w.find('.cap').text()).toBe('loaded')
  })

  it('class, style and listeners go to the box; other attributes to the <img>', async () => {
    const onClick = vi.fn()
    const w = mount(WImg, { props: { src: SRC, alt: 'x' }, attrs: { class: 'hero', style: 'max-width: 10px', onClick, crossorigin: 'anonymous', fetchpriority: 'high', 'data-test': 'pic' } })
    expect(w.classes()).toContain('hero')
    expect((w.element as HTMLElement).style.maxWidth).toBe('10px')
    expect(img(w).getAttribute('crossorigin')).toBe('anonymous')
    expect(img(w).getAttribute('fetchpriority')).toBe('high')
    expect(img(w).dataset.test).toBe('pic')
    expect(w.element.hasAttribute('crossorigin')).toBe(false)
    await w.trigger('click')
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('loading="eager" for above-the-fold images', () => {
    expect(img(mount(WImg, { props: { src: SRC, alt: 'x', loading: 'eager' } })).getAttribute('loading')).toBe('eager')
  })

  it('exposes its status', async () => {
    const w = mount(WImg, { props: { src: SRC, alt: 'x' } })
    expect((w.vm as unknown as { status: string }).status).toBe('loading')
  })
})

describe('server rendering and hydration', () => {
  it('server markup carries no hidden-until-JS state, so the image paints progressively', async () => {
    const html = await renderToString(createSSRApp({ render: () => h(WImg, { src: SRC, alt: 'x', aspectRatio: 1 }) }))
    expect(html).toContain('wk-img--ssr')
    expect(html).not.toMatch(/wk-img--(loading|idle)/)
    expect(html).toContain(`src="${SRC}"`)
  })

  async function hydrate(render: () => ReturnType<typeof h>, before: (root: HTMLElement) => void) {
    const html = await renderToString(createSSRApp({ render }))
    const root = document.body.appendChild(document.createElement('div'))
    root.innerHTML = html
    before(root)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const app = createSSRApp({ render })
    app.mount(root)
    await nextTick()
    const mismatches = [...warn.mock.calls, ...error.mock.calls].filter((c) => /hydrat|mismatch/i.test(String(c[0])))
    warn.mockRestore()
    error.mockRestore()
    return { root, app, mismatches }
  }

  it('an image that finished before hydration is shown at once, without a second fade', async () => {
    const { root, app, mismatches } = await hydrate(
      () => h(WImg, { src: SRC, alt: 'x', aspectRatio: 1 }),
      (r) => finished(r.querySelector('img')!, 800),
    )
    const box = root.querySelector('.wk-img')!
    expect(mismatches).toEqual([])
    expect(box.classList.contains('wk-img--loaded')).toBe(true)
    expect(box.classList.contains('wk-img--instant')).toBe(true)
    expect(box.classList.contains('wk-img--revealing')).toBe(false)
    app.unmount()
    root.remove()
  })

  it('an image that failed before hydration shows the error state (decode() tells broken from size-less SVG)', async () => {
    const { root, app } = await hydrate(
      () => h(WImg, { src: SRC, alt: 'x', aspectRatio: 1 }),
      (r) => finished(r.querySelector('img')!, 0, () => Promise.reject(new DOMException('broken', 'EncodingError'))),
    )
    await Promise.resolve()
    await nextTick()
    expect(root.querySelector('.wk-img')!.classList.contains('wk-img--error')).toBe(true)
    app.unmount()
    root.remove()
  })

  it('a still-downloading image waits for its events and then fades in', async () => {
    const { root, app } = await hydrate(() => h(WImg, { src: SRC, alt: 'x', aspectRatio: 1 }), () => {})
    const box = root.querySelector('.wk-img')!
    expect(box.classList.contains('wk-img--loading')).toBe(true)
    root.querySelector('img')!.dispatchEvent(new Event('load'))
    await nextTick()
    expect(box.classList.contains('wk-img--loaded')).toBe(true)
    expect(box.classList.contains('wk-img--revealing')).toBe(true)
    app.unmount()
    root.remove()
  })

  it('WAvatar: linked avatars use the shared routing contract (router link, else <a href>)', () => {
    const a = mount(WAvatar, { props: { name: 'Ada Lovelace', to: '/profile' } }).find('.wk-avatar')
    expect(a.element.tagName).toBe('A')
    expect(a.attributes('href')).toBe('/profile')
    expect(a.classes()).toContain('wk-avatar--circle')
    // A router link target with no router registered: still an <a> with the location.
    const span = mount(WAvatar, { props: { name: 'Ada' } }).find('.wk-avatar')
    expect(span.element.tagName).toBe('SPAN')
  })

  it('WAvatar: a photo that loaded before hydration replaces the initials (it used to stay hidden)', async () => {
    const { root, app } = await hydrate(
      () => h(WAvatar, { src: SRC, name: 'Ada Lovelace' }),
      (r) => finished(r.querySelector('img')!, 96),
    )
    await nextTick()
    expect(root.querySelector('.wk-avatar')!.classList.contains('wk-avatar--loaded')).toBe(true)
    expect(root.querySelector('.wk-avatar__fallback')).toBeNull()
    app.unmount()
    root.remove()
  })
})

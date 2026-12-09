/** Minimal WAAPI + IntersectionObserver fakes so motion code can be asserted in jsdom. */
export interface FakeAnim {
  el: Element
  keyframes: Keyframe[]
  options: KeyframeAnimationOptions
  cancelled: boolean
  onfinish: null | (() => void)
  cancel: () => void
  finish: () => void
}
export const anims: FakeAnim[] = []
export function installWaapi() {
  anims.length = 0
  HTMLElement.prototype.animate = function (this: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions) {
    const a: FakeAnim = {
      el: this,
      keyframes,
      options: typeof options === 'number' ? { duration: options } : options,
      cancelled: false,
      onfinish: null,
      cancel: () => (a.cancelled = true),
      finish: () => a.onfinish?.(),
    }
    anims.push(a)
    return a as unknown as Animation
  } as unknown as typeof HTMLElement.prototype.animate
}
export function uninstallWaapi() {
  delete (HTMLElement.prototype as Partial<HTMLElement>).animate
}
export const finishAll = () => anims.filter((a) => !a.cancelled).forEach((a) => a.finish())
export const last = (el?: Element) => [...anims].reverse().find((a) => !el || a.el === el)

export class FakeIO {
  static all: FakeIO[] = []
  els: Element[] = []
  disconnected = false
  cb: IntersectionObserverCallback
  options?: IntersectionObserverInit
  constructor(cb: IntersectionObserverCallback, options?: IntersectionObserverInit) {
    this.cb = cb
    this.options = options
    FakeIO.all.push(this)
  }
  observe(el: Element) {
    this.els.push(el)
  }
  unobserve() {}
  disconnect() {
    this.disconnected = true
  }
  takeRecords() {
    return []
  }
  /** Like a real observer: `ratio` is the visible fraction (default fully visible / not at all). */
  trigger(isIntersecting: boolean, ratio = isIntersecting ? 1 : 0, rootHeight = 800) {
    const entry = (target: Element) =>
      ({
        target,
        isIntersecting,
        intersectionRatio: ratio,
        intersectionRect: { height: ratio * 100 },
        rootBounds: { height: rootHeight },
      }) as unknown as IntersectionObserverEntry
    this.cb(this.els.map(entry), this as unknown as IntersectionObserver)
  }
}

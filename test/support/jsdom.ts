/**
 * Shared by the vue, react and parity Vitest projects so every adapter is tested under the
 * same simulated browser.
 * jsdom gaps that real browsers fill. Kept minimal and explicit so tests stay honest.
 */
import { vi } from 'vitest'

// matchMedia — controllable per test via window.__setMedia(query, matches)
const mediaState = new Map<string, boolean>()
const listeners = new Map<string, Set<(e: MediaQueryListEvent) => void>>()
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => ({
    get matches() {
      return mediaState.get(query) ?? false
    },
    media: query,
    onchange: null,
    addEventListener: (_: string, cb: (e: MediaQueryListEvent) => void) => {
      if (!listeners.has(query)) listeners.set(query, new Set())
      listeners.get(query)!.add(cb)
    },
    removeEventListener: (_: string, cb: (e: MediaQueryListEvent) => void) => listeners.get(query)?.delete(cb),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }),
})
;(window as unknown as { __setMedia: (q: string, m: boolean) => void }).__setMedia = (query, matches) => {
  mediaState.set(query, matches)
  listeners.get(query)?.forEach((cb) => cb({ matches, media: query } as MediaQueryListEvent))
}

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver

if (!globalThis.PointerEvent) {
  class PointerEventPolyfill extends MouseEvent {
    pointerId: number
    pointerType: string
    isPrimary: boolean
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init)
      this.pointerId = init.pointerId ?? 1
      this.pointerType = init.pointerType ?? 'mouse'
      this.isPrimary = init.isPrimary ?? true
    }
  }
  globalThis.PointerEvent = PointerEventPolyfill as unknown as typeof PointerEvent
}

Element.prototype.setPointerCapture ??= function () {}
Element.prototype.releasePointerCapture ??= function () {}
Element.prototype.hasPointerCapture ??= () => false
Element.prototype.scrollIntoView ??= function () {}
HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext']

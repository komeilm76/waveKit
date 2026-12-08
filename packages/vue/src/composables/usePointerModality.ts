import { getCurrentScope, onScopeDispose, readonly, ref, type Ref } from 'vue'

export type Modality = 'mouse' | 'touch' | 'pen' | 'keyboard'

// One shared state and one pair of passive window listeners per page, however many consumers.
// The listeners are reference-counted: they are removed when the last consuming scope (component
// or effectScope) is disposed, so nothing outlives the app (HMR, micro-frontends, tests).
// On the server nothing is installed and the value stays 'mouse' (never written → no cross-request state).
const modality = ref<Modality>('mouse')
let consumers = 0
const options = { capture: true, passive: true } as const
const onPointerDown = (e: PointerEvent) => (modality.value = (e.pointerType as Modality) || 'mouse')
const onKeyDown = (e: KeyboardEvent) => {
  if (!e.metaKey && !e.ctrlKey && !e.altKey) modality.value = 'keyboard'
}

function acquire(): void {
  if (typeof window === 'undefined') return
  if (consumers++ === 0) {
    window.addEventListener('pointerdown', onPointerDown, options)
    window.addEventListener('keydown', onKeyDown, options)
  }
}

function release(): void {
  if (typeof window === 'undefined' || consumers === 0) return
  if (--consumers === 0) {
    window.removeEventListener('pointerdown', onPointerDown, options)
    window.removeEventListener('keydown', onKeyDown, options)
  }
}

/**
 * The input modality the user is *currently* using. Lets components adapt in real time on
 * hybrid devices (touch-screen laptops, iPad + trackpad): bigger targets for touch, hover
 * affordances for mouse, focus rings for keyboard.
 *
 * Called outside a component/effect scope, the listeners stay installed for the page's lifetime.
 */
export function usePointerModality(): Readonly<Ref<Modality>> {
  acquire()
  if (getCurrentScope()) onScopeDispose(release)
  return readonly(modality)
}

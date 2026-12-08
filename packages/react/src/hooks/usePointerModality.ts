import { useSyncExternalStore } from 'react'

export type Modality = 'mouse' | 'touch' | 'pen' | 'keyboard'

let modality: Modality = 'mouse'
const listeners = new Set<() => void>()
let installed = false

function install(): void {
  if (installed || typeof window === 'undefined') return
  installed = true
  const set = (m: Modality) => {
    if (m === modality) return
    modality = m
    listeners.forEach((l) => l())
  }
  window.addEventListener('pointerdown', (e) => set((e.pointerType as Modality) || 'mouse'), { capture: true, passive: true })
  window.addEventListener(
    'keydown',
    (e) => {
      if (!e.metaKey && !e.ctrlKey && !e.altKey) set('keyboard')
    },
    { capture: true, passive: true },
  )
}

function subscribe(cb: () => void) {
  install()
  listeners.add(cb)
  return () => listeners.delete(cb)
}

/**
 * The input modality the user is *currently* using, so components adapt in real time on hybrid
 * devices (touch laptops, iPad + trackpad): bigger targets for touch, hover for mouse, rings for keys.
 */
export function usePointerModality(): Modality {
  return useSyncExternalStore(subscribe, () => modality, () => 'mouse')
}

import { readonly, ref, type Ref } from 'vue'

export type Modality = 'mouse' | 'touch' | 'pen' | 'keyboard'

const modality = ref<Modality>('mouse')
let installed = false

function install(): void {
  if (installed || typeof window === 'undefined') return
  installed = true
  window.addEventListener(
    'pointerdown',
    (e) => (modality.value = (e.pointerType as Modality) || 'mouse'),
    { capture: true, passive: true },
  )
  window.addEventListener(
    'keydown',
    (e) => {
      if (!e.metaKey && !e.ctrlKey && !e.altKey) modality.value = 'keyboard'
    },
    { capture: true, passive: true },
  )
}

/**
 * The input modality the user is *currently* using. Lets components adapt in real time on
 * hybrid devices (touch-screen laptops, iPad + trackpad): bigger targets for touch, hover
 * affordances for mouse, focus rings for keyboard.
 */
export function usePointerModality(): Readonly<Ref<Modality>> {
  install()
  return readonly(modality)
}

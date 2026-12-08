/**
 * Interaction state for gesture-driven styling (hover / press / focus), done right for every
 * input device:
 *
 *  - **hover** ignores touch (a tap fires pointerenter/leave and would leave a "sticky hover").
 *  - **press** starts on the primary button / touch / pen and ends on release *anywhere*
 *    (window listener), or on cancel — never stuck if the finger slides off.
 *  - **keyboard press**: Enter / Space on the focused element show the same pressed state, so
 *    keyboard users get identical feedback (Motion's "accessible press").
 *  - **focus** reflects `:focus-visible` only (no focus styling after a mouse click).
 */
export interface InteractionState {
  hover: boolean
  press: boolean
  focus: boolean
}

export function trackInteraction(el: HTMLElement, onChange: (state: InteractionState) => void): () => void {
  const state: InteractionState = { hover: false, press: false, focus: false }
  const set = (patch: Partial<InteractionState>) => {
    let changed = false
    for (const k of Object.keys(patch) as Array<keyof InteractionState>) {
      if (state[k] !== patch[k]) {
        state[k] = patch[k]!
        changed = true
      }
    }
    if (changed) onChange({ ...state })
  }
  const release = () => {
    set({ press: false })
    window.removeEventListener('pointerup', release)
    window.removeEventListener('pointercancel', release)
  }
  const onEnter = (e: PointerEvent) => e.pointerType !== 'touch' && set({ hover: true })
  const onLeave = (e: PointerEvent) => e.pointerType !== 'touch' && set({ hover: false })
  const onDown = (e: PointerEvent) => {
    if (e.button > 0) return
    set({ press: true })
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
  }
  const isActivation = (e: KeyboardEvent) => (e.key === 'Enter' || e.key === ' ') && e.target === el
  const onKeyDown = (e: KeyboardEvent) => isActivation(e) && !e.repeat && set({ press: true })
  const onKeyUp = (e: KeyboardEvent) => isActivation(e) && set({ press: false })
  const onFocusIn = (e: FocusEvent) => {
    if (e.target !== el) return
    let visible = true
    try {
      visible = el.matches(':focus-visible')
    } catch {
      /* old engines */
    }
    set({ focus: visible })
  }
  const onFocusOut = (e: FocusEvent) => e.target === el && set({ focus: false, press: false })

  el.addEventListener('pointerenter', onEnter)
  el.addEventListener('pointerleave', onLeave)
  el.addEventListener('pointerdown', onDown)
  el.addEventListener('keydown', onKeyDown)
  el.addEventListener('keyup', onKeyUp)
  el.addEventListener('focusin', onFocusIn)
  el.addEventListener('focusout', onFocusOut)
  return () => {
    release()
    el.removeEventListener('pointerenter', onEnter)
    el.removeEventListener('pointerleave', onLeave)
    el.removeEventListener('pointerdown', onDown)
    el.removeEventListener('keydown', onKeyDown)
    el.removeEventListener('keyup', onKeyUp)
    el.removeEventListener('focusin', onFocusIn)
    el.removeEventListener('focusout', onFocusOut)
  }
}

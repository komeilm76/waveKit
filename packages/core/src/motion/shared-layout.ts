/**
 * Shared-element ("magic move") transitions by `layoutId`.
 *
 * When an element with a given id appears while another with the same id is on screen (a
 * card opening into a dialog), the newcomer FLIPs from the old element's box and corner
 * radius, and the old one is hidden — it looks like **one surface moving and resizing**.
 * When the newcomer leaves, the old element FLIPs back from the newcomer's last box.
 * If nothing is mounted with that id, a recent snapshot (< 1 s) is used instead (list → detail
 * pages where the old element unmounts first).
 */
import { flip, measureBox, type Box } from './flip.ts'
import type { SpringConfig } from './spring.ts'

interface Entry {
  el: HTMLElement
}
interface Snapshot {
  box: Box
  radius: number
  time: number
}

const stacks = new Map<string, Entry[]>()
const snapshots = new Map<string, Snapshot>()

function radiusOf(el: HTMLElement): number {
  if (typeof getComputedStyle !== 'function') return 0
  return parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0
}

export interface SharedLayoutOptions {
  spring: () => SpringConfig
  reducedMotion?: () => boolean
}

export function registerSharedLayout(id: string, el: HTMLElement, options: SharedLayoutOptions): () => void {
  const stack = stacks.get(id) ?? []
  stacks.set(id, stack)
  const prev = stack[stack.length - 1]
  let from: Snapshot | null = null
  if (prev && prev.el.isConnected) {
    from = { box: measureBox(prev.el), radius: radiusOf(prev.el), time: 0 }
    prev.el.style.visibility = 'hidden'
  } else {
    const snap = snapshots.get(id)
    if (snap && Date.now() - snap.time < 1000) from = snap
  }
  snapshots.delete(id)
  const entry: Entry = { el }
  stack.push(entry)
  if (from && !options.reducedMotion?.()) {
    flip(el, from.box, { spring: options.spring(), fromRadius: from.radius, toRadius: radiusOf(el) })
  }

  return () => {
    const i = stack.indexOf(entry)
    if (i < 0) return
    const box = el.isConnected ? measureBox(el) : null
    const radius = radiusOf(el)
    stack.splice(i, 1)
    const back = stack[stack.length - 1]
    if (back && i === stack.length) {
      back.el.style.visibility = ''
      if (box && !options.reducedMotion?.()) {
        flip(back.el, box, { spring: options.spring(), fromRadius: radius, toRadius: radiusOf(back.el) })
      }
    } else if (!back && box) {
      snapshots.set(id, { box, radius, time: Date.now() })
    }
    if (!stack.length) stacks.delete(id)
  }
}

/** @internal test helper */
export function sharedLayoutCount(id: string): number {
  return stacks.get(id)?.length ?? 0
}

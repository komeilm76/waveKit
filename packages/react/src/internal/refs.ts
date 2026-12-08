import { useCallback, useRef, type Ref, type RefCallback } from 'react'

type Cleanup = () => void

/** Assigns one value to many refs; supports React 19 callback-ref cleanups. */
export function setRefs<T>(refs: ReadonlyArray<Ref<T> | undefined>, value: T | null): Cleanup {
  const cleanups: Cleanup[] = []
  for (const ref of refs) {
    if (!ref) continue
    if (typeof ref === 'function') {
      const c = ref(value)
      cleanups.push(typeof c === 'function' ? c : () => ref(null))
    } else {
      ref.current = value
      cleanups.push(() => {
        ref.current = null
      })
    }
  }
  return () => cleanups.forEach((c) => c())
}

/** A stable callback ref that forwards to every given ref (latest values are read on attach). */
export function useMergedRefs<T>(...refs: Array<Ref<T> | undefined>): RefCallback<T> {
  const latest = useRef(refs)
  latest.current = refs
  // Re-create only when the identity of a ref changes, so React doesn't detach/attach every render.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useCallback((el: T | null) => (el ? setRefs(latest.current, el) : undefined), refs)
}

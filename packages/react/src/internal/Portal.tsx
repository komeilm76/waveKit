import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useMounted } from './env.ts'

/**
 * Renders children into `document.body` (or `to`), the counterpart of Vue's `<Teleport>`.
 * Nothing renders during SSR/hydration; `to={false}` renders in place.
 */
export function Portal({ children, to = 'body' }: { children: ReactNode; to?: string | HTMLElement | false }) {
  const mounted = useMounted()
  if (to === false) return <>{children}</>
  if (!mounted) return null
  const target = typeof to === 'string' ? document.querySelector(to) : to
  return target ? createPortal(children, target) : null
}

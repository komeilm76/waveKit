/**
 * Composes event handlers: the component's own handler runs first, then the user's (passed through
 * `...rest`). Mirrors Vue, where fallthrough listeners are merged with the component's listeners
 * instead of replacing them.
 */
export function chain<E>(...handlers: Array<((e: E) => void) | undefined | false>): (e: E) => void {
  return (e) => {
    for (const h of handlers) if (h) h(e)
  }
}

type Handler = ((e: never) => void) | undefined

/**
 * Spreads `rest` (the user's passthrough props) onto an inner control while keeping the
 * component's own `on*` handlers: for every key in `own`, the component's handler runs first and
 * then the user's. The mirror of Vue's `v-bind="$attrs"` + `@event`, which merges listeners.
 */
export function withHandlers<R extends object>(rest: R, own: Record<string, Handler>): R {
  const out = { ...rest } as Record<string, unknown>
  const user = rest as Record<string, Handler>
  for (const [key, fn] of Object.entries(own)) out[key] = chain(fn as (e: unknown) => void, user[key] as (e: unknown) => void)
  return out as R
}

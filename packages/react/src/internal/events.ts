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

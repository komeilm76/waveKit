/**
 * Joins ID references (`aria-describedby`, `aria-labelledby`…) into one attribute value: drops empty
 * entries and duplicates, returns `undefined` when nothing is left (so the attribute is omitted).
 * Use it to MERGE a user-supplied reference with a component's own instead of replacing it.
 */
export function joinIds(...ids: unknown[]): string | undefined {
  const out: string[] = []
  for (const v of ids) {
    if (typeof v !== 'string') continue
    for (const id of v.split(/\s+/)) if (id && !out.includes(id)) out.push(id)
  }
  return out.length ? out.join(' ') : undefined
}

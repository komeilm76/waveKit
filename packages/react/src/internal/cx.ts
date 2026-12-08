/** Vue-style class binding for JSX: strings, arrays and `{ class: condition }` objects. */
export type ClassValue = string | false | null | undefined | 0 | ClassValue[] | Record<string, unknown>

export function cx(...values: ClassValue[]): string {
  const out: string[] = []
  const walk = (v: ClassValue): void => {
    if (!v) return
    if (typeof v === 'string') out.push(v)
    else if (Array.isArray(v)) v.forEach(walk)
    else for (const [k, on] of Object.entries(v)) if (on) out.push(k)
  }
  values.forEach(walk)
  return out.join(' ')
}

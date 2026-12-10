import { isProxy, isRef, toRaw } from 'vue'

/** Deep-unwrap Vue proxies and refs (structuredClone throws DataCloneError on a reactive Proxy). */
export function deepToRaw<T>(v: T): T {
  const raw = isRef(v) ? deepToRaw(v.value) : isProxy(v) ? toRaw(v) : v
  if (Array.isArray(raw)) return raw.map(deepToRaw) as T
  if (raw && typeof raw === 'object' && Object.getPrototypeOf(raw) === Object.prototype) {
    return Object.fromEntries(Object.entries(raw).map(([k, x]) => [k, deepToRaw(x)])) as T
  }
  if (raw instanceof Map) return new Map([...raw].map(([k, x]) => [k, deepToRaw(x)])) as T
  if (raw instanceof Set) return new Set([...raw].map(deepToRaw)) as T
  return raw as T
}

/**
 * An independent deep copy for editing drafts: Dates, Maps, Sets, Files… survive. Values
 * structuredClone can't copy (functions, class instances with methods, DOM nodes) are kept by
 * reference inside a copied plain structure, instead of throwing.
 */
export function cloneValue<T>(v: T): T {
  const raw = deepToRaw(v)
  try {
    return structuredClone(raw)
  } catch {
    const copy = (x: unknown): unknown => {
      if (Array.isArray(x)) return x.map(copy)
      if (x && typeof x === 'object' && Object.getPrototypeOf(x) === Object.prototype) {
        return Object.fromEntries(Object.entries(x).map(([k, y]) => [k, copy(y)]))
      }
      if (x instanceof Date) return new Date(x.getTime())
      return x
    }
    return copy(raw) as T
  }
}

/**
 * Structural equality for plain data: primitives, arrays, plain objects, Dates, Maps, Sets.
 * Reads through Vue proxies (not `toRaw`), so a computed using it tracks every nested value.
 */
export function deepEqual(a: unknown, b: unknown): boolean {
  const x = isRef(a) ? a.value : a
  const y = isRef(b) ? b.value : b
  if (Object.is(x, y)) return true
  if (!x || !y || typeof x !== 'object' || typeof y !== 'object') return false
  if (Object.getPrototypeOf(x) !== Object.getPrototypeOf(y)) return false
  if (x instanceof Date) return x.getTime() === (y as Date).getTime()
  if (Array.isArray(x)) return x.length === (y as unknown[]).length && x.every((v, i) => deepEqual(v, (y as unknown[])[i]))
  if (x instanceof Map) {
    const m = y as Map<unknown, unknown>
    return x.size === m.size && [...x].every(([k, v]) => m.has(k) && deepEqual(v, m.get(k)))
  }
  if (x instanceof Set) {
    const s = y as Set<unknown>
    return x.size === s.size && [...x].every((v) => s.has(v))
  }
  if (Object.getPrototypeOf(x) !== Object.prototype) return false // other class instances: identity only
  const ka = Object.keys(x)
  const kb = Object.keys(y)
  return ka.length === kb.length && ka.every((k) => Object.prototype.hasOwnProperty.call(y, k) && deepEqual((x as Record<string, unknown>)[k], (y as Record<string, unknown>)[k]))
}

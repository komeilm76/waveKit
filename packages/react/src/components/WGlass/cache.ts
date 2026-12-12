/**
 * Built glass maps by geometry, shared by every WGlass on the page: identical buttons or fields build
 * theirs once (a 120 × 40 map costs ~1.6 ms plus its PNG encode; thirty identical buttons were one
 * ~80 ms long task at mount). Values are data URLs (or a set of them), so the cache holds strings
 * only. Insertion order is the LRU order. Failed builds (`null`, no canvas) are not cached.
 */
const cache = new Map<string, unknown>()
const SIZE = 48

export function cachedMap<T>(key: string, make: () => T | null): T | null {
  if (cache.has(key)) {
    const hit = cache.get(key) as T
    cache.delete(key)
    cache.set(key, hit)
    return hit
  }
  const made = make()
  if (made === null) return null
  cache.set(key, made)
  if (cache.size > SIZE) cache.delete(cache.keys().next().value as string)
  return made
}

/** For tests: forget every built map. */
export function clearGlassMapCache(): void {
  cache.clear()
}

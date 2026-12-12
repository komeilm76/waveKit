const warned = new Set<string>()

/**
 * One development-time console warning per deprecated component (not per instance), naming its
 * replacement. Deprecated components keep working until the next major release.
 */
export function warnDeprecated(name: string, replacement: string): void {
  if (!import.meta.env?.DEV || warned.has(name)) return
  warned.add(name)
  console.warn(`[wavekit] <${name}> is deprecated and will be removed in the next major release: use ${replacement}.`)
}

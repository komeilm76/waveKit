/** Up to two initials: "Ada Lovelace" → "AL", "plato" → "P", "  " → "". Unicode-aware. */
export function getInitials(name: string, max = 2): string {
  const words = name.trim().split(/[\s._-]+/u).filter(Boolean)
  if (!words.length) return ''
  const pick = words.length > max ? [words[0]!, words[words.length - 1]!] : words.slice(0, max)
  return pick.map((w) => Array.from(w)[0]!.toLocaleUpperCase()).join('')
}

/** Stable 32-bit FNV-1a hash — same input, same colour, across sessions and frameworks. */
export function hashString(input: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

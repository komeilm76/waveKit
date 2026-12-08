/**
 * Text splitting for reveals — grapheme-safe (emoji, combining marks, Indic scripts) via
 * `Intl.Segmenter` when available. Splitting is *presentation only*: components must keep the
 * original string available to assistive tech (WaveKit renders a visually hidden copy and
 * marks the split spans `aria-hidden`).
 */
export interface TextToken {
  type: 'word' | 'space'
  text: string
  /** Grapheme clusters of a word. */
  chars: string[]
  /** Index among words (spaces get the preceding word's index). */
  index: number
  /** Index of the word's first character among all characters. */
  charOffset: number
}

export function graphemes(text: string): string[] {
  const Seg = (Intl as unknown as { Segmenter?: new (l?: string, o?: { granularity: string }) => { segment: (s: string) => Iterable<{ segment: string }> } }).Segmenter
  if (Seg) return Array.from(new Seg(undefined, { granularity: 'grapheme' }).segment(text), (s) => s.segment)
  return Array.from(text)
}

export function splitText(text: string): TextToken[] {
  const tokens: TextToken[] = []
  let word = -1
  let chars = 0
  for (const part of text.split(/(\s+)/)) {
    if (!part) continue
    if (/^\s+$/.test(part)) {
      tokens.push({ type: 'space', text: part, chars: [], index: Math.max(0, word), charOffset: chars })
      continue
    }
    word++
    const g = graphemes(part)
    tokens.push({ type: 'word', text: part, chars: g, index: word, charOffset: chars })
    chars += g.length
  }
  return tokens
}

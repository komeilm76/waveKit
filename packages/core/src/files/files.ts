/** File selection helpers: `accept` matching, size formatting, batch validation. */

export interface FileLike {
  name: string
  type: string
  size: number
}

/**
 * Same semantics as the HTML `accept` attribute: comma-separated extensions (`.pdf`),
 * exact MIME types (`application/pdf`) and wildcards (`image/*`). Empty accepts everything.
 * Needed because drag-and-drop bypasses the picker's own filtering.
 */
export function matchesAccept(file: Pick<FileLike, 'name' | 'type'>, accept?: string): boolean {
  const tokens = (accept ?? '').split(',').map((t) => t.trim().toLowerCase()).filter(Boolean)
  if (!tokens.length) return true
  const name = file.name.toLowerCase()
  const type = (file.type || '').toLowerCase()
  return tokens.some((t) => (t.startsWith('.') ? name.endsWith(t) : t.endsWith('/*') ? type.startsWith(t.slice(0, -1)) : type === t))
}

/** `1536` → `1.5 kB` (decimal units, like operating systems show), localised. */
export function formatBytes(bytes: number, locale?: string): string {
  const units = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte'] as const
  let i = 0
  let v = Math.max(0, bytes)
  while (v >= 1000 && i < units.length - 1) {
    v /= 1000
    i++
  }
  return new Intl.NumberFormat(locale, { style: 'unit', unit: units[i], unitDisplay: i ? 'short' : 'long', maximumFractionDigits: v < 10 && i ? 1 : 0 }).format(v)
}

export type FileRejection = 'type' | 'size' | 'count'
export interface FileValidation<F extends FileLike> {
  accepted: F[]
  rejected: Array<{ file: F; reason: FileRejection }>
}

export function validateFiles<F extends FileLike>(files: readonly F[], options: { accept?: string; maxSize?: number; maxFiles?: number; existing?: number } = {}): FileValidation<F> {
  const accepted: F[] = []
  const rejected: FileValidation<F>['rejected'] = []
  const room = options.maxFiles === undefined ? Infinity : Math.max(0, options.maxFiles - (options.existing ?? 0))
  for (const file of files) {
    if (!matchesAccept(file, options.accept)) rejected.push({ file, reason: 'type' })
    else if (options.maxSize !== undefined && file.size > options.maxSize) rejected.push({ file, reason: 'size' })
    else if (accepted.length >= room) rejected.push({ file, reason: 'count' })
    else accepted.push(file)
  }
  return { accepted, rejected }
}

/** Does this `accept` allow images, so a "Take photo" (camera) action makes sense? */
export function acceptsImages(accept?: string): boolean {
  return !accept || accept.split(',').some((t) => /^(image\/|\.(jpe?g|png|webp|heic|heif|gif|avif)$)/i.test(t.trim()))
}

/**
 * Wall-clock times (`HH:mm`, like `<input type="time">`) and the maths behind a touch clock dial.
 */
export interface PlainTime {
  /** 0 … 23 */
  hour: number
  /** 0 … 59 */
  minute: number
}

const pad = (n: number) => String(n).padStart(2, '0')

export function toISOTime(t: PlainTime): string {
  return `${pad(t.hour)}:${pad(t.minute)}`
}

export function fromISOTime(s: string | null | undefined): PlainTime | null {
  const m = /^(\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/.exec(s?.trim() ?? '')
  if (!m) return null
  const t = { hour: Number(m[1]), minute: Number(m[2]) }
  return t.hour < 24 && t.minute < 60 ? t : null
}

/** Whether the locale writes times with AM/PM. */
export function uses12Hour(locale?: string): boolean {
  const hc = new Intl.DateTimeFormat(locale, { hour: 'numeric' }).resolvedOptions().hourCycle
  return hc === 'h11' || hc === 'h12'
}

/** Localised AM/PM labels. */
export function dayPeriodNames(locale?: string): [string, string] {
  const get = (h: number) =>
    new Intl.DateTimeFormat(locale, { hour: 'numeric', hourCycle: 'h12', timeZone: 'UTC' }).formatToParts(new Date(Date.UTC(2023, 0, 1, h))).find((p) => p.type === 'dayPeriod')?.value ?? (h < 12 ? 'AM' : 'PM')
  return [get(9), get(21)]
}

export function formatTime(t: PlainTime, locale?: string, hour12?: boolean): string {
  return new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC', ...(hour12 === undefined ? {} : { hour12 }) }).format(
    new Date(Date.UTC(2023, 0, 1, t.hour, t.minute)),
  )
}

/**
 * Lenient typed-time parsing: `13:30`, `1:30 pm`, `1.30p`, `130`, `0930`, `9`, `12am`.
 * Returns null if it is not a real time.
 */
export function parseTime(input: string): PlainTime | null {
  const s = input.trim().toLowerCase().replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (c) => String((c.charCodeAt(0) & 0xf) % 10))
  const m = /^(\d{1,2})(?:[:.h ]?(\d{2}))?\s*([ap])?\.?\s*m?\.?$/.exec(s)
  if (!m) return null
  let hour = Number(m[1])
  const minute = m[2] ? Number(m[2]) : 0
  if (m[3]) {
    if (hour < 1 || hour > 12) return null
    hour = (hour % 12) + (m[3] === 'p' ? 12 : 0)
  }
  return hour < 24 && minute < 60 ? { hour, minute } : null
}

/** Rounds minutes to a step (e.g. 5 or 15), carrying into the hour and wrapping at midnight. */
export function snapTime(t: PlainTime, step: number): PlainTime {
  const total = Math.round((t.hour * 60 + t.minute) / step) * step
  const wrapped = ((total % 1440) + 1440) % 1440
  return { hour: Math.floor(wrapped / 60), minute: wrapped % 60 }
}

/** Angle in degrees, 0 at 12 o'clock, clockwise, of point (x, y) around (cx, cy). */
export function pointToAngle(x: number, y: number, cx: number, cy: number): number {
  const deg = (Math.atan2(x - cx, cy - y) * 180) / Math.PI
  return (deg + 360) % 360
}

/**
 * Value under a dial angle. Hours dial: 12 positions; in 24-hour mode the inner ring holds
 * 13–23 and 00 (Android/M3 layout). Minutes dial: 60 positions snapped to `step`.
 */
export function dialValue(angle: number, mode: 'hour' | 'minute', options: { inner?: boolean; hour12?: boolean; step?: number } = {}): number {
  if (mode === 'minute') {
    const step = options.step ?? 1
    return (Math.round(angle / (6 * step)) * step) % 60
  }
  const pos = Math.round(angle / 30) % 12 // 0 = top
  if (options.hour12) return pos === 0 ? 12 : pos
  if (options.inner) return pos === 0 ? 0 : pos + 12
  return pos === 0 ? 12 : pos
}

/** Inverse of `dialValue`: angle and ring for a value. */
export function dialPosition(value: number, mode: 'hour' | 'minute', hour12 = true): { angle: number; inner: boolean } {
  if (mode === 'minute') return { angle: (value % 60) * 6, inner: false }
  if (hour12) return { angle: (value % 12) * 30, inner: false }
  const inner = value === 0 || value > 12
  return { angle: (value % 12) * 30, inner }
}

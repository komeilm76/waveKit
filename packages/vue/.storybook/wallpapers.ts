/**
 * The showcase wallpapers behind the glass stories (`public/wallpapers/*.jpg`): high-resolution
 * phone-style backgrounds — flowing ribbons, a bloom, dunes, an aerial sea, graphite and ember —
 * so the refraction reads against more than the striped demo board. The `wallpaper` story arg
 * picks one; `stripes` keeps the themed demo backdrop.
 */
export const WALLPAPERS = {
  stripes: '',
  aurora: 'url(/wallpapers/aurora.jpg) center / cover no-repeat rgb(16 18 42)',
  bloom: 'url(/wallpapers/bloom.jpg) center / cover no-repeat rgb(10 8 28)',
  dune: 'url(/wallpapers/dune.jpg) center / cover no-repeat rgb(124 78 44)',
  tide: 'url(/wallpapers/tide.jpg) center / cover no-repeat rgb(6 84 108)',
  slate: 'url(/wallpapers/slate.jpg) center / cover no-repeat rgb(26 28 34)',
  ember: 'url(/wallpapers/ember.jpg) center / cover no-repeat rgb(22 9 6)',
} as const

export type WallpaperId = keyof typeof WALLPAPERS

export const wallpaperOptions = Object.keys(WALLPAPERS) as WallpaperId[]

/** The inline `background` for a wallpaper id, or undefined for the story's own themed stripes. */
export const wallpaperStyle = (id: string | undefined): { background: string } | undefined => {
  const bg = id && (WALLPAPERS as Record<string, string>)[id]
  return bg ? { background: bg } : undefined
}

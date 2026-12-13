/**
 * The glass knob's lens, shared by WSlider and WRangeSlider so both draw the same glass.
 *
 * The knob's shorter side per size, as in slider.css: min(track + 8 px across, 1.5 tracks + 12 px
 * capped at 48 px along). The lens's bezel and depth scale with it (a bezel past half the short side
 * would bend the whole lens).
 */
export const SLIDER_KNOB = { xs: 24, sm: 32, md: 48, lg: 48, xl: 48 } as const

export type SliderSize = keyof typeof SLIDER_KNOB

/** Bezel and thickness (px) of the lens in a knob of this slider size. */
export function sliderLens(size: SliderSize): { bezel: number; thickness: number } {
  const knob = SLIDER_KNOB[size]
  return { bezel: Math.round(knob * 0.67), thickness: Math.round(knob * 0.58) }
}

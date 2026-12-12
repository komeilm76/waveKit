import { computed, inject, type ComputedRef } from 'vue'
import { provideGlassSurface, useGlass } from '../composables/useGlass.ts'
import type { GlassPreference, GlassTint } from '../context.ts'
import { GLASS_ALERT_KEY } from './glass-alert.ts'

/** Field styles shared by WTextField, WSelect, WCombobox, WNumberInput and the pickers built on them. */
export type FieldVariant = 'filled' | 'outlined' | 'underlined'
/** Field heights: 40 / 48 / 56 (M3, the default) / 64 / 72 px. */
export type FieldSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl'

/** Thin glass with its bend kept in the rim, clear of the label and the value. */
const BEZEL: Record<FieldSize, number> = { xs: 10, sm: 12, md: 14, lg: 14, xl: 16 }

export interface FieldGlass {
  /** The resolved glass tint, or null. */
  tint: ComputedRef<GlassTint | null>
  /** The variant/material classes for the field root. */
  classes: ComputedRef<string[]>
  /** Whether the notched outline (`outlined`, not glass) is drawn. */
  outlined: ComputedRef<boolean>
  /** Props for the `<WGlass>` layer inside `.wk-field__container`. */
  layer: ComputedRef<Record<string, unknown>>
}

/**
 * Liquid Glass for the field family (`glass` prop or the site-wide setting). A glass field is the
 * filled layout (label inside, floating) on a rounded glass container: the variant's own container
 * (fill, notched outline, bottom line) is replaced, so `variant` only matters when glass is off.
 * Content of a glass field (chips, slot buttons) does not follow the site-wide setting.
 * Inside a WGlassAlert a field is not glass (glass on glass refracts only the panel): it draws flat,
 * a faint fill in the filled layout (`wk-field--in-alert`), as iOS draws an alert's text field.
 */
export function useFieldGlass(glass: () => GlassPreference | undefined, variant: () => FieldVariant, size: () => FieldSize): FieldGlass {
  const tint = useGlass(glass)
  const inAlert = inject(GLASS_ALERT_KEY, null) !== null
  provideGlassSurface(() => tint.value !== null)
  return {
    tint,
    classes: computed(() =>
      tint.value
        ? ['wk-field--filled', 'wk-field--glass', ...(tint.value === 'dark' ? ['wk-field--glass-dark'] : [])]
        : inAlert
          ? ['wk-field--filled', 'wk-field--in-alert']
          : [`wk-field--${variant()}`],
    ),
    outlined: computed(() => !tint.value && !inAlert && variant() === 'outlined'),
    layer: computed(() => {
      const bezel = BEZEL[size()]
      return { as: 'span', class: 'wk-glass-layer wk-glass-layer--thin', radius: 'auto', bezel, thickness: bezel * 1.5, blur: 2, specular: 0.55, tint: tint.value }
    }),
  }
}

/**
 * Whether a composing `input` must be left alone until `compositionend`. Android keyboards compose
 * every Latin word on a text keyboard, so a formatting field (mask, OTP, time) has to work while they
 * compose — a rewrite of the value just ends the composition, which they take in their stride (as
 * imask and maska rely on). An input method composing another script (Japanese kana on the way to
 * full-width digits) would lose or double its text: wait for that one.
 */
export function holdsComposition(e: Event, value: string): boolean {
  const ie = e as InputEvent
  // eslint-disable-next-line no-control-regex
  return !!ie.isComposing && /[^\x00-\x7f]/.test(ie.data ?? value)
}

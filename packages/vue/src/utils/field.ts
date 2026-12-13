import { createGlassTouch, type GlassPointerEvent } from '@wavekit/core'
import { computed, inject, onBeforeUnmount, ref, watch, type ComputedRef } from 'vue'
import { provideGlassSurface, useGlass } from '../composables/useGlass.ts'
import { useReducedMotion } from '../composables/useReducedMotion.ts'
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
  /**
   * Pointer handlers for `.wk-field__container` (`v-on="fieldGlass.pointer"`): the interactive glass
   * of core's `createGlassTouch` — the light that follows the pointer, the bloom and the give of a press.
   */
  pointer: Record<'pointerenter' | 'pointermove' | 'pointerleave' | 'pointerdown', (e: PointerEvent) => void>
}

/** What the interactive glass needs to know about the field. */
export interface FieldGlassState {
  /** In error (the rim turns red; an error that appears while the field is not focused wobbles it). */
  error: boolean
  /** Focused (or open, for a select): an error that appears while typing does not wobble. */
  focused: boolean
  /** Disabled or read-only: no light, no give. */
  locked: boolean
}

/** How long the error wobble runs (ms); `wk-field-glass-wobble` in field.css lasts as long. */
export const FIELD_WOBBLE_MS = 520
/** A field's own buttons (clear, reveal, steppers, the combobox chevron) light up but do not swell it. */
export const FIELD_GLASS_SKIP = '.wk-field__action, .wk-select__chevron'

/**
 * Liquid Glass for the field family (`glass` prop or the site-wide setting). A glass field is the
 * filled layout (label inside, floating) on a rounded glass container: the variant's own container
 * (fill, notched outline, bottom line) is replaced, so `variant` only matters when glass is off.
 * Content of a glass field (chips, slot buttons) does not follow the site-wide setting.
 * Inside a WGlassAlert a field is not glass (glass on glass refracts only the panel): it draws flat,
 * a faint fill in the filled layout (`wk-field--in-alert`), as iOS draws an alert's text field.
 *
 * The glass is interactive (liquid-glass.md §19): a light follows the pointer, a press blooms from
 * the touch point and the glass gives a few px, springing back on release; focus lights the rim in
 * the accent and firms the glass up for typing; an error turns the rim red and, when it appears on
 * a field that is not focused, wobbles the glass once. `state` feeds those (and locks a disabled or
 * read-only field); without it the field still lights up and gives.
 */
export function useFieldGlass(
  glass: () => GlassPreference | undefined,
  variant: () => FieldVariant,
  size: () => FieldSize,
  state: () => FieldGlassState = () => ({ error: false, focused: false, locked: false }),
): FieldGlass {
  const tint = useGlass(glass)
  const inAlert = inject(GLASS_ALERT_KEY, null) !== null
  const reduced = useReducedMotion()
  provideGlassSurface(() => tint.value !== null)

  const touch = createGlassTouch({ skip: FIELD_GLASS_SKIP, enabled: () => tint.value !== null && !state().locked })
  // The wobble: once, when an error appears on a field that is not being typed in (on submit, on
  // blur). An error cleared mid-wobble stops it: the field settles where it is, without the red.
  const wobble = ref(false)
  let wobbleTimer: ReturnType<typeof setTimeout> | undefined
  watch(
    () => state().error,
    (now, was) => {
      clearTimeout(wobbleTimer)
      wobble.value = false
      if (!now || was || !tint.value || state().focused || state().locked || reduced.value) return
      wobble.value = true
      wobbleTimer = setTimeout(() => (wobble.value = false), FIELD_WOBBLE_MS)
    },
  )
  onBeforeUnmount(() => {
    clearTimeout(wobbleTimer)
    touch.destroy()
  })
  const on = (fn: (e: GlassPointerEvent) => void) => (e: PointerEvent) => fn(e)

  return {
    tint,
    pointer: { pointerenter: on(touch.pointerenter), pointermove: on(touch.pointermove), pointerleave: on(touch.pointerleave), pointerdown: on(touch.pointerdown) },
    classes: computed(() =>
      tint.value
        ? ['wk-field--filled', 'wk-field--glass', ...(tint.value === 'dark' ? ['wk-field--glass-dark'] : []), ...(wobble.value ? ['wk-field--wobble'] : [])]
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

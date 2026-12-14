<script setup lang="ts">
/**
 * WCard — a surface for related content.
 *
 * - Variants: elevated, filled, outlined. **Liquid Glass**: `glass` (or the site-wide `glass`
 *   setting) turns any of them into thick glass, a glass layer behind the content; `variant="glass"`
 *   is kept as an alias. Content on a glass card does not follow the site-wide setting (no glass
 *   inside glass); give a control its own `glass` prop to force it. On glass, media sit inset 6 px
 *   with concentric corners, so the glass's rim runs unbroken (`padding="none"`: edge to edge).
 * - `glassMaterial`: how the glass looks, in named settings — a preset (`clear`, the default;
 *   `regular`, `frosted`, `satin`, `crystal`) or `{ preset?, finish: glossy | satin | matte,
 *   curvature: convex | flat | concave, thickness: thin | regular | thick, frost: none | light |
 *   medium | heavy, clarity: clear | regular | dense, dispersion: none | subtle | prism }`. Changing
 *   it morphs the glass. A live (clickable) glass card energises under the pointer and the finger:
 *   the lens deepens and the light brightens.
 * - `--wk-card-radius` (a CSS custom property, opt-in): the card's corner radius; glass media follow it.
 * - `interactive`: hover lift (mouse only), press scale, ripple, keyboard focusable.
 *   Rendered as <a> with `href`, as <button>-like otherwise — the whole card is one target.
 *   With an `actions` slot the card cannot itself be a button/link (interactive controls must not
 *   be nested, and an <a> may not contain <button>s): the root stays a plain container and a
 *   full-size overlay <button>/<a> — named by the header — is the primary action, with the
 *   actions stacked above it (the "stretched primary action" pattern).
 * - `tilt`: spring-driven 3D perspective tilt with a moving glare highlight and parallax
 *   depth on the media layer. Mouse/pen only; disabled under reduced motion.
 * - `mediaRatio`: reserves the media box (no layout shift).
 * - `disabled`: the primary action (whole card, link or overlay) stops responding and is
 *   announced as disabled; the content dims to the M3 38 %. Buttons in the `actions` slot belong
 *   to the app: disable them yourself (they are left undimmed so they don't fade twice).
 * - Header: `title` / `subtitle` (a real heading, `headingLevel`), with `leading` (avatar, icon)
 *   and `trailing` (a menu button) slots — the M3 card header. The `header` slot replaces it all.
 *   A `trailing` control counts as a nested action, like `actions` (overlay primary action).
 * - `orientation="horizontal"`: the media beside the content (inline-start, RTL aware), as wide as
 *   `--wk-card-media-size` (default 40 %), and at least as tall as `mediaRatio` asks for.
 * - `loading`: an indeterminate bar along the top edge and `aria-busy`.
 * - Links: `href`, or `to` for client-side routing (NuxtLink / RouterLink, else `<a href>`).
 */
import { computed, ref, useId, useSlots } from 'vue'
import { useRipple } from '../../composables/useRipple.ts'
import { provideGlassSurface, useGlass } from '../../composables/useGlass.ts'
import { useWaveKit, type GlassPreference } from '../../context.ts'
import type { GlassMaterialInput } from '@wavekit/core'
import WGlass from '../WGlass/WGlass.vue'
import { useTilt } from '../../composables/useTilt.ts'
import { resolveRouterLink, type RouteTarget } from '../../utils/router-link.ts'
import WAspectRatio from '../WAspectRatio/WAspectRatio.vue'
import WProgress from '../WProgress/WProgress.vue'

defineOptions({ name: 'WCard' })

const props = withDefaults(
  defineProps<{
    variant?: 'elevated' | 'filled' | 'outlined' | 'glass'
    interactive?: boolean
    tilt?: boolean
    tiltMax?: number
    glare?: boolean
    href?: string
    as?: string
    padding?: 'none' | 'sm' | 'md' | 'lg'
    mediaRatio?: string | number
    disabled?: boolean
    /** Router location: rendered with NuxtLink / RouterLink when the app has one, else `<a href>`. */
    to?: RouteTarget
    /** Header headline (rendered as a heading, see `headingLevel`). */
    title?: string
    /** Header supporting line under the title. */
    subtitle?: string
    /** Level of the title heading. */
    headingLevel?: 2 | 3 | 4 | 5 | 6
    /** `horizontal`: media beside the content (width from `--wk-card-media-size`). */
    orientation?: 'vertical' | 'horizontal'
    /** Busy: an indeterminate bar along the top edge, and `aria-busy`. */
    loading?: boolean
    /** Accessible label of the loading bar. */
    loadingLabel?: string
    /** Liquid Glass surface: `true` adaptive, `'dark'` (white text), `false` to opt out of the site-wide setting. */
    glass?: GlassPreference
    /** The glass's look in named settings: a preset (`clear` default, `regular`, `frosted`, `satin`, `crystal`) or `{ preset?, finish, curvature, thickness, frost, clarity, dispersion }`. Changes morph. */
    glassMaterial?: GlassMaterialInput
  }>(),
  {
    variant: 'elevated',
    tiltMax: 8,
    glare: true,
    padding: 'md',
    href: undefined,
    to: undefined,
    as: undefined,
    mediaRatio: '16 / 9',
    title: undefined,
    subtitle: undefined,
    headingLevel: 3,
    orientation: 'vertical',
    loadingLabel: 'Loading',
    glass: undefined,
    glassMaterial: 'clear',
  },
)
const emit = defineEmits<{ click: [e: MouseEvent] }>()
defineSlots<{
  media?: () => unknown
  header?: () => unknown
  /** Header start: an avatar or icon (beside `title` / `subtitle`). */
  leading?: () => unknown
  /** Header end: e.g. an overflow-menu button. */
  trailing?: () => unknown
  default?: () => unknown
  actions?: () => unknown
}>()

const el = ref<HTMLElement | null>(null)
const pressed = ref(false)
/** A mouse or pen over the card (touch has no hover: pressing lights it instead). */
const hovered = ref(false)
function onEnter(e: PointerEvent) {
  hovered.value = e.pointerType !== 'touch'
}
function onLeave() {
  pressed.value = false
  hovered.value = false
}
const slots = useSlots()
const uid = useId()
const routerLink = resolveRouterLink()
/** The link target: `href`, or a string `to` (an object `to` needs the router to become a URL). */
const linkHref = computed(() => props.href ?? (typeof props.to === 'string' ? props.to : undefined))
const isLink = computed(() => Boolean(linkHref.value) || (props.to !== undefined && Boolean(routerLink)))
/** Render the router's link (enabled, router present, `to` given) instead of a plain `<a>`. */
const routed = computed(() => props.to !== undefined && Boolean(routerLink) && !props.disabled)
const clickable = computed(() => props.interactive || isLink.value)
/** Clickable and not disabled: the card responds to input. */
const live = computed(() => clickable.value && !props.disabled)
/** Built-in header (title / subtitle / leading / trailing), unless the `header` slot replaces it. */
const ownHeader = computed(() => !slots.header && Boolean(props.title || props.subtitle || slots.leading || slots.trailing))
/** Clickable card with nested controls → overlay primary action instead of an interactive root. */
const overlay = computed(() => clickable.value && Boolean(slots.actions || (ownHeader.value && slots.trailing)))
const tag = computed(() => {
  if (props.as) return props.as
  if (!isLink.value || overlay.value) return 'div'
  return routed.value ? routerLink! : 'a'
})
const headerId = `wk-card-header-${uid}`
const titleId = `wk-card-title-${uid}`
const bodyId = `wk-card-body-${uid}`
const overlayLabelledBy = computed(() => {
  if (ownHeader.value && props.title) return titleId
  if (slots.header || ownHeader.value) return headerId
  return slots.default ? bodyId : undefined
})
const overlayTag = computed(() => (!isLink.value ? 'button' : routed.value ? routerLink! : 'a'))
/** The root element, also when the root is a component (a router link): its `$el`. */
function setEl(r: unknown) {
  el.value = r && typeof r === 'object' && '$el' in r ? ((r as { $el: HTMLElement }).$el ?? null) : ((r as HTMLElement | null) ?? null)
}

/** Root attributes for the card itself being the action (no overlay). */
const rootAction = computed(() => {
  if (!clickable.value || overlay.value) return {}
  const dis = props.disabled ? 'true' : undefined
  // A disabled link keeps link semantics but loses its href (the standard disabled-link pattern).
  if (routed.value) return { to: props.to }
  if (isLink.value) return { href: props.disabled ? undefined : linkHref.value, role: props.disabled ? 'link' : undefined, 'aria-disabled': dis }
  return { role: 'button', tabindex: props.disabled ? undefined : 0, 'aria-disabled': dis }
})
const overlayAttrs = computed(() => {
  if (!isLink.value) return { type: 'button', disabled: props.disabled || undefined }
  if (routed.value) return { to: props.to }
  return { href: props.disabled ? undefined : linkHref.value, role: props.disabled ? 'link' : undefined, 'aria-disabled': props.disabled ? 'true' : undefined }
})

useRipple(el, { disabled: () => !live.value })
const config = useWaveKit()
const inherited = useGlass(() => props.glass)
/** The glass tint, or null. `variant="glass"` is always glass (dark when the site's glass is dark). */
const glassTint = computed(() => {
  if (props.variant === 'glass') return props.glass === 'dark' || (props.glass !== 'light' && config.glass === 'dark') ? 'dark' : 'light'
  return inherited.value
})
provideGlassSurface(() => glassTint.value !== null)

useTilt(el, () => props.tilt && !props.disabled, () => ({
  max: props.tiltMax,
  // The uniform press settle (iOS 26): the inline tilt transform would defeat the CSS press rule,
  // so the settle rides the tilt's own spring. Non-interactive cards don't respond to press.
  pressScale: props.interactive ? 0.96 : 0,
}))

function onClick(e: MouseEvent) {
  if (live.value) emit('click', e)
}
function onKey(e: KeyboardEvent) {
  // In overlay mode the native <button>/<a> handles Enter/Space itself.
  if (!live.value || isLink.value || overlay.value) return
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    ;(e.currentTarget as HTMLElement).click()
  }
}
</script>

<template>
  <component
    :is="tag"
    :ref="setEl"
    v-bind="rootAction"
    :class="[
      'wk-card',
      `wk-card--${variant}`,
      `wk-card--pad-${padding}`,
      {
        'wk-card--interactive': live,
        'wk-card--disabled': disabled,
        'wk-card--tilt': tilt && !disabled,
        'wk-card--horizontal': orientation === 'horizontal',
        'wk-card--glass': glassTint && variant !== 'glass',
        'wk-card--glass-dark': glassTint === 'dark',
      },
    ]"
    :aria-busy="loading ? 'true' : undefined"
    :data-pressed="pressed ? '' : undefined"
    @click="onClick"
    @keydown="onKey"
    @pointerdown="pressed = live"
    @pointerup="pressed = false"
    @pointerenter="onEnter"
    @pointerleave="onLeave"
    @pointercancel="pressed = false"
  >
    <WGlass v-if="glassTint" as="span" class="wk-glass-layer" radius="auto" bezel="auto" :material="glassMaterial" :energized="live && (hovered || pressed)" :tint="glassTint" />
    <component
      :is="overlayTag"
      v-if="overlay"
      class="wk-card__overlay"
      v-bind="overlayAttrs"
      :aria-labelledby="overlayLabelledBy"
    />
    <div v-if="loading" class="wk-card__loader"><WProgress indeterminate :thickness="4" :label="loadingLabel" hide-stop /></div>
    <div v-if="$slots.media" class="wk-card__media">
      <WAspectRatio :ratio="mediaRatio"><slot name="media" /></WAspectRatio>
    </div>
    <div v-if="$slots.header" :id="overlay ? headerId : undefined" class="wk-card__header"><slot name="header" /></div>
    <div v-else-if="ownHeader" :id="overlay ? headerId : undefined" class="wk-card__header wk-card__header--row">
      <span v-if="$slots.leading" class="wk-card__leading"><slot name="leading" /></span>
      <div class="wk-card__headings">
        <component :is="`h${headingLevel}`" v-if="title" :id="overlay ? titleId : undefined" class="wk-card__title">{{ title }}</component>
        <p v-if="subtitle" class="wk-card__subtitle">{{ subtitle }}</p>
      </div>
      <span v-if="$slots.trailing" class="wk-card__trailing" @click.stop @pointerdown.stop><slot name="trailing" /></span>
    </div>
    <div v-if="$slots.default" :id="overlay ? bodyId : undefined" class="wk-card__body"><slot /></div>
    <div v-if="$slots.actions" class="wk-card__actions" @click.stop @pointerdown.stop><slot name="actions" /></div>
    <span v-if="tilt && glare && !disabled" class="wk-card__glare" aria-hidden="true" />
  </component>
</template>

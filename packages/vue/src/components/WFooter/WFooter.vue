<script setup lang="ts">
/**
 * WFooter — the closing band of a page or app: brand, link columns and a bottom bar.
 *
 *  - Areas, each optional: `start` (logo, tagline, newsletter), the default slot (link columns,
 *    usually WFooterLinks, in balanced columns: never a lonely last one), and a bottom bar with `legal`
 *    (copyright, policies) and `end` (social links, a language or theme switch). A divider
 *    separates the bottom bar when there is content above it.
 *  - Renders `<footer>`: at the top level of the page (not inside `<main>`, `<article>`,
 *    `<section>`…) that is the `contentinfo` landmark. In a WNavigationScaffold, use its `footer`
 *    slot. `as="div"` when another element already is the footer.
 *  - `color`: `surface` (default, a low container with a divider above), `surface-container`, or
 *    `inverse` (a dark band in light themes, a light one in dark themes). Inverse flips the content
 *    colour tokens for everything inside (text, primary, outlines, focus ring), so text, outlined and
 *    icon buttons adapt; surfaces are not swapped, so prefer those over filled or tonal ones there. `dense` for a
 *    compact one-row footer. `maxWidth` centres the content at a readable width.
 */
defineOptions({ name: 'WFooter' })

withDefaults(
  defineProps<{
    color?: 'surface' | 'surface-container' | 'inverse'
    dense?: boolean
    /** Content width limit (px number or CSS length); the band itself always spans the width. */
    maxWidth?: number | string
    as?: 'footer' | 'div'
  }>(),
  { color: 'surface', maxWidth: undefined, as: 'footer' },
)
defineSlots<{ default?: () => unknown; start?: () => unknown; legal?: () => unknown; end?: () => unknown }>()
const css = (v: number | string | undefined) => (typeof v === 'number' ? `${v}px` : v)
</script>

<template>
  <component :is="as" :class="['wk-footer', `wk-footer--${color}`, { 'wk-footer--dense': dense }]" :style="{ '--_max': css(maxWidth) }">
    <div class="wk-footer__inner">
      <div v-if="$slots.start || $slots.default" class="wk-footer__main">
        <div v-if="$slots.start" class="wk-footer__start"><slot name="start" /></div>
        <div v-if="$slots.default" class="wk-footer__columns"><slot /></div>
      </div>
      <div v-if="$slots.legal || $slots.end" class="wk-footer__bottom">
        <div v-if="$slots.legal" class="wk-footer__legal"><slot name="legal" /></div>
        <div v-if="$slots.end" class="wk-footer__end"><slot name="end" /></div>
      </div>
    </div>
  </component>
</template>

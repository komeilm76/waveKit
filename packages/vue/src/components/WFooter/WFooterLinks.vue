<script setup lang="ts">
/**
 * WFooterLinks — one titled column of footer links.
 *
 *  - A heading (`titleTag`, default `h2`) and a list, not a `<nav>` per column: a footer with five
 *    columns would otherwise add five navigation landmarks to every page. The footer itself is the
 *    landmark; the headings structure it.
 *  - `items`: `{ label, href }`, or `{ label, to }` for client-side routing (NuxtLink or RouterLink
 *    when the app has one). `current: true` marks the current page (`aria-current="page"`,
 *    underlined, not only coloured). `external: true` opens a new tab, safely
 *    (`rel="noopener noreferrer"`), and says so to screen readers (`externalLabel`).
 *  - Links are at least 32 px tall (above the 24 px minimum target), with a focus ring.
 */
import type { RouteTarget } from '../../utils/router-link.ts'
import { resolveRouterLink } from '../../utils/router-link.ts'

/** One footer link. */
export interface FooterLink {
  label: string
  href?: string
  to?: RouteTarget
  /** Opens in a new tab (and is announced as such). */
  external?: boolean
  /** The page this link points to is the current one. */
  current?: boolean
}

defineOptions({ name: 'WFooterLinks' })

withDefaults(
  defineProps<{
    title?: string
    items?: FooterLink[]
    titleTag?: 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'p'
    /** Hidden text appended to external links. */
    externalLabel?: string
  }>(),
  { title: undefined, items: () => [], titleTag: 'h2', externalLabel: '(opens in a new tab)' },
)
defineSlots<{ default?: () => unknown }>()

const routerLink = resolveRouterLink()
const tagFor = (item: FooterLink) => (item.to !== undefined && routerLink && !item.external ? routerLink : 'a')
const attrsFor = (item: FooterLink) => {
  if (item.to !== undefined && routerLink && !item.external) return { to: item.to }
  const href = item.href ?? (typeof item.to === 'string' ? item.to : undefined)
  return { href, ...(item.external ? { target: '_blank', rel: 'noopener noreferrer' } : {}) }
}
</script>

<template>
  <div class="wk-footer-links">
    <component :is="titleTag" v-if="title" class="wk-footer-links__title">{{ title }}</component>
    <ul v-if="items.length" class="wk-footer-links__list">
      <li v-for="(item, i) in items" :key="i">
        <component :is="tagFor(item)" v-bind="attrsFor(item)" class="wk-footer-links__link" :aria-current="item.current ? 'page' : undefined">
          {{ item.label }}<span v-if="item.external" class="wk-footer-links__external" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="M5 21q-.82 0-1.41-.59Q3 19.82 3 19V5q0-.82.59-1.41Q4.18 3 5 3h7v2H5v14h14v-7h2v7q0 .82-.59 1.41Q19.82 21 19 21Zm4.7-5.3-1.4-1.4L17.6 5H14V3h7v7h-2V6.4Z" /></svg></span><span v-if="item.external" class="wk-visually-hidden">&nbsp;{{ externalLabel }}</span>
        </component>
      </li>
    </ul>
    <slot />
  </div>
</template>

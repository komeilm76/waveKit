<script setup lang="ts">
/**
 * WNavigationScaffold — one set of destinations, the right navigation for every window
 * (Material 3 canonical layouts):
 *
 * | window size class        | navigation                                         |
 * |--------------------------|----------------------------------------------------|
 * | compact (< 600)          | bottom WNavigationBar (+ app bar)                  |
 * | medium (600–839)         | collapsed WNavigationRail                          |
 * | expanded (840–1199)      | rail, expandable with the menu button              |
 * | large / xlarge (≥ 1200)  | expanded rail (labels inline) by default           |
 *
 * The selected destination, badges and focus survive the switch because it is one `v-model`.
 * Content gets a `main` landmark; a "Skip to content" link is the first tab stop. The `footer` slot
 * follows `<main>` (a WFooter there is the page's `contentinfo` landmark) and, like the content,
 * stays clear of the bottom navigation bar.
 */
import { computed, ref, useId, watch } from 'vue'
import { useWindowSizeClass } from '../../composables/useWindowSizeClass.ts'
import WAppBar from '../WAppBar/WAppBar.vue'
import WNavigationBar from '../WNavigationBar/WNavigationBar.vue'
import WNavigationRail from '../WNavigationRail/WNavigationRail.vue'
import type { NavItem } from '../WNavigation/types.ts'

defineOptions({ name: 'WNavigationScaffold' })

const props = withDefaults(
  defineProps<{
    items: NavItem[]
    title?: string
    label?: string
    /** Force a layout instead of following the window size class. */
    layout?: 'auto' | 'bar' | 'rail' | 'rail-expanded'
    /** Hide the bottom bar while scrolling down (compact). */
    hideBarOnScroll?: boolean
    skipLinkText?: string
    menuLabel?: string
  }>(),
  { title: undefined, label: 'Main', layout: 'auto', skipLinkText: 'Skip to content', menuLabel: 'Toggle navigation labels' },
)
const model = defineModel<string | number | null>({ default: null })
const emit = defineEmits<{ select: [item: NavItem]; reselect: [item: NavItem] }>()
defineSlots<{
  default?: () => unknown
  actions?: () => unknown
  'rail-header'?: () => unknown
  'rail-footer'?: () => unknown
  /** The page footer (e.g. WFooter), after `<main>` so it is the `contentinfo` landmark. */
  footer?: () => unknown
  icon?: (p: { item: NavItem; active: boolean }) => unknown
}>()

const sizeClass = useWindowSizeClass()
const userExpanded = ref<boolean | null>(null)
const mode = computed<'bar' | 'rail' | 'rail-expanded'>(() => {
  if (props.layout !== 'auto') return props.layout
  const c = sizeClass.value
  if (c === 'compact') return 'bar'
  if (c === 'medium') return 'rail'
  const def = c === 'large' || c === 'xlarge'
  return (userExpanded.value ?? def) ? 'rail-expanded' : 'rail'
})
// Crossing breakpoints resets the manual choice — the default for the new size wins.
watch(sizeClass, () => (userExpanded.value = null))
const canToggle = computed(() => props.layout === 'auto' && sizeClass.value !== 'compact' && sizeClass.value !== 'medium')
const mainId = `wk-main-${useId()}`
</script>

<template>
  <div :class="['wk-scaffold', `wk-scaffold--${mode}`]">
    <a class="wk-scaffold__skip" :href="`#${mainId}`">{{ skipLinkText }}</a>
    <WNavigationRail
      v-if="mode !== 'bar'"
      v-model="model"
      class="wk-scaffold__rail"
      :items="items"
      :label="label"
      :expanded="mode === 'rail-expanded'"
      @select="emit('select', $event)"
      @reselect="emit('reselect', $event)"
    >
      <template #header>
        <button
          v-if="canToggle"
          type="button"
          class="wk-scaffold__menu"
          :aria-label="menuLabel"
          :aria-expanded="mode === 'rail-expanded' ? 'true' : 'false'"
          @click="userExpanded = mode !== 'rail-expanded'"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 18h18v-2H3v2zm0-5h18v-2H3v2zm0-7v2h18V6H3z" /></svg>
        </button>
        <slot name="rail-header" />
      </template>
      <template v-if="$slots['rail-footer']" #footer><slot name="rail-footer" /></template>
      <template v-if="$slots.icon" #icon="p"><slot name="icon" v-bind="p" /></template>
    </WNavigationRail>
    <div class="wk-scaffold__body">
      <WAppBar v-if="title || $slots.actions" :title="title">
        <template v-if="$slots.actions" #actions><slot name="actions" /></template>
      </WAppBar>
      <main :id="mainId" class="wk-scaffold__main" tabindex="-1"><slot /></main>
      <slot name="footer" />
    </div>
    <WNavigationBar
      v-if="mode === 'bar'"
      v-model="model"
      class="wk-scaffold__bar"
      :items="items"
      :label="label"
      :hide-on-scroll="hideBarOnScroll"
      position="fixed"
      @select="emit('select', $event)"
      @reselect="emit('reselect', $event)"
    >
      <template v-if="$slots.icon" #icon="p"><slot name="icon" v-bind="p" /></template>
    </WNavigationBar>
  </div>
</template>

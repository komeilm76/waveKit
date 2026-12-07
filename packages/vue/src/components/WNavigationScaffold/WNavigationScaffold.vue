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
 * Content gets a `main` landmark; a "Skip to content" link is the first tab stop.
 */
import { computed, ref, useId, watch } from 'vue'
import { useWindowSizeClass } from '../../composables/useWindowSizeClass.ts'
import WAppBar from '../WAppBar/WAppBar.vue'
import WNavigationBar from '../WNavigationBar/WNavigationBar.vue'
import WNavigationRail from '../WNavigationRail/WNavigationRail.vue'
import type { NavItem } from '../WNavItem/types.ts'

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

<style>
@layer wavekit.components {
  .wk-scaffold { display: flex; min-block-size: 100dvh; background-color: var(--wk-color-surface); color: var(--wk-color-on-surface); }
  .wk-scaffold__rail { position: sticky; inset-block-start: 0; block-size: 100dvh; flex: none; }
  .wk-scaffold__body { flex: 1; min-inline-size: 0; display: flex; flex-direction: column; }
  .wk-scaffold__main { flex: 1; outline: none; }
  .wk-scaffold--bar .wk-scaffold__main { padding-block-end: calc(80px + env(safe-area-inset-bottom, 0px)); }
  .wk-scaffold__skip {
    position: fixed;
    inset-block-start: 8px;
    inset-inline-start: 8px;
    z-index: var(--wk-z-toast);
    padding: 12px 16px;
    border-radius: var(--wk-radius-full);
    background: var(--wk-color-inverse-surface);
    color: var(--wk-color-inverse-on-surface);
    font-family: var(--wk-font-sans);
    text-decoration: none;
    transform: translateY(calc(-100% - 16px));
  }
  .wk-scaffold__skip:focus { transform: none; outline: var(--wk-focus-ring-width) solid var(--wk-focus-ring-color); }
  .wk-scaffold__menu {
    display: inline-grid;
    place-items: center;
    inline-size: 48px;
    block-size: 48px;
    padding: 0;
    border: 0;
    border-radius: var(--wk-radius-full);
    background: none;
    color: var(--wk-color-on-surface-variant);
    cursor: pointer;
  }
  .wk-scaffold__menu svg { inline-size: 24px; block-size: 24px; fill: currentColor; }
  @media (hover: hover) { .wk-scaffold__menu:hover { background-color: color-mix(in oklab, currentColor calc(var(--wk-state-hover) * 100%), transparent); } }
  .wk-scaffold__menu:focus-visible { outline: var(--wk-focus-ring-width) solid var(--wk-focus-ring-color); }
}
</style>

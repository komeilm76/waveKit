<script setup lang="ts">
/**
 * WBadge — small status dot or count anchored to the top-end corner of its slot content.
 *
 *  - `max` caps the number ("99+"); 0 hides the badge unless `showZero`.
 *  - Count changes pop with a fast spatial spring (re-keyed span); appearing/disappearing
 *    scales from the corner. Logical inset → correct corner in RTL.
 *  - The visual badge is aria-hidden; give it `label` ("3 unread messages") and that text
 *    is exposed to assistive tech instead of a bare "3".
 */
import { computed } from 'vue'

defineOptions({ name: 'WBadge' })

const props = withDefaults(
  defineProps<{
    content?: number | string
    max?: number
    dot?: boolean
    showZero?: boolean
    hidden?: boolean
    label?: string
    color?: 'error' | 'primary' | 'secondary' | 'tertiary'
    /** Badge on an inline element (text) instead of an icon / avatar. */
    inline?: boolean
  }>(),
  { content: undefined, max: 99, color: 'error', label: undefined },
)
defineSlots<{ default?: () => unknown }>()

const text = computed(() => {
  if (props.dot) return ''
  const c = props.content
  if (typeof c === 'number') return c > props.max ? `${props.max}+` : String(c)
  return c ?? ''
})
const visible = computed(() => !props.hidden && (props.dot || (text.value !== '' && (props.showZero || text.value !== '0'))))
</script>

<template>
  <span :class="['wk-badge', { 'wk-badge--inline': inline }]">
    <slot />
    <Transition name="wk-badge">
      <span
        v-if="visible"
        :class="['wk-badge__badge', `wk-badge__badge--${color}`, { 'wk-badge__badge--dot': dot }]"
        :aria-hidden="label || dot ? 'true' : undefined"
      >
        <span v-if="!dot" :key="text" class="wk-badge__text">{{ text }}</span>
      </span>
    </Transition>
    <span v-if="visible && label" class="wk-visually-hidden">{{ label }}</span>
  </span>
</template>

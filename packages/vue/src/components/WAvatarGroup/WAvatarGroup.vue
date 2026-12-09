<script setup lang="ts">
/**
 * WAvatarGroup — overlapping avatars (people on a document, attendees), with a "+N" surplus.
 *
 *  - Put WAvatars in the default slot. `max` shows the first `max - 1` and a "+N" avatar for the rest
 *    (`max` avatars in total).
 *  - Each avatar gets a ring in the surface colour, so the overlap reads in every theme. Later
 *    avatars sit on top.
 *  - `label` names the group (`role="group"`). The surplus avatar's accessible name is
 *    "and N more", or `surplusLabel(n)`.
 *  - `spacing`: `tight` (−⅓ overlap), `normal` (−¼) or `loose` (no overlap, a small gap).
 */
import { Comment, Fragment, computed, useSlots, type VNode } from 'vue'
import WAvatar from '../WAvatar/WAvatar.vue'

defineOptions({ name: 'WAvatarGroup' })

const props = withDefaults(
  defineProps<{
    max?: number
    size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
    spacing?: 'tight' | 'normal' | 'loose'
    label?: string
    surplusLabel?: (n: number) => string
  }>(),
  { max: undefined, size: 'md', spacing: 'normal', label: undefined, surplusLabel: undefined },
)
defineSlots<{ default?: () => unknown }>()
const slots = useSlots()

function flatten(nodes: VNode[]): VNode[] {
  return nodes.flatMap((n) => (n.type === Fragment ? flatten(n.children as VNode[]) : n.type === Comment ? [] : [n]))
}
const children = computed(() => flatten((slots.default?.() as VNode[] | undefined) ?? []))
const visible = computed(() => (props.max && children.value.length > props.max ? children.value.slice(0, Math.max(0, props.max - 1)) : children.value))
const surplus = computed(() => children.value.length - visible.value.length)
const surplusName = computed(() => props.surplusLabel?.(surplus.value) ?? `and ${surplus.value} more`)
const Children = () => visible.value
</script>

<template>
  <div :class="['wk-avatar-group', `wk-avatar-group--${size}`, `wk-avatar-group--${spacing}`]" role="group" :aria-label="label">
    <Children />
    <WAvatar v-if="surplus > 0" :size="size" neutral class="wk-avatar-group__surplus" :alt="surplusName">+{{ surplus }}</WAvatar>
  </div>
</template>

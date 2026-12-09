<script setup lang="ts" generic="T extends object = TreeNode">
/**
 * WTreeView — a hierarchy that expands and collapses (file trees, nested settings, org charts).
 *
 * Follows the WAI-ARIA tree pattern:
 *  - `role="tree"`; each row is a `treeitem` with `aria-level`, `aria-setsize`, `aria-posinset`
 *    and `aria-expanded` (parents only). One row is in the Tab order (roving tabindex); if the
 *    focused row disappears (closed, filtered out, removed), focus moves to its nearest visible
 *    ancestor or neighbour instead of being lost.
 *  - Keys: ↑/↓ move, → opens or moves to the first child, ← closes or moves to the parent
 *    (mirrored in RTL), Home/End, `*` opens all siblings (lazy ones load; not in single-open
 *    trees), Enter performs the
 *    row's primary action, Space toggles selection, and typing jumps to the next matching row.
 *
 * Items: any shape — map it with `item-value` / `item-title` / `item-children` / `item-disabled`
 * (a key or a function; defaults `id` / `title` / `children` / `disabled`).
 *
 * Selection (`selectable="single" | "multiple"`, `v-model:selected` = ids) with `select-strategy`:
 *  - `independent` (default): every row selects on its own.
 *  - `leaf`: only leaves can be selected; parents just open and close.
 *  - `classic` (multiple): checking a parent checks all its descendants; a parent shows checked
 *    when all its leaves are, and mixed (`aria-checked="mixed"`) when some are. The model holds
 *    leaf ids only.
 *  - `trunk` (multiple): the same cascade, but a fully checked branch is stored as its parent id.
 *  Disabled rows are never changed by a cascade.
 *
 * Activation (`activatable`, `v-model:activated` = one id) is separate from selection: the
 * current row (the open file, the selected setting page) without checkboxes.
 *
 * Primary action of a click / Enter: activate if `activatable`, else select if the row is
 * selectable, else open/close a parent. `open-on-click` forces open/close as well (default: only
 * when the row has nothing else to do). The chevron always opens and closes. `activate` fires on
 * every click and Enter.
 *
 * More:
 *  - `open-strategy="single"`: opening a node closes its open siblings (accordion).
 *  - `search` (+ `custom-filter`): keeps matching rows and their ancestors, opens those ancestors
 *    for the duration of the search (`v-model:opened` is untouched) and highlights the match.
 *    `no-data-text` shows when nothing matches. Unloaded lazy children are not searched.
 *  - `lines`: indent guides, one per level.
 *  - Lazy children: a node with an empty `children` array and the `load` prop shows a spinner
 *    while `load(node)` resolves. If it rejects, the row collapses, shows an error mark with
 *    `load-error-text` (also given to screen readers) and emits `load-error`; opening it again
 *    retries. Checked lazy nodes pass their check on to the children once they load (`classic`).
 *  - Slots: `title`, `prepend`, `append`, with `{ item, level, open, selected, indeterminate,
 *    active, loading, error, leaf }`.
 *  - Exposed: `focus()`, `openAll()`, `closeAll()`, `reveal(id)` (opens the ancestors and focuses
 *    the row), `open(id, open?)`, `select(id, selected?)`.
 */
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'

export interface TreeNode {
  id: string | number
  title: string
  children?: TreeNode[]
  disabled?: boolean
}
type Id = string | number
type Getter<R> = string | ((item: T) => R)

defineOptions({ name: 'WTreeView' })

const props = withDefaults(
  defineProps<{
    items: T[]
    /** Key (or function) giving each item's unique id. */
    itemValue?: Getter<Id>
    /** Key (or function) giving each item's text. */
    itemTitle?: Getter<string>
    /** Key (or function) giving each item's children; an array (even empty) makes it a parent. */
    itemChildren?: Getter<T[] | undefined>
    /** Key (or function) marking an item disabled. */
    itemDisabled?: Getter<boolean | undefined>
    selectable?: false | 'single' | 'multiple'
    /** How selection spreads through the hierarchy (see the component docs). */
    selectStrategy?: 'independent' | 'leaf' | 'classic' | 'trunk'
    /** Rows can be activated (`v-model:activated`) — the current item, separate from selection. */
    activatable?: boolean
    /** Click / Enter also opens and closes parents. Default: only when the row has no other action. */
    openOnClick?: boolean
    /** `single`: opening a node closes its open siblings. */
    openStrategy?: 'multiple' | 'single'
    /** Filters the tree to matching rows and their ancestors. */
    search?: string
    /** Custom match test for `search` (default: case-insensitive "title contains"). */
    customFilter?: (item: T, query: string) => boolean
    /** Shown when `search` matches nothing. */
    noDataText?: string
    /** Draws indent guides. */
    lines?: boolean
    /** Loads the children of a node whose `children` is an empty array. */
    load?: (node: T) => Promise<void>
    /** Shown on a row whose `load` failed (visually as a tooltip, and to screen readers). */
    loadErrorText?: string
    label?: string
    dense?: boolean
  }>(),
  {
    itemValue: 'id',
    itemTitle: 'title',
    itemChildren: 'children',
    itemDisabled: 'disabled',
    selectable: false,
    selectStrategy: 'independent',
    openOnClick: undefined,
    openStrategy: 'multiple',
    search: undefined,
    customFilter: undefined,
    noDataText: 'No matching items',
    load: undefined,
    loadErrorText: 'Couldn’t load — open again to retry',
    label: undefined,
  },
)
const opened = defineModel<Id[]>('opened', { default: () => [] })
const selected = defineModel<Id[]>('selected', { default: () => [] })
const activated = defineModel<Id | null>('activated', { default: null })
const emit = defineEmits<{ activate: [item: T]; 'load-error': [item: T, error: unknown] }>()
type SlotProps = {
  item: T
  level: number
  open: boolean
  selected: boolean
  indeterminate: boolean
  active: boolean
  loading: boolean
  error: boolean
  leaf: boolean
}
defineSlots<{ title?: (p: SlotProps) => unknown; prepend?: (p: SlotProps) => unknown; append?: (p: SlotProps) => unknown }>()

/* ── normalised model ── */
const read = <R,>(g: Getter<R>, item: T): R => (typeof g === 'function' ? g(item) : ((item as unknown as Record<string, unknown>)[g] as R))
interface Node {
  id: Id
  title: string
  raw: T
  /** undefined = leaf; [] = parent without (loaded) children */
  children: Node[] | undefined
  disabled: boolean
  parent: Node | null
}
const roots = computed<Node[]>(() => {
  const build = (items: T[] | undefined, parent: Node | null): Node[] =>
    (items ?? []).map((raw) => {
      const kids = read(props.itemChildren, raw)
      const node: Node = {
        id: read(props.itemValue, raw),
        title: String(read(props.itemTitle, raw) ?? ''),
        raw,
        children: undefined,
        disabled: Boolean(read(props.itemDisabled, raw)),
        parent,
      }
      node.children = Array.isArray(kids) ? build(kids, node) : undefined
      return node
    })
  return build(props.items, null)
})
const byId = computed(() => {
  const m = new Map<Id, Node>()
  const walk = (ns: Node[]) => ns.forEach((n) => (m.set(n.id, n), n.children && walk(n.children)))
  walk(roots.value)
  return m
})
const isParent = (n: Node) => Array.isArray(n.children)
/** Selection leaves: no loaded children (a lazy, unloaded parent counts as a leaf). */
const isSelLeaf = (n: Node) => !n.children?.length
function leavesOf(n: Node): Node[] {
  return isSelLeaf(n) ? [n] : n.children!.flatMap(leavesOf)
}
const ancestors = (n: Node) => {
  const out: Node[] = []
  for (let p = n.parent; p; p = p.parent) out.push(p)
  return out
}

/* ── search ── */
const query = computed(() => props.search?.trim() ?? '')
const matches = (n: Node) => (props.customFilter ? props.customFilter(n.raw, query.value) : n.title.toLowerCase().includes(query.value.toLowerCase()))
/**
 * null = no search. Otherwise: `visible` = matches, their ancestors and everything inside a
 * matching branch (so opening a matched folder shows its contents); `hit` = the matches;
 * `auto` = ancestors of matches, shown open for the duration of the search.
 */
const filter = computed(() => {
  if (!query.value) return null
  const visible = new Set<Id>()
  const hit = new Set<Id>()
  const auto = new Set<Id>()
  const walk = (ns: Node[], inMatch: boolean): boolean => {
    let any = false
    for (const n of ns) {
      const self = matches(n)
      const kids = n.children ? walk(n.children, inMatch || self) : false
      if (self) hit.add(n.id)
      if (kids) auto.add(n.id)
      if (self || kids || inMatch) visible.add(n.id)
      any ||= self || kids
    }
    return any
  }
  walk(roots.value, false)
  return { visible, hit, auto }
})

/* ── open state ── */
const loading = reactive(new Set<Id>())
const failed = reactive(new Set<Id>())
/** Auto-opened ancestors the user closed during the current search. */
const searchClosed = reactive(new Set<Id>())
watch(query, () => searchClosed.clear())
const openSet = computed(() => {
  const s = new Set(opened.value)
  // While searching, ancestors of matches are shown open (without touching v-model:opened).
  if (filter.value) for (const id of filter.value.auto) if (!searchClosed.has(id)) s.add(id)
  return s
})

interface Row {
  node: Node
  level: number
  setsize: number
  posinset: number
}
const rows = computed<Row[]>(() => {
  const out: Row[] = []
  const f = filter.value
  const walk = (nodes: Node[], level: number) => {
    const shown = f ? nodes.filter((n) => f.visible.has(n.id)) : nodes
    shown.forEach((n, i) => {
      out.push({ node: n, level, setsize: shown.length, posinset: i + 1 })
      if (n.children && openSet.value.has(n.id)) walk(n.children, level + 1)
    })
  }
  walk(roots.value, 1)
  return out
})

/* ── selection ── */
const multi = computed(() => props.selectable === 'multiple')
const cascade = computed(() => multi.value && (props.selectStrategy === 'classic' || props.selectStrategy === 'trunk'))
/** The row takes part in selection (has a checkbox / aria state) — disabled rows show theirs, inert. */
const hasSelection = (n: Node) => Boolean(props.selectable) && !(props.selectStrategy === 'leaf' && isParent(n))
const canSelect = (n: Node) => hasSelection(n) && !n.disabled
const selectedSet = computed(() => new Set(selected.value))
/** Cascade mode: the set of checked selection-leaves (model ids expanded to their leaves). */
const checkedLeaves = computed(() => {
  const s = new Set<Id>()
  if (!cascade.value) return s
  for (const id of selected.value) {
    const n = byId.value.get(id)
    if (n) for (const l of leavesOf(n)) s.add(l.id)
  }
  return s
})
function checkState(n: Node): boolean | 'mixed' {
  if (!cascade.value) return selectedSet.value.has(n.id)
  const ls = leavesOf(n)
  const on = ls.filter((l) => checkedLeaves.value.has(l.id)).length
  return on === 0 ? false : on === ls.length ? true : 'mixed'
}
function serialise(leaves: Set<Id>): Id[] {
  const out: Id[] = []
  const walk = (ns: Node[]) => {
    for (const n of ns) {
      if (isSelLeaf(n)) {
        if (leaves.has(n.id)) out.push(n.id)
      } else if (props.selectStrategy === 'trunk' && leavesOf(n).every((l) => leaves.has(l.id))) out.push(n.id)
      else walk(n.children!)
    }
  }
  walk(roots.value)
  return out
}
function setSelected(n: Node, on: boolean) {
  if (!canSelect(n)) return
  if (props.selectable === 'single') {
    selected.value = on ? [n.id] : selectedSet.value.has(n.id) ? [] : selected.value
    return
  }
  if (!cascade.value) {
    if (on === selectedSet.value.has(n.id)) return
    selected.value = on ? [...selected.value, n.id] : selected.value.filter((x) => x !== n.id)
    return
  }
  const next = new Set(checkedLeaves.value)
  for (const l of leavesOf(n)) if (!l.disabled) (on ? next.add(l.id) : next.delete(l.id))
  selected.value = serialise(next)
}
const toggleSelect = (n: Node) => setSelected(n, checkState(n) !== true)

/* ── focus ── */
const tree = ref<HTMLElement | null>(null)
const focusId = ref<Id | null>(null)
// The roving tab stop: the focused row, else the active, else the first selected, else the first row.
const tabId = computed(() => {
  const ids = new Set(rows.value.map((r) => r.node.id))
  if (focusId.value !== null && ids.has(focusId.value)) return focusId.value
  if (activated.value !== null && ids.has(activated.value)) return activated.value
  return rows.value.find((r) => checkState(r.node) === true)?.node.id ?? rows.value[0]?.node.id ?? null
})
const domId = (id: Id) => `wk-tree-${String(id).replace(/[^\w-]/g, '_')}`
const rowEl = (id: Id) => tree.value?.querySelector<HTMLElement>(`[data-id="${CSS.escape(String(id))}"]`)
function focusRow(id: Id | undefined) {
  if (id === undefined) return
  focusId.value = id
  void nextTick(() => rowEl(id)?.focus())
}
// If the focused row disappears, hand focus to its nearest visible ancestor (else the row now at
// its index) — but only if focus was actually inside the tree, so we never steal it. (Removing a
// focused element fires no focusout, so `inside` stays true exactly in that case.)
let lastIndex = 0
let inside = false
const onFocusIn = () => (inside = true)
const onFocusOut = (e: FocusEvent) => {
  if (!tree.value?.contains(e.relatedTarget as globalThis.Node | null)) inside = false
}
watch(
  rows,
  (list) => {
    const id = focusId.value
    if (id === null) return
    const i = list.findIndex((r) => r.node.id === id)
    if (i >= 0) {
      lastIndex = i
      return
    }
    const active = document.activeElement
    const hadFocus = inside && (!active || active === document.body || tree.value?.contains(active))
    const node = byId.value.get(id)
    const visible = new Set(list.map((r) => r.node.id))
    const target = (node && ancestors(node).find((a) => visible.has(a.id))?.id) ?? list[Math.min(lastIndex, list.length - 1)]?.node.id
    focusId.value = null
    if (hadFocus && target !== undefined) focusRow(target)
  },
  { flush: 'post' },
)

/* ── opening ── */
// A v-model ref only reflects a write after the parent re-renders, so several opens in one tick
// (`*`, open-strategy, error handling) build on a local snapshot that re-syncs on the next tick.
let openedNow: Id[] | null = null
const curOpened = () => openedNow ?? opened.value
function writeOpened(next: Id[]) {
  if (!openedNow) void nextTick(() => (openedNow = null))
  openedNow = next
  opened.value = next
}
async function setOpen(n: Node, open: boolean) {
  const id = n.id
  if (!isParent(n)) return
  const isOpen = openSet.value.has(id)
  if (open === isOpen && !(open && failed.has(id))) return
  if (filter.value?.auto.has(id)) (open ? searchClosed.delete(id) : searchClosed.add(id))
  let next = open ? [...curOpened().filter((x) => x !== id), id] : curOpened().filter((x) => x !== id)
  if (open && props.openStrategy === 'single') {
    const siblings = new Set((n.parent ? n.parent.children! : roots.value).filter((s) => s !== n).map((s) => s.id))
    next = next.filter((x) => !siblings.has(x))
  }
  writeOpened(next)
  if (open && n.children!.length === 0 && props.load && !loading.has(id)) {
    failed.delete(id)
    loading.add(id)
    const raw = n.raw
    try {
      await props.load(raw)
      // A checked lazy node hands its check to the children that just arrived (classic stores leaves).
      if (cascade.value && props.selectStrategy === 'classic' && selectedSet.value.has(id)) {
        await nextTick()
        const fresh = byId.value.get(id)
        if (fresh?.children?.length) {
          const next = new Set(checkedLeaves.value)
          for (const l of leavesOf(fresh)) if (!l.disabled) next.add(l.id)
          selected.value = serialise(next)
        }
      }
    } catch (error) {
      failed.add(id)
      writeOpened(curOpened().filter((x) => x !== id))
      emit('load-error', raw, error)
    } finally {
      loading.delete(id)
    }
  }
}

/* ── actions ── */
const clickOpens = (n: Node) => isParent(n) && (props.openOnClick ?? !(props.activatable || canSelect(n)))
function primary(n: Node) {
  if (n.disabled) return
  focusId.value = n.id
  if (props.activatable) activated.value = n.id
  else if (canSelect(n)) toggleSelect(n)
  if (clickOpens(n)) void setOpen(n, !openSet.value.has(n.id))
  emit('activate', n.raw)
}

let typed = ''
let typedAt = 0
function onKeydown(e: KeyboardEvent, row: Row, index: number) {
  const list = rows.value
  const n = row.node
  const rtl = getComputedStyle(e.currentTarget as Element).direction === 'rtl'
  const key = rtl && e.key === 'ArrowRight' ? 'ArrowLeft' : rtl && e.key === 'ArrowLeft' ? 'ArrowRight' : e.key
  const open = openSet.value.has(n.id)
  const handled = () => {
    e.preventDefault()
    e.stopPropagation()
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return
  switch (key) {
    case 'ArrowDown':
      handled()
      return focusRow(list[index + 1]?.node.id)
    case 'ArrowUp':
      handled()
      return focusRow(list[index - 1]?.node.id)
    case 'Home':
      handled()
      return focusRow(list[0]?.node.id)
    case 'End':
      handled()
      return focusRow(list[list.length - 1]?.node.id)
    case 'ArrowRight':
      handled()
      if (!isParent(n) || n.disabled) return
      if (!open || failed.has(n.id)) return void setOpen(n, true)
      return focusRow(list[index + 1]?.node.parent === n ? list[index + 1]!.node.id : undefined)
    case 'ArrowLeft':
      handled()
      if (isParent(n) && open && !n.disabled) return void setOpen(n, false)
      return focusRow(n.parent?.id)
    case '*': {
      handled()
      // accordion trees keep one branch open per level, so "open all siblings" doesn't apply
      if (props.openStrategy === 'single') return
      for (const r of list) if (r.node.parent === n.parent && isParent(r.node) && !r.node.disabled && !openSet.value.has(r.node.id)) void setOpen(r.node, true)
      return
    }
    case 'Enter':
      handled()
      return primary(n)
    case ' ':
      handled()
      return canSelect(n) ? toggleSelect(n) : primary(n)
  }
  if (e.key.length === 1) {
    const now = Date.now()
    typed = now - typedAt > 700 ? e.key.toLowerCase() : typed + e.key.toLowerCase()
    typedAt = now
    const start = index + (typed.length === 1 ? 1 : 0)
    const hit = [...list.slice(start), ...list.slice(0, start)].find((r) => r.node.title.toLowerCase().startsWith(typed))
    if (hit) {
      handled()
      focusRow(hit.node.id)
    }
  }
}

/* ── rendering helpers ── */
function titleParts(n: Node): Array<{ text: string; hit: boolean }> {
  const q = query.value
  if (!q || props.customFilter) return [{ text: n.title, hit: false }]
  const i = n.title.toLowerCase().indexOf(q.toLowerCase())
  if (i < 0) return [{ text: n.title, hit: false }]
  return [
    { text: n.title.slice(0, i), hit: false },
    { text: n.title.slice(i, i + q.length), hit: true },
    { text: n.title.slice(i + q.length), hit: false },
  ].filter((p) => p.text)
}
const slotProps = (row: Row): SlotProps => {
  const state = checkState(row.node)
  return {
    item: row.node.raw,
    level: row.level,
    open: openSet.value.has(row.node.id),
    selected: state === true,
    indeterminate: state === 'mixed',
    active: activated.value === row.node.id,
    loading: loading.has(row.node.id),
    error: failed.has(row.node.id),
    leaf: !isParent(row.node),
  }
}
function ariaState(n: Node): { 'aria-checked'?: 'true' | 'false' | 'mixed'; 'aria-selected'?: 'true' | 'false' } {
  if (!props.selectable) return {}
  if (cascade.value) {
    const s = checkState(n)
    return { 'aria-checked': s === 'mixed' ? 'mixed' : s ? 'true' : 'false' }
  }
  if (props.selectStrategy === 'leaf' && isParent(n)) return {}
  return { 'aria-selected': selectedSet.value.has(n.id) ? 'true' : 'false' }
}

/* ── imperative API ── */
function collectParents(ns: Node[]): Id[] {
  // Unloaded lazy parents stay closed (opening them all would fire a load per node).
  return ns.flatMap((n) => (n.children && (n.children.length || !props.load) ? [n.id, ...collectParents(n.children)] : []))
}
function reveal(id: Id) {
  const n = byId.value.get(id)
  if (!n) return
  const need = ancestors(n).map((a) => a.id).filter((a) => !curOpened().includes(a))
  if (need.length) writeOpened([...curOpened(), ...need])
  focusRow(id)
  void nextTick(() => rowEl(id)?.scrollIntoView?.({ block: 'nearest' }))
}
defineExpose({
  focus: () => focusRow(tabId.value ?? undefined),
  openAll: () => writeOpened(collectParents(roots.value)),
  closeAll: () => writeOpened([]),
  reveal,
  open: (id: Id, open = true) => {
    const n = byId.value.get(id)
    return n ? setOpen(n, open) : Promise.resolve()
  },
  select: (id: Id, on = true) => {
    const n = byId.value.get(id)
    if (n) setSelected(n, on)
  },
})
/** Set after the first render: rows inserted from then on (opening a branch, lazy children,
 *  clearing a search) slide in; the initial rows don't animate. */
const ready = ref(false)
onMounted(() => (ready.value = true))
</script>

<template>
  <ul
    ref="tree"
    :class="['wk-tree', { 'wk-tree--dense': dense, 'wk-tree--lines': lines, 'wk-tree--searching': !!filter, 'wk-tree--ready': ready }]"
    role="tree"
    :aria-label="label"
    :aria-multiselectable="selectable === 'multiple' ? 'true' : undefined"
    @focusin="onFocusIn"
    @focusout="onFocusOut"
  >
    <li
      v-for="(row, index) in rows"
      :id="domId(row.node.id)"
      :key="row.node.id"
      :data-id="row.node.id"
      :class="[
        'wk-tree__item',
        {
          'wk-tree__item--selected': hasSelection(row.node) && checkState(row.node) === true,
          'wk-tree__item--active': activated === row.node.id,
          'wk-tree__item--disabled': row.node.disabled,
          'wk-tree__item--error': failed.has(row.node.id),
        },
      ]"
      role="treeitem"
      :style="{ '--wk-tree-level': row.level - 1 }"
      :tabindex="row.node.id === tabId ? 0 : -1"
      :aria-level="row.level"
      :aria-setsize="row.setsize"
      :aria-posinset="row.posinset"
      :aria-expanded="isParent(row.node) ? (openSet.has(row.node.id) ? 'true' : 'false') : undefined"
      v-bind="ariaState(row.node)"
      :aria-current="activatable && activated === row.node.id ? 'true' : undefined"
      :aria-disabled="row.node.disabled ? 'true' : undefined"
      :aria-busy="loading.has(row.node.id) ? 'true' : undefined"
      :aria-describedby="failed.has(row.node.id) ? `${domId(row.node.id)}-err` : undefined"
      @click="primary(row.node)"
      @focus="focusId = row.node.id"
      @keydown="onKeydown($event, row, index)"
    >
      <span
        :class="['wk-tree__toggle', { 'wk-tree__toggle--open': openSet.has(row.node.id), 'wk-tree__toggle--leaf': !isParent(row.node) }]"
        aria-hidden="true"
        @click.stop="!row.node.disabled && isParent(row.node) && setOpen(row.node, !openSet.has(row.node.id) || failed.has(row.node.id))"
      >
        <span v-if="loading.has(row.node.id)" class="wk-tree__spinner" />
        <svg v-else-if="failed.has(row.node.id)" class="wk-tree__error-icon" viewBox="0 0 24 24" focusable="false"><path d="M11 15h2v2h-2Zm0-8h2v6h-2Zm1-5a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 18a8 8 0 1 1 0-16 8 8 0 0 1 0 16Z" /></svg>
        <svg v-else-if="isParent(row.node)" viewBox="0 0 24 24" focusable="false"><path d="M9.4 18 8 16.6l4.6-4.6L8 7.4 9.4 6l6 6Z" /></svg>
      </span>
      <span
        v-if="multi && hasSelection(row.node)"
        :class="['wk-tree__check', { 'wk-tree__check--on': checkState(row.node) === true, 'wk-tree__check--mixed': checkState(row.node) === 'mixed' }]"
        aria-hidden="true"
        @click.stop="!row.node.disabled && (focusId = row.node.id, toggleSelect(row.node))"
      >
        <svg v-if="checkState(row.node) === 'mixed'" viewBox="0 0 24 24" focusable="false"><path d="M6 11h12v2H6Z" /></svg>
        <svg v-else viewBox="0 0 24 24" focusable="false"><path d="m9.55 18-5.7-5.7 1.43-1.42 4.27 4.27 9.17-9.17 1.43 1.42Z" /></svg>
      </span>
      <span v-if="$slots.prepend" class="wk-tree__prepend"><slot name="prepend" v-bind="slotProps(row)" /></span>
      <span class="wk-tree__title" :title="failed.has(row.node.id) ? loadErrorText : undefined">
        <slot name="title" v-bind="slotProps(row)"><template v-for="(p, i) in titleParts(row.node)" :key="i"><mark v-if="p.hit" class="wk-tree__match">{{ p.text }}</mark><template v-else>{{ p.text }}</template></template></slot>
      </span>
      <span v-if="failed.has(row.node.id)" :id="`${domId(row.node.id)}-err`" class="wk-visually-hidden">{{ loadErrorText }}</span>
      <span v-if="$slots.append" class="wk-tree__append"><slot name="append" v-bind="slotProps(row)" /></span>
    </li>
    <li v-if="filter && !rows.length" class="wk-tree__empty" role="none">{{ noDataText }}</li>
  </ul>
</template>

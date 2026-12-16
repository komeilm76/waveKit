<script setup lang="ts">
/**
 * WNavCore — the shared engine of the navigation trio (WNavigationBar, WNavigationRail,
 * WNavigationDrawer), DUAL-MODE on the shared `glass` contract:
 *
 *  - **Material** (`glass` resolves to null — the default): plain DOM — the M3 destination pill,
 *    state layers, focus ring and the kit's ripple; the containers' chrome in navigation.css.
 *    Selection, keyboard, links and badges are THIS component's, shared by both modes.
 *  - **Liquid Glass**: the glass tabs' system, applied to navigation.
 *
 * Two liquid glasses, exactly as WGlassTabs lays them out (§37):
 *  - the FIXED panel: a `WGlass` bar (bezel 16, thickness 24, `tint`) holding the destinations;
 *  - the FLOATING lens: a curvature-shaped `WGlass` capsule as the bar's SIBLING in the frame —
 *    never inside it, because the bar's backdrop-filter makes it a backdrop root and a lens inside
 *    could not see past the bar's edges when it lifts over them.
 *
 * The motions are the glass tabs', in the same places: at rest the glass is invisible and a soft
 * pill marks the selection; selecting (click, tap, arrow key, panel swipe of the app) lifts the
 * lens into clear glass, springs it across (stretching with its speed) and drops it; pressing the
 * list flexes the frame (1.04) and lifts the lens; the lens can be DRAGGED to another destination
 * (the nearest one wins, the click is suppressed, rubber-banded at the ends). Hover and press dim
 * the destination's content (0.72 / 0.56, the selected one excluded); focus is an inset ring on the
 * destination's own capsule; disabled is dimmed, cursor default. One roving tab stop, arrows along
 * the travel axis (mirrored in RTL), Home/End. Reduced motion: taps jump, nothing scales or
 * stretches, a dragged lens still follows the pointer.
 *
 * `curvature` shapes the lifted lens exactly as the tabs' (`convex` magnifies, `concave` dishes,
 * `lip` is the switch's profile, `saddle`/`saddle-inverse` bend along and across the list);
 * `bubble` sets its size (`inset`/`onset`/`outset`). The selected look lives inside the lens:
 * every destination is drawn twice and the tinted copy is clipped to the lens, so a destination
 * half under a moving lens is half tinted.
 *
 * Destinations render links (`href`/`to`) or buttons, carry `aria-current="page"` (never the tabs'
 * `aria-selected`), and may hide their label visually (kept in the accessible name). Sections
 * (drawer) render between destinations; the engine indexes the flat list of destinations.
 */
import { SpringSimulation, attachRipple, createDragSession, getDirection, lensDragScale, rubberBand, suppressNextClick, type GlassPreference, type SpringConfig } from '@wavekit/core'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch, type Ref } from 'vue'
import { useReducedMotion } from '../../composables/useReducedMotion.ts'
import { useGlass } from '../../composables/useGlass.ts'
import { useWaveKit } from '../../context.ts'
import WBadge from '../WBadge/WBadge.vue'
import WGlass from '../WGlass/WGlass.vue'
import { resolveRouterLink } from '../../utils/router-link.ts'
import type { GlassBubble, GlassCurvature, NavItem, NavIconLayout, NavSection } from './types.ts'

defineOptions({ name: 'WNavCore' })

const props = withDefaults(
  defineProps<{
    items: NavItem[]
    /** Further groups of destinations (drawer sections), rendered between headlines/dividers. */
    sections?: NavSection[]
    label?: string
    /** `bar` centres a horizontal capsule; `rail`/`drawer` stand vertical (leading side). */
    variant: 'bar' | 'rail' | 'drawer'
    curvature?: GlassCurvature
    bubble?: GlassBubble
    /** `stacked`: icon above the label. `inline`: one row. Default: stacked on the bar/rail, inline on the drawer. */
    iconLayout?: NavIconLayout
    /** Where a horizontal bar sits: `center` (default), `start`, or `stretch` (full width, equal destinations). */
    align?: 'start' | 'center' | 'stretch'
    /** Let the lens be dragged between destinations (default on). Taps always work. */
    draggable?: boolean
    /** The panel glass's corner radius (px): a horizontal bar is a capsule (999); the rail and the drawer pass their own. */
    radius?: number
    /** The panel glass's tint: `'light'`, `'dark'` or `'none'` (clear). Default: the `glass` decision's. Glass-only. */
    tint?: 'light' | 'dark' | 'none'
    /** Liquid Glass or the Material default — the shared `glass` contract: an explicit value wins, otherwise the nearest provider's. */
    glass?: GlassPreference
  }>(),
  { curvature: 'convex', bubble: undefined, glass: undefined, sections: () => [], label: undefined, iconLayout: undefined, align: 'center', draggable: true, radius: 999 },
)

/** The resolved glass tint (the shared `glass` contract: prop → provider), or `null` = the
 * MATERIAL navigation. The glass engine renders ONLY on a resolved tint — a plain trio renders
 * plain DOM with the M3 pill and the kit's ripple, no glass engine, no `WGlass`, no glass class
 * (the wrappers resolve the same way for their chrome, so a mode can never leak into the other). */
const glassTint = useGlass(() => props.glass)
const isGlass = computed(() => glassTint.value !== null)
/** The fixed panel's tint: an explicit `tint` prop wins; otherwise the glass decision's. */
const panelTint = computed(() => props.tint ?? glassTint.value ?? 'light')
const config = useWaveKit()

const emit = defineEmits<{ select: [item: NavItem]; reselect: [item: NavItem] }>()
defineSlots<{
  /** Inside the fixed panel, above the destinations (the rail's header, the drawer's title). */
  'before-list'?: () => unknown
  /** Inside the fixed panel, below the destinations (the rail's footer, the drawer's footer). */
  'after-list'?: () => unknown
  icon?: (p: { item: NavItem; active: boolean }) => unknown
  /** One destination's content (the glass tabs' `tab` slot). */
  item?: (p: { item: NavItem; active: boolean }) => unknown
  /** Extra content below the destinations, inside the fixed panel (the drawer's custom block). */
  default?: () => unknown
}>()

const model = defineModel<string | number | null>({ default: null })

/** UIKit-style spring: `response` (s) and damping fraction (the glass tabs' helper). */
function uikit(response: number, dampingFraction: number): SpringConfig {
  const w = (2 * Math.PI) / response
  return { stiffness: w * w, damping: 2 * dampingFraction * w, mass: 1 }
}
const MOVE = uikit(0.4, 0.85)
const CHASE = uikit(0.15, 1)
const SETTLE = uikit(0.5, 1)
const LIFT = uikit(0.25, 1)
const DROP = uikit(0.36, 0.6)
/** The lifted lens's size (`bubble`), as growth on every side of the destination (px). */
const INSET_GROW = -2
const OUTSET_OVERHANG = 6
/** How much the convex copy magnifies, lifted (an inset lens is smaller than the destination). */
const MAGNIFY = 0.16
/** How much the concave copy shrinks, lifted; the dish's own lens brings it to ≈ 0.9. */
const MINIFY = 0.06

const CONCAVE = { preset: 'clear', curvature: 'concave', thickness: 'regular', frost: 'none' } as const
/** The lip lens (kube.io's switch profile, as `WSwitch glassCurvature "lip"`): a convex material —
 * its rim refracts inward like the dome's — with the whole-surface lens overridden to minify, so
 * the centre zooms out. Not a raw `surface="lip"`: at lens proportions that folds and the guard
 * flattens its rim (liquid-glass.md §9); composed, each half stays fold-free. */
const LIP = { preset: 'clear', curvature: 'convex', thickness: 'regular', frost: 'none' } as const
/** How much the lip lens's centre zooms out (the concave middle of the lip bezel). */
const LIP_ZOOM = 0.95
/** The saddle's rim band (px): wide enough to read as a lens along the list, narrow enough that its
 * outward reach across the list stays close to the panel's edge. */
const SADDLE_BEZEL = 16
/** The saddle lens: a clear convex material, its bend turned concave across the list, or along it
 * for `saddle-inverse` (WGlass `saddle` names the convex axis). */
const SADDLE = { preset: 'clear', curvature: 'convex', thickness: 'regular', frost: 'none' } as const

const uid = useId()
const reduced = useReducedMotion()
const root = ref<HTMLElement | null>(null)
const list = ref<HTMLElement | null>(null)
/** The destinations' scroll box: the pill, the copy, the lens and the shadow live OUTSIDE it (their
 * stretch and magnification must never add scrollable overflow — the "scrollbars in the sections"),
 * so the paint compensates the scroll offset for them (`--_ox/--_oy`). */
const scroller = ref<HTMLElement | null>(null)
// Indexed function refs: a `ref` array inside v-for is not guaranteed to follow item order.
const itemEls = { value: [] as HTMLElement[] }
const faceEls = { value: [] as HTMLElement[] }
function setItemEl(i: number, el: unknown) {
  if (el instanceof HTMLElement) itemEls.value[i] = el
}
function setFaceEl(i: number, el: unknown) {
  if (el instanceof HTMLElement) faceEls.value[i] = el
}
/** The destinations in render order: the top-level items, then each section's. */
const flatItems = computed<NavItem[]>(() => [...props.items, ...props.sections.flatMap((s) => s.items)])
/** Where each flat index's row starts (a section boundary inserts an offset): flat index → rows
 * before it. The engine indexes destinations; the template renders headlines between them. */
const sectionHeads = computed<number[]>(() => {
  const heads: number[] = []
  let n = props.items.length
  for (const s of props.sections) {
    heads.push(n)
    n += s.items.length
  }
  return heads
})
const focusIndex = ref(0)
const ready = ref(false)
const pressed = ref(false)
const dragging = ref(false)

const vertical = computed(() => props.variant !== 'bar')
const bubbleSize = computed(() => props.bubble ?? 'outset')
const layout = computed<NavIconLayout>(() => props.iconLayout ?? (props.variant === 'drawer' ? 'inline' : 'stacked'))
/**
 * Corners concentric with the lens: its radius (half a destination's height) plus the list padding.
 * A horizontal capsule is exactly that; a vertical one with round ends would cut the lens's corners
 * on the first and last destination — the rail and the drawer pass their panel radius instead.
 */
const panelRadius = computed(() => props.radius)
/** The panel glass's map radius: the bar paints its own capsule (no CSS radius), while the rail
 * and the drawer clip at `--wk-radius-xl` in CSS — their maps must follow the element's computed
 * corners (`auto`), or the refraction paints a capsule dome inside a rounded-rect panel and the
 * two shapes show at once (the "sharp corners" along the fixed panel's edges). */
const panelMapRadius = computed(() => (props.variant === 'bar' ? panelRadius.value : 'auto' as const))

const enabled = computed(() => flatItems.value.filter((i) => !i.disabled))
/**
 * The active destination. Kept separately from the model so the at-rest default (the first enabled
 * destination) can be shown without *emitting* — a parent that mounts the trio without `v-model`,
 * or with `null`, gets the default selection silently (v-model hygiene: a programmatic model change
 * is never echoed back; only a user selection emits). The model stays the single source of truth
 * whenever the parent provides one.
 */
const selected = ref<string | number | null>(model.value)
watch(model, (v) => (selected.value = v))
const selectedIndex = computed(() => Math.max(0, flatItems.value.findIndex((i) => i.value === selected.value)))
const selectedItem = computed(() => flatItems.value[selectedIndex.value])
if (selected.value === null && enabled.value[0]) selected.value = enabled.value[0].value
// The roving tab stop starts on the effective selection (plain mode never runs the glass mount's init).
focusIndex.value = selectedIndex.value

const routerLink = resolveRouterLink()
const tagOf = (item: NavItem) => {
  const { href, to, disabled } = item
  if (disabled) return 'button'
  if (to && routerLink) return routerLink
  return href || typeof to === 'string' ? 'a' : 'button'
}
const linkAttrsOf = (item: NavItem) => {
  const { href, to } = item
  const tag = tagOf(item)
  if (tag === 'button') return { type: 'button' }
  if (tag !== 'a') return { to }
  return { href: href ?? (to as string) }
}

/* ── geometry ──
 * The lens moves along the main axis (x, or y when vertical) and sits still on the cross axis.
 * Main-axis values are px from the list's left (top) edge; offsets are physical in both directions. */
interface Box {
  /** Start and length along the main axis. */
  x: number
  w: number
  /** Physical offset of the destination in the list (for the face clips). */
  left: number
  top: number
}
let boxes: Box[] = []
/** Lens length along the main axis and across it, and its offset on the cross axis. */
let lensW = 0
let lensH = 0
let crossStart = 0
let listW = 0
let listH = 0
/** The list's offset inside the FRAME (the rail's header, the drawer's title sit above it): the
 * floating lens and its shadow are frame children, so their painted coordinates add it. */
let frameDX = 0
let frameDY = 0

function measure() {
  const host = list.value
  if (!host) return
  itemEls.value.length = flatItems.value.length
  faceEls.value.length = flatItems.value.length
  const v = vertical.value
  boxes = itemEls.value.map((el) => ({
    x: v ? el.offsetTop : el.offsetLeft,
    w: v ? el.offsetHeight : el.offsetWidth,
    left: el.offsetLeft,
    top: el.offsetTop,
  }))
  const sel = itemEls.value[selectedIndex.value]
  if (!sel) return
  lensW = v ? sel.offsetHeight : sel.offsetWidth
  lensH = v ? sel.offsetWidth : sel.offsetHeight
  crossStart = v ? sel.offsetLeft : sel.offsetTop
  listW = host.clientWidth
  listH = host.clientHeight
  const frame = root.value?.querySelector<HTMLElement>('.wk-glass-nav__frame')
  if (frame) {
    const fb = frame.getBoundingClientRect()
    const lb = host.getBoundingClientRect()
    frameDX = lb.left - fb.left
    frameDY = lb.top - fb.top
  }
}
const boxAt = (i: number): Box => boxes[i] ?? { x: 0, w: lensW, left: 0, top: 0 }
const minX = () => Math.min(...boxes.map((b) => b.x))
const maxX = () => Math.max(...boxes.map((b) => b.x + b.w)) - lensW

/* ── springs, painted straight to CSS variables (no re-render per frame) ── */
const xSim = new SpringSimulation(MOVE, 0, { restDelta: 0.05, restSpeed: 2 })
const liftSim = new SpringSimulation(LIFT, 0, { restDelta: 0.001, restSpeed: 0.01 })
let raf = 0
let last = 0

function rr(x: number, y: number, w: number, h: number, r: number): string {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2))
  return (
    `M${x + rad} ${y}H${x + w - rad}A${rad} ${rad} 0 0 1 ${x + w} ${y + rad}V${y + h - rad}` +
    `A${rad} ${rad} 0 0 1 ${x + w - rad} ${y + h}H${x + rad}A${rad} ${rad} 0 0 1 ${x} ${y + h - rad}V${y + rad}A${rad} ${rad} 0 0 1 ${x + rad} ${y}Z`
  )
}

function paint() {
  const el = root.value
  if (!el || !lensW) return
  const pos = xSim.position
  const lift = liftSim.position
  // The lens grows with the lift. Reduced motion: nothing scales or stretches; the glass fades in
  // at its lifted size (its size is a design choice, not motion) while the pill stays put.
  const g = reduced.value ? 0 : Math.max(0, lift)
  const gs = reduced.value ? (lift > 0.001 ? 1 : 0) : g
  // It stretches along its travel and narrows across it.
  const stretch = reduced.value ? 0 : Math.min(0.2, Math.abs(xSim.velocity) / 5000)
  const size = bubbleSize.value
  const growBy = size === 'inset' ? INSET_GROW : size === 'onset' ? crossStart : crossStart + OUTSET_OVERHANG
  // Along the list the stretch shares the growth's layout budget (`lensDragScale`): the glass is
  // only ever drawn 1:1 or smaller, never upscaled — upscaling a backdrop-filtered element blurred
  // its rim into a halo and smeared its map while the bubble moved fast.
  const sMain = lensDragScale(lensW, growBy, gs, stretch)
  const sCross = (1 + (gs * growBy * 2) / lensH) * (1 - stretch * 0.5)
  // The lens at rest, physical: left/top, width/height and scale — in LIST coordinates (the pill
  // and the face clips live here) and in FRAME coordinates (the floating lens and its shadow,
  // which sit beside the fixed panel, offset by whatever the panel renders above the list).
  const v = vertical.value
  const x = v ? crossStart : pos
  const y = v ? pos : crossStart
  const w = v ? lensH : lensW
  const h = v ? lensW : lensH
  const sx = v ? sCross : sMain
  const sy = v ? sMain : sCross
  const sc = scroller.value
  const ox = sc?.scrollLeft ?? 0
  const oy = sc?.scrollTop ?? 0
  const s = el.style
  s.setProperty('--_lx', `${x}px`)
  s.setProperty('--_lt', `${y}px`)
  // The frame-side lens and shadow and the in-list decorations all track the content: the lens and
  // the shadow are positioned here (content px minus the scroll), the pill and the copy subtract
  // the offset in CSS (`--_ox/--_oy`) so their box math keeps using content coordinates.
  s.setProperty('--_ox', `${ox}px`)
  s.setProperty('--_oy', `${oy}px`)
  s.setProperty('--_fx', `${x + frameDX - ox}px`)
  s.setProperty('--_fy', `${y + frameDY - oy}px`)
  s.setProperty('--_lw', `${w}px`)
  s.setProperty('--_lh', `${h}px`)
  s.setProperty('--_sx', String(sx))
  s.setProperty('--_sy', String(sy))
  // The glass lens is laid out at its lifted size and scaled down from it, so when lifted (the only
  // time it shows) it is drawn 1:1. Upscaling a backdrop-filtered element blurs its rim into a halo
  // over the neighbouring destinations and stretches its refraction map out of shape. An inset lens
  // settles smaller than its rest size, so it is laid out at rest size: it too only ever scales down.
  const grow = Math.max(0, growBy)
  s.setProperty('--_grow', `${grow}px`)
  s.setProperty('--_gx', String((w * sx) / (w + grow * 2)))
  s.setProperty('--_gy', String((h * sy) / (h + grow * 2)))
  s.setProperty('--_lift', String(Math.min(1, Math.max(0, lift))))
  // A convex lens magnifies the destination only when it is at least its size: an inset lens
  // settles inside it, and a magnified destination would outgrow it and lose its label's edges to
  // the rim (its rim still bends what is under it). Minifying always fits.
  const magnify = growBy >= 0 ? MAGNIFY : 0
  // Along the list (--_mag) and across it (--_mag-across): the same, except for a saddle. Convex
  // along the list and concave across it (`saddle`) widens the destination and flattens it; the
  // inverse narrows it and stretches it tall.
  const curvature = props.curvature
  const magnified = 1 + g * magnify
  const minified = 1 - g * MINIFY
  const along = curvature === 'concave' || curvature === 'lip' || curvature === 'saddle-inverse' ? minified : magnified
  const across = curvature === 'saddle' ? minified : curvature === 'saddle-inverse' ? magnified : along
  s.setProperty('--_mag', String(along))
  s.setProperty('--_mag-across', String(across))
  // The lens as drawn (scaled about its centre), in list coordinates.
  const lw = w * sx
  const lh = h * sy
  const lx = x + (w - lw) / 2
  const ly = y + (h - lh) / 2
  const r = Math.min(lw, lh) / 2
  s.setProperty('--_clip', `inset(${ly}px ${listW - lx - lw}px ${listH - ly - lh}px ${lx}px round ${r}px)`)
  // The plain faces get a lens-shaped hole (even-odd), so the magnified copy never overlaps them.
  faceEls.value.forEach((face, i) => {
    const { left: ox, top: oy } = boxAt(i)
    const outer = `M${-ox - 50} ${-oy - 50}H${listW - ox + 50}V${listH - oy + 50}H${-ox - 50}Z`
    face.style.clipPath = `path(evenodd, "${outer}${rr(lx - ox, ly - oy, lw, lh, r)}")`
  })
}

function frame() {
  // performance.now(), not the rAF timestamp: that is the frame's start and can precede the time
  // the loop was kicked, and a negative dt makes a spring diverge.
  const now = performance.now()
  const dt = Math.min(0.064, Math.max(0, (now - last) / 1000))
  last = now
  const a = xSim.step(dt)
  const b = liftSim.step(dt)
  paint()
  raf = a || b ? requestAnimationFrame(frame) : 0
}
function kick() {
  paint() // jumps (reduced motion, resize) show at once; springs continue in frames
  if (typeof requestAnimationFrame === 'undefined') return
  if (!raf) {
    last = performance.now()
    raf = requestAnimationFrame(frame)
  }
}
function moveLensTo(i: number, spring: SpringConfig, jump = false) {
  // The single choke point for every spring start: plain mode has no lens, so a selection, a
  // cancel or the drawer's exposed measure() must not start the spring and a rAF loop that
  // no-op-paints against the missing glass root until the spring rests.
  if (!isGlass.value) return
  const b = boxes[i]
  if (!b) return
  if (b.w !== lensW) lensW = b.w // destinations normally share one size; a different one resizes the lens
  if (jump || reduced.value) xSim.jumpTo(b.x)
  else {
    xSim.config = spring
    xSim.setTarget(b.x)
  }
  kick()
}
function setLift(on: boolean) {
  liftSim.config = on ? LIFT : DROP
  liftSim.setTarget(on ? 1 : 0)
  kick()
}

/* ── selection ── */
/** The spring for the next lens move (a drop settles, a tap moves). */
let nextSpring: SpringConfig | null = null

function select(index: number, focus = true) {
  const item = flatItems.value[index]
  if (!item || item.disabled) return
  focusIndex.value = index
  if (item.value !== model.value) {
    model.value = item.value // the watch syncs `selected`
    emit('select', item)
  } else {
    emit('reselect', item)
  }
  if (focus) itemEls.value[index]?.focus()
}

function nextEnabled(from: number, step: 1 | -1): number {
  const n = flatItems.value.length
  for (let k = 1; k <= n; k++) {
    const i = (from + step * k + n) % n
    if (!flatItems.value[i]?.disabled) return i
  }
  return from
}

function onKeydown(e: KeyboardEvent, index: number) {
  // The arrows along the list move (a vertical list leaves ←/→ alone, as the tabs do).
  const rtl = !vertical.value && getDirection(list.value) === 'rtl'
  const next = vertical.value ? 'ArrowDown' : 'ArrowRight'
  const prev = vertical.value ? 'ArrowUp' : 'ArrowLeft'
  let target: number | null = null
  if (e.key === next) target = nextEnabled(index, rtl ? -1 : 1)
  else if (e.key === prev) target = nextEnabled(index, rtl ? 1 : -1)
  else if (e.key === 'Home') target = nextEnabled(-1, 1)
  else if (e.key === 'End') target = nextEnabled(flatItems.value.length, -1)
  if (target === null) return
  e.preventDefault()
  focusIndex.value = target
  // The selection travels as visibly as a click's: lift, spring across, drop on arrival.
  if (target !== selectedIndex.value) liftForTravel()
  select(target)
}

/** A mouse click travels like a tap: the lens lifts into glass on the way and drops on arrival
 * (a touch press already lifted it on pointerdown). A keyboard selection moves the lens just as
 * invisibly — at rest the glass is transparent (the resting pill shows) — so they share this:
 * lift, let the lens spring across, drop when the tap's travel would settle. */
let dropTimer: ReturnType<typeof setTimeout> | undefined
function liftForTravel() {
  // Glass vocabulary: the lens lifts into clear glass on its way across. Plain mode has no lens
  // (no springs run — a lift here would start a rAF loop painting against no glass root).
  if (!isGlass.value || reduced.value) return
  setLift(true)
  clearTimeout(dropTimer)
  dropTimer = setTimeout(() => !press && !dragging.value && setLift(false), 200)
}
function onItemClick(e: MouseEvent, index: number) {
  const item = flatItems.value[index]
  // A link opened elsewhere (new tab / window / download) is not a selection.
  if (tagOf(item!) !== 'button' && (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)) return
  if (lastPointer === 'mouse' && e.detail > 0 && index !== selectedIndex.value) liftForTravel()
  select(index)
}
watch(selectedIndex, (i) => {
  focusIndex.value = i
  const spring = nextSpring ?? MOVE
  nextSpring = null
  // A drag in progress owns the lens; it settles on release.
  if (!dragging.value) moveLensTo(i, spring)
})

/* ── drag the lens ── */
// Along the list; a swipe across it is left to the page (it scrolls).
let drag = createDragSession({ axis: vertical.value ? 'y' : 'x' })
let press: { index: number; grab: number } | null = null
/** Where the pointer puts the lens. Release decides from this, not from the spring, which may lag a frame behind a flick. */
let dragTarget = 0

/** The pointer along the main axis in list coordinates (corrects for a scaled panel). */
function localX(e: PointerEvent): number {
  const host = list.value!
  const sc = scroller.value
  const r = host.getBoundingClientRect()
  return vertical.value
    ? ((e.clientY - r.top) * host.offsetHeight) / (r.height || 1) + (sc?.scrollTop ?? 0)
    : ((e.clientX - r.left) * host.offsetWidth) / (r.width || 1) + (sc?.scrollLeft ?? 0)
}
function lensTargetFor(px: number, grab: number): number {
  const raw = px - grab - lensW / 2
  const lo = minX()
  const hi = maxX()
  if (raw < lo) return lo + rubberBand(raw - lo)
  if (raw > hi) return hi + rubberBand(raw - hi)
  return raw
}
/** The enabled destination whose centre is nearest the lens centre (ties go to the leading one). */
function nearestItem(): number {
  const c = dragTarget + lensW / 2
  let best = selectedIndex.value
  let bestD = Infinity
  boxes.forEach((b, i) => {
    if (flatItems.value[i]?.disabled) return
    const d = Math.abs(b.x + b.w / 2 - c)
    if (d < bestD - 0.5) {
      best = i
      bestD = d
    }
  })
  return best
}

let lastPointer = ''
function onPointerDown(e: PointerEvent) {
  lastPointer = e.pointerType
  if (!props.draggable || !ready.value || (e.pointerType === 'mouse' && e.button !== 0)) return
  const el = (e.target as Element).closest<HTMLElement>('.wk-glass-nav__item')
  const index = el ? itemEls.value.indexOf(el) : -1
  if (index < 0 || flatItems.value[index]?.disabled) return
  if (!drag.start(e)) return // one pointer owns the gesture
  const px = localX(e)
  const onLens = index === selectedIndex.value
  // Grabbing the lens keeps the grab point under the pointer; elsewhere the lens heads for the pointer.
  press = { index, grab: onLens ? px - (xSim.position + lensW / 2) : 0 }
  if (e.pointerType !== 'mouse') {
    pressed.value = true
    setLift(true)
    if (!onLens) {
      xSim.config = MOVE
      if (reduced.value) xSim.jumpTo(lensTargetFor(px, 0))
      else xSim.setTarget(lensTargetFor(px, 0))
      kick()
    }
  }
}

function onPointerMove(e: PointerEvent) {
  const m = drag.move(e)
  if (!m || !press) return
  if (m.phase === 'rejected') return cancelPress() // a swipe across the list: the page scrolls
  if (m.phase !== 'dragging') return
  if (m.started) {
    list.value?.setPointerCapture?.(e.pointerId)
    dragging.value = true
    pressed.value = true
    setLift(true)
  }
  const target = lensTargetFor(localX(e), press.grab)
  dragTarget = target
  // Direct manipulation: the lens follows the pointer even under reduced motion.
  if (reduced.value) xSim.jumpTo(target)
  else {
    xSim.config = CHASE
    xSim.setTarget(target)
  }
  kick()
}

function onPointerUp(e: PointerEvent) {
  const release = drag.end(e)
  if (!press) return
  press = null
  pressed.value = false
  setLift(false)
  if (!release) {
    // A tap: the click that follows selects the destination (and moves the lens there). If no click
    // comes (released off the destination), the lens must not stay where it headed: re-aim it.
    setTimeout(() => {
      if (!press && !dragging.value) moveLensTo(selectedIndex.value, MOVE)
    }, 0)
    return
  }
  // The click after a drag would select the destination the drag started on.
  suppressNextClick(list.value)
  dragging.value = false
  const target = nearestItem()
  if (target === selectedIndex.value) moveLensTo(target, SETTLE)
  else {
    nextSpring = SETTLE
    // Focus follows only if it was already in the list (a mouse press focuses the destination). A
    // touch drag never focused anything, and focusing from script then would draw the keyboard ring.
    select(target, !!list.value?.contains(document.activeElement))
  }
}

/** The list scrolled (wheel, or focus moved an item in): the decorations re-align to the content. */
function onScroll() {
  paint()
}

/** pointercancel / lostpointercapture / a swipe across the list: snap back, never commit. */
function cancelPress(e?: PointerEvent) {
  if (e) drag.cancel(e)
  else drag.cancel()
  if (!press && !dragging.value) return
  press = null
  dragging.value = false
  pressed.value = false
  setLift(false)
  moveLensTo(selectedIndex.value, SETTLE)
}

/* ── lifecycle ── */
let resizeObserver: ResizeObserver | undefined

/* ── the Material half ──
 * Plain mode shares every semantic above but none of the glass machinery: no springs run, the
 * destinations carry the M3 pill and the kit's ripple (confined to the indicator, as M3 does),
 * attached to the rendered indicators and re-attached when the destinations change. */
const rippleDetachers: Array<() => void> = []
function attachPlainRipples() {
  while (rippleDetachers.length) rippleDetachers.pop()!()
  if (isGlass.value || !list.value) return
  itemEls.value.forEach((el, i) => {
    const indicator = el?.querySelector<HTMLElement>('.wk-nav-item__indicator')
    if (!indicator) return
    rippleDetachers.push(attachRipple(indicator, { disabled: () => !config.ripple || !!flatItems.value[i]?.disabled }))
  })
}

function remeasure(jump: boolean) {
  measure()
  if (!dragging.value) moveLensTo(selectedIndex.value, MOVE, jump)
  else paint()
}
/** The boxes must track EVERY layout change — the fold eases the row heights, a width morph
 * changes them — but the list's own box doesn't change during a fold, so the destinations
 * themselves are observed too. Their callbacks re-measure and retarget the lens's spring, so the
 * pill, the bubble and the face holes follow the animating rows and settle on them exactly. */
const observed = new Set<HTMLElement>()
function observeItems() {
  if (!resizeObserver) return
  for (const el of itemEls.value) {
    if (el && !observed.has(el)) {
      resizeObserver.observe(el)
      observed.add(el)
    }
  }
}
onMounted(() => {
  // Plain mode: no engine to start — the Material ripple only (no observer, no springs, no lens).
  if (!isGlass.value) {
    attachPlainRipples()
    return
  }
  focusIndex.value = selectedIndex.value
  remeasure(true)
  ready.value = true
  if (list.value && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => remeasure(false))
    resizeObserver.observe(list.value)
    observeItems()
  }
})
/** Flipping the mode at runtime: plain → glass measures and starts the engine; glass → plain
 * stands the engine down (the lens DOM unmounts with the branch) and attaches the ripple. */
watch(isGlass, (on) =>
  nextTick(() => {
    if (on) {
      // the plain indicators (and their ripples) are gone with the branch
      while (rippleDetachers.length) rippleDetachers.pop()!()
      remeasure(true)
      ready.value = true
      if (list.value && typeof ResizeObserver !== 'undefined' && !resizeObserver) {
        resizeObserver = new ResizeObserver(() => remeasure(false))
        resizeObserver.observe(list.value)
      }
      observeItems()
    } else {
      ready.value = false
      cancelPress()
      attachPlainRipples()
    }
  }))
/**
 * What the items put on screen, as a value: an inline `:items="[…]"` is a new array on every render
 * of the parent (a selection re-renders it), and remeasuring then jumped the lens to the new
 * destination instead of letting it slide there. Only a real change remeasures.
 */
/** Flat index of section `si`'s `j`th destination (the template's loops index the flat list). */
const flatOf = (si: number, j: number): number => (sectionHeads.value[si] ?? 0) + j
const itemsKey = computed(() => JSON.stringify(flatItems.value.map((i) => [i.value, i.label, i.icon ?? null, i.badge ?? null, !!i.disabled])))
watch([itemsKey, layout, () => props.variant], () =>
  nextTick(() => {
    if (isGlass.value) {
      remeasure(true)
      observeItems() // the fold's re-render can build fresh elements: observe the new ones
    } else {
      attachPlainRipples()
    }
  }))
// The lens's size and shape are painted (--_grow, --_mag…): repaint when they change at rest.
watch([() => props.curvature, bubbleSize], () => nextTick(paint))
watch(vertical, (v) => {
  cancelPress()
  drag = createDragSession({ axis: v ? 'y' : 'x' })
})
onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  clearTimeout(dropTimer)
  if (raf) cancelAnimationFrame(raf)
  while (rippleDetachers.length) rippleDetachers.pop()!()
})

defineExpose({ measure: () => remeasure(true) })
</script>

<template>
  <!-- The MATERIAL mode (`glass` resolves to null): plain DOM — the M3 pill, the kit's ripple, no
       glass engine, no `WGlass`, no glass class. Selection, keyboard and link semantics are shared
       with the glass branch below (this component owns them once). -->
  <div
    v-if="!isGlass"
    ref="list"
    :class="[
      'wk-nav-items',
      `wk-nav-items--${variant}`,
      `wk-nav-items--${layout}`,
      { [`wk-nav-items--align-${align}`]: !vertical && align !== 'center' },
    ]"
  >
    <slot name="before-list" />
    <component
      :is="tagOf(item)"
      v-for="(item, i) in items"
      :id="`wk-nav-item-${uid}-${i}`"
      :key="item.value"
      :ref="(el: unknown) => setItemEl(i, el)"
      v-bind="linkAttrsOf(item)"
      class="wk-nav-item"
      :class="[`wk-nav-item--${variant}`, { 'wk-nav-item--inline': layout === 'inline', 'wk-nav-item--active': i === selectedIndex }]"
      :aria-current="i === selectedIndex ? 'page' : undefined"
      :aria-disabled="item.disabled ? 'true' : undefined"
      :tabindex="!item.disabled && i === focusIndex ? 0 : -1"
      @click="onItemClick($event, i)"
      @keydown="onKeydown($event, i)"
    >
      <slot name="item" :item="item" :active="i === selectedIndex">
        <span class="wk-nav-item__indicator">
          <WBadge
            class="wk-nav-item__icon"
            :dot="item.badge === true"
            :content="typeof item.badge === 'boolean' ? undefined : item.badge"
            :hidden="item.badge === undefined || item.badge === false"
            :label="item.badgeLabel"
          >
            <span v-if="item.icon" class="wk-nav-item__svg" aria-hidden="true" v-html="i === selectedIndex && item.activeIcon ? item.activeIcon : item.icon" />
          </WBadge>
          <span v-if="layout === 'inline'" class="wk-nav-item__label">{{ item.label }}</span>
        </span>
        <span v-if="layout !== 'inline'" class="wk-nav-item__label">{{ item.label }}</span>
      </slot>
    </component>
    <div
      v-for="(section, si) in sections"
      :key="`section-${si}`"
      class="wk-nav-items__section"
      :role="section.label ? 'group' : undefined"
      :aria-labelledby="section.label ? `wk-nav-section-${uid}-${si}` : undefined"
    >
      <hr v-if="si > 0 || items.length" class="wk-nav-items__divider" aria-hidden="true" />
      <h3 v-if="section.label" :id="`wk-nav-section-${uid}-${si}`" class="wk-nav-items__section-label">{{ section.label }}</h3>
      <component
        :is="tagOf(item)"
        v-for="(item, j) in section.items"
        :id="`wk-nav-item-${uid}-${flatOf(si, j)}`"
        :key="item.value"
        :ref="(el: unknown) => setItemEl(flatOf(si, j), el)"
        v-bind="linkAttrsOf(item)"
        class="wk-nav-item"
        :class="[`wk-nav-item--${variant}`, { 'wk-nav-item--inline': layout === 'inline', 'wk-nav-item--active': flatOf(si, j) === selectedIndex }]"
        :aria-current="flatOf(si, j) === selectedIndex ? 'page' : undefined"
        :aria-disabled="item.disabled ? 'true' : undefined"
        :tabindex="!item.disabled && flatOf(si, j) === focusIndex ? 0 : -1"
        @click="onItemClick($event, flatOf(si, j))"
        @keydown="onKeydown($event, flatOf(si, j))"
      >
        <slot name="item" :item="item" :active="flatOf(si, j) === selectedIndex">
          <span class="wk-nav-item__indicator">
            <WBadge
              class="wk-nav-item__icon"
              :dot="item.badge === true"
              :content="typeof item.badge === 'boolean' ? undefined : item.badge"
              :hidden="item.badge === undefined || item.badge === false"
              :label="item.badgeLabel"
            >
              <span v-if="item.icon" class="wk-nav-item__svg" aria-hidden="true" v-html="flatOf(si, j) === selectedIndex && item.activeIcon ? item.activeIcon : item.icon" />
            </WBadge>
            <span v-if="layout === 'inline'" class="wk-nav-item__label">{{ item.label }}</span>
          </span>
          <span v-if="layout !== 'inline'" class="wk-nav-item__label">{{ item.label }}</span>
        </slot>
      </component>
    </div>
    <slot name="after-list" />
    <slot />
  </div>
  <!-- The GLASS mode: the engine renders only on a resolved tint. -->
  <div
    v-else
    ref="root"
    :class="[
      'wk-glass-nav',
      `wk-glass-nav--${variant}`,
      `wk-glass-nav--${layout}`,
      {
        'wk-glass-nav--vertical': vertical,
        [`wk-glass-nav--align-${align}`]: !vertical && align !== 'center',
        'wk-glass-nav--pressed': pressed,
        'wk-glass-nav--dragging': dragging,
        'wk-glass-nav--draggable': draggable,
        'wk-glass-nav--concave': curvature === 'concave',
        'wk-glass-nav--saddle': curvature === 'saddle',
        'wk-glass-nav--saddle-inverse': curvature === 'saddle-inverse',
      },
      `wk-glass-nav--bubble-${bubbleSize}`,
    ]"
    :data-ready="ready ? '' : undefined"
  >
    <!-- The frame holds the fixed panel and, beside it (not inside), the floating lens: the panel's
         backdrop-filter makes it a backdrop root, so a lens inside it could not see past the panel's
         edges when it lifts over them. -->
    <div class="wk-glass-nav__frame">
      <WGlass class="wk-glass-nav__bar" :radius="panelMapRadius" :bezel="16" :thickness="24" :tint="panelTint">
        <slot name="before-list" />
        <div
          ref="list"
          class="wk-glass-nav__list"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
          @pointercancel="cancelPress"
          @lostpointercapture.self="cancelPress"
        >
          <span class="wk-glass-nav__pill" aria-hidden="true" />
          <!-- The scroll box holds the real destinations only: the pill and the copy stay outside it
               so their motion never adds scrollable overflow (they re-align via --_ox/--_oy). -->
          <div ref="scroller" class="wk-glass-nav__scroll" @scroll="onScroll">
          <component
            :is="tagOf(item)"
            v-for="(item, i) in items"
            :id="`wk-nav-item-${uid}-${i}`"
            :key="item.value"
            :ref="(el: unknown) => setItemEl(i, el)"
            v-bind="linkAttrsOf(item)"
            class="wk-glass-nav__item"
            :class="{ 'wk-glass-nav__item--active': i === selectedIndex }"
            :aria-current="i === selectedIndex ? 'page' : undefined"
            :aria-disabled="item.disabled ? 'true' : undefined"
            :tabindex="!item.disabled && i === focusIndex ? 0 : -1"
            @click="onItemClick($event, i)"
            @keydown="onKeydown($event, i)"
          >
            <span :ref="(el: unknown) => setFaceEl(i, el)" class="wk-glass-nav__face">
              <slot name="item" :item="item" :active="i === selectedIndex">
                <WBadge
                  class="wk-glass-nav__icon"
                  :dot="item.badge === true"
                  :content="typeof item.badge === 'boolean' ? undefined : item.badge"
                  :hidden="item.badge === undefined || item.badge === false"
                  :label="item.badgeLabel"
                >
                  <span v-if="item.icon" class="wk-glass-nav__svg" aria-hidden="true" v-html="i === selectedIndex && item.activeIcon ? item.activeIcon : item.icon" />
                </WBadge>
                <span class="wk-glass-nav__label">{{ item.label }}</span>
              </slot>
            </span>
          </component>
          <div
            v-for="(section, si) in sections"
            :key="`section-${si}`"
            class="wk-glass-nav__section"
            :role="section.label ? 'group' : undefined"
            :aria-labelledby="section.label ? `wk-nav-section-${uid}-${si}` : undefined"
          >
            <hr v-if="si > 0 || items.length" class="wk-glass-nav__divider" aria-hidden="true" />
            <h3 v-if="section.label" :id="`wk-nav-section-${uid}-${si}`" class="wk-glass-nav__section-label">{{ section.label }}</h3>
            <component
              :is="tagOf(item)"
              v-for="(item, j) in section.items"
              :id="`wk-nav-item-${uid}-${flatOf(si, j)}`"
              :key="item.value"
              :ref="(el: unknown) => setItemEl(flatOf(si, j), el)"
              v-bind="linkAttrsOf(item)"
              class="wk-glass-nav__item"
              :class="{ 'wk-glass-nav__item--active': flatOf(si, j) === selectedIndex }"
              :aria-current="flatOf(si, j) === selectedIndex ? 'page' : undefined"
              :aria-disabled="item.disabled ? 'true' : undefined"
              :tabindex="!item.disabled && flatOf(si, j) === focusIndex ? 0 : -1"
              @click="onItemClick($event, flatOf(si, j))"
              @keydown="onKeydown($event, flatOf(si, j))"
            >
              <span :ref="(el: unknown) => setFaceEl(flatOf(si, j), el)" class="wk-glass-nav__face">
                <slot name="item" :item="item" :active="flatOf(si, j) === selectedIndex">
                  <WBadge
                    class="wk-glass-nav__icon"
                    :dot="item.badge === true"
                    :content="typeof item.badge === 'boolean' ? undefined : item.badge"
                    :hidden="item.badge === undefined || item.badge === false"
                    :label="item.badgeLabel"
                  >
                    <span v-if="item.icon" class="wk-glass-nav__svg" aria-hidden="true" v-html="flatOf(si, j) === selectedIndex && item.activeIcon ? item.activeIcon : item.icon" />
                  </WBadge>
                  <span class="wk-glass-nav__label">{{ item.label }}</span>
                </slot>
              </span>
            </component>
          </div>
          <slot />
          <!-- The selected look, clipped to the lens (decorative: the real destinations carry the
               semantics). The tint lives on the faces, so the copied headlines keep their colour. -->
          </div>
          <div class="wk-glass-nav__copy" aria-hidden="true">
            <div class="wk-glass-nav__copy-track">
              <component :is="tagOf(item)" v-for="(item, i) in items" :key="item.value" class="wk-glass-nav__item" :class="{ 'wk-glass-nav__item--active': i === selectedIndex }" tabindex="-1" aria-hidden="true">
                <span class="wk-glass-nav__face">
                  <slot name="item" :item="item" :active="i === selectedIndex">
                    <WBadge class="wk-glass-nav__icon" :dot="item.badge === true" :content="typeof item.badge === 'boolean' ? undefined : item.badge" :hidden="item.badge === undefined || item.badge === false" :label="item.badgeLabel">
                      <span v-if="item.icon" class="wk-glass-nav__svg" aria-hidden="true" v-html="i === selectedIndex && item.activeIcon ? item.activeIcon : item.icon" />
                    </WBadge>
                    <span class="wk-glass-nav__label">{{ item.label }}</span>
                  </slot>
                </span>
              </component>
              <div v-for="(section, si) in sections" :key="`copy-section-${si}`" class="wk-glass-nav__section">
                <hr v-if="si > 0 || items.length" class="wk-glass-nav__divider" aria-hidden="true" />
                <h3 v-if="section.label" class="wk-glass-nav__section-label">{{ section.label }}</h3>
                <component :is="tagOf(item)" v-for="(item, j) in section.items" :key="item.value" class="wk-glass-nav__item" :class="{ 'wk-glass-nav__item--active': flatOf(si, j) === selectedIndex }" tabindex="-1" aria-hidden="true">
                  <span class="wk-glass-nav__face">
                    <slot name="item" :item="item" :active="flatOf(si, j) === selectedIndex">
                      <WBadge class="wk-glass-nav__icon" :dot="item.badge === true" :content="typeof item.badge === 'boolean' ? undefined : item.badge" :hidden="item.badge === undefined || item.badge === false" :label="item.badgeLabel">
                        <span v-if="item.icon" class="wk-glass-nav__svg" aria-hidden="true" v-html="flatOf(si, j) === selectedIndex && item.activeIcon ? item.activeIcon : item.icon" />
                      </WBadge>
                      <span class="wk-glass-nav__label">{{ item.label }}</span>
                    </slot>
                  </span>
                </component>
              </div>
            </div>
          </div>
        </div>
        <slot name="after-list" />
      </WGlass>
      <!-- The lifted bubble's shadow: a sibling, as the lens's feathered mask would clip its own. -->
      <span class="wk-glass-nav__shadow" aria-hidden="true" />
      <!-- The FLOATING glass: a soft-edged dome, as iOS 26's — the glass tabs' lens, the same four
           material configurations verbatim (convex circle, dish, lip, saddles). -->
      <WGlass v-if="curvature === 'concave'" as="span" class="wk-glass-nav__lens" aria-hidden="true" :radius="999" :bezel="16" :feather="0.6" :material="CONCAVE" tint="none" />
      <WGlass v-else-if="curvature === 'lip'" as="span" class="wk-glass-nav__lens" aria-hidden="true" :radius="999" :bezel="16" :feather="0.6" :material="LIP" :zoom="LIP_ZOOM" tint="none" />
      <WGlass
        v-else-if="curvature === 'saddle' || curvature === 'saddle-inverse'"
        as="span"
        class="wk-glass-nav__lens"
        aria-hidden="true"
        :radius="999"
        :bezel="SADDLE_BEZEL"
        :feather="0.6"
        :material="SADDLE"
        :saddle="(curvature === 'saddle') !== vertical ? 'x' : 'y'"
        :saddle-corner="curvature === 'saddle' ? 'outward' : 'direct'"
        tint="none"
      />
      <WGlass v-else as="span" class="wk-glass-nav__lens" edge="magnify" aria-hidden="true" :radius="999" surface="convex-circle" :bezel="24" :thickness="18" :min-scale="0.5" :blur="0" :specular="0.75" :feather="0.6" :dispersion="0.3" tint="none" />
    </div>
  </div>
</template>

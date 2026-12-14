<script setup lang="ts">
/**
 * WGlassTabs — Liquid Glass tabs: a floating glass capsule with a selection **lens**, modelled on
 * the iOS 26 tab bar.
 *
 * - Tap or click a tab to select it: the lens lifts into glass, springs over (stretching with its
 *   speed) and drops onto the new tab. A keyboard selection (arrows, Home/End, Enter in manual
 *   mode) and a panel swipe travel the same way — at rest the glass is invisible, so without the
 *   lift the move would read as nothing but the pill switching.
 * - Tabs share the width equally: 76 px each (the iOS item) when there is room, narrower on a small
 *   phone (labels ellipsize only when a word no longer fits); the bar never overflows.
 * - **Drag to select:** press the active tab (the lens) and drag. The lens lifts into clear glass,
 *   magnifies the tab under it and follows the pointer. Drop it on another tab to select that one
 *   (the nearest tab wins). Under a finger or pen the lens lifts as soon as it is touched (and heads
 *   for the finger when another tab is pressed); under a mouse a click stays a plain click and the
 *   lens lifts once the drag passes the slop. Past the first and last tab it rubber-bands. A
 *   vertical swipe still scrolls the page, and a cancelled gesture puts the lens back.
 * - The selected look lives inside the lens: every tab is drawn twice and the tinted copy is clipped
 *   to the lens, so a tab half under a moving lens is half tinted.
 * - Springs follow UIKit's measured tab bar: move 0.4 s / ζ 0.85, chase 0.15 s critical, settle
 *   0.5 s critical, lift 0.25 s critical, drop 0.36 s / ζ 0.6. Reduced motion: no scaling or
 *   stretching (the glass fades in at its lifted size), taps jump, a dragged lens still follows the
 *   pointer.
 * - `curvature`: `convex` (default) is a dome that magnifies the tab under it; `concave` a dish that
 *   shrinks it; `lip` the switch's profile — convex on the outside, concave in the middle, so the
 *   centre zooms out while the rim still refracts inward (the copy shrinks with the centre);
 *   `saddle` is convex from every direction (as iOS 26's lifted tab bubble reads): the
 *   rim bends inward at the round ends and the bar's edge lines wrap outward round the top, bottom
 *   and corners, while the tab under it widens along the bar and flattens across it.
 *   `saddle-inverse` is the classic saddle: concave along the bar (the ends bend outward, drawing
 *   the neighbouring tabs in) and convex across it (the top and bottom bend inward); the tab
 *   narrows and stretches tall, and the rim crosses from one bend to the other directly through
 *   each corner. A vertical bar turns both saddles with its travel. At rest every curvature shows
 *   the same soft pill.
 * - `bubble`: the lifted lens's size against the bar. `inset` settles inside the tab, `onset` reaches
 *   the bar's edge, `outset` rises past it. Default: `outset` for every curvature.
 *   Every size works with every curvature.
 * - `orientation="vertical"`: a vertical glass capsule on the leading side of the panel (as the
 *   visionOS tab bar), the lens slides up and down, ↑/↓ move, and a sideways swipe scrolls the page.
 *   Tabs are as wide as the widest one; icons sit beside their labels unless `iconLayout="stacked"`.
 * - WAI-ARIA tabs: one tab stop, ←/→ (mirrored in RTL; ↑/↓ when vertical), Home/End;
 *   `activation="manual"` needs Enter/Space. Dragging is an extra, never the only way (WCAG 2.5.7):
 *   a tap does the same.
 * - Panels: the default slot (or `panel-<value>` slots) renders the tab panel after the bar.
 *   `swipeable`: a horizontal swipe on the panel moves to the next / previous tab on touch (as
 *   WTabs'), while vertical swipes scroll the page.
 */
import { SpringSimulation, createDragSession, getDirection, lensDragScale, rubberBand, suppressNextClick, swipeIntent, type SpringConfig } from '@wavekit/core'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, useSlots, watch } from 'vue'
import { useReducedMotion } from '../../composables/useReducedMotion.ts'
import WGlass from '../WGlass/WGlass.vue'
import type { TabItem } from '../WTabs/types.ts'

defineOptions({ name: 'WGlassTabs' })

const props = withDefaults(
  defineProps<{
    items: TabItem[]
    /** Accessible name of the tab list. */
    label?: string
    activation?: 'auto' | 'manual'
    tint?: 'light' | 'dark' | 'none'
    /** Let the lens be dragged between tabs (default on). Taps always work. */
    draggable?: boolean
    /** `stacked`: icon above the label (a tab bar, 62 px). `inline`: one row (48 px). Default: stacked when items have icons (inline when vertical). */
    iconLayout?: 'stacked' | 'inline'
    /** `vertical`: the bar stands on the leading side of the panel and the lens moves up and down. */
    orientation?: 'horizontal' | 'vertical'
    /** A horizontal swipe on the panel switches tabs on touch (WTabs turns it on by default). */
    swipeable?: boolean
    /** Where a horizontal bar sits: `center` (default, as a tab bar), `start`, or `stretch` (full width, equal tabs). */
    align?: 'start' | 'center' | 'stretch'
    /** The lens's shape: `convex` (default) magnifies the tab under it through a dome; `concave` is a dish that shrinks it, and the selected pill sits sunk into the bar; `lip` is the switch's profile — convex on the outside, concave in the middle, so the centre zooms out while the rim still refracts inward; `saddle` is convex from every direction, the bar's edge lines wrapping outward round the rim; `saddle-inverse` is concave along the bar and convex across it, its corners crossing directly. */
    curvature?: 'convex' | 'concave' | 'lip' | 'saddle' | 'saddle-inverse'
    /** The lifted lens's size: `inset` (inside the tab), `onset` (its edge on the bar's edge) or `outset` (past the bar's edge). Default: `outset` for every curvature. */
    bubble?: 'inset' | 'onset' | 'outset'
  }>(),
  { curvature: 'convex', bubble: undefined, label: undefined, activation: 'auto', tint: 'light', draggable: true, iconLayout: undefined, orientation: 'horizontal', swipeable: false, align: 'center' },
)
// Unbound = the first enabled tab. The cast keeps `update:modelValue` typed as `string | number`.
const model = defineModel<string | number>({ default: undefined as unknown as string | number })
const emit = defineEmits<{ change: [value: string | number] }>()
defineSlots<{
  default?: (p: { item: TabItem; value: string | number }) => unknown
  tab?: (p: { item: TabItem; selected: boolean }) => unknown
  [key: `panel-${string}`]: (() => unknown) | undefined
}>()

/** UIKit-style spring: `response` (s) and damping fraction. */
function uikit(response: number, dampingFraction: number): SpringConfig {
  const w = (2 * Math.PI) / response
  return { stiffness: w * w, damping: 2 * dampingFraction * w, mass: 1 }
}
const MOVE = uikit(0.4, 0.85)
const CHASE = uikit(0.15, 1)
const SETTLE = uikit(0.5, 1)
const LIFT = uikit(0.25, 1)
const DROP = uikit(0.36, 0.6)
/**
 * The lifted lens's size (`bubble`), as growth on every side of the tab (px). `inset`: it settles
 * this much inside the tab. `onset`: it grows by the bar's padding (measured), so its edge lies on
 * the bar's edge. `outset`: this much further, past the bar's edge.
 * A minifying (concave) lens pulls whatever it overlaps inwards, so at `onset` and `outset` the
 * bar's edge shows inside the dish as a curve: what a dish does over an edge.
 */
const INSET_GROW = -2
const OUTSET_OVERHANG = 6
/** How much the convex copy magnifies, lifted (onset and outset: an inset lens is smaller than the tab, see paint). */
const MAGNIFY = 0.16
/** How much the concave copy shrinks, lifted; the dish's own lens (zoom 0.961) brings it to ≈ 0.9. */
const MINIFY = 0.06

const uid = useId()
const slots = useSlots()
const reduced = useReducedMotion()
const root = ref<HTMLElement | null>(null)
const list = ref<HTMLElement | null>(null)
// Indexed function refs: a `ref` array inside v-for is not guaranteed to follow item order.
const tabEls = { value: [] as HTMLElement[] }
const faceEls = { value: [] as HTMLElement[] }
function setTabEl(i: number, el: unknown) {
  if (el instanceof HTMLElement) tabEls.value[i] = el
}
function setFaceEl(i: number, el: unknown) {
  if (el instanceof HTMLElement) faceEls.value[i] = el
}
const focusIndex = ref(0)
const ready = ref(false)
const pressed = ref(false)
const dragging = ref(false)

const CONCAVE = { preset: 'clear', curvature: 'concave', thickness: 'regular', frost: 'none' } as const
/**
 * The lip lens (kube.io's switch profile, as `WSwitch glassCurvature "lip"`): a convex material —
 * its rim refracts inward like the dome's — with the whole-surface lens overridden to minify, so
 * the centre zooms out. Not a raw `surface="lip"`: at lens proportions that folds and the guard
 * flattens its rim (liquid-glass.md §9); composed, each half stays fold-free.
 */
const LIP = { preset: 'clear', curvature: 'convex', thickness: 'regular', frost: 'none' } as const
/** How much the lip lens's centre zooms out (the concave middle of the lip bezel). */
const LIP_ZOOM = 0.95
/** The saddle's rim band (px): wide enough to read as a lens along the bar, narrow enough that its
 * outward reach across the bar stays close to the bar's edge. */
const SADDLE_BEZEL = 16
/** The saddle lens: a clear convex material, its bend turned concave across the bar, or along it
 * for `saddle-inverse` (WGlass `saddle` names the convex axis). */
const SADDLE = { preset: 'clear', curvature: 'convex', thickness: 'regular', frost: 'none' } as const
const vertical = computed(() => props.orientation === 'vertical')
const bubbleSize = computed(() => props.bubble ?? 'outset')
/** Stacked icons make a tall column, so vertical bars default to inline icons (as WTabs). */
const layout = computed(() => props.iconLayout ?? (!vertical.value && props.items.some((i) => i.icon) ? 'stacked' : 'inline'))
/**
 * Corners concentric with the lens: its radius (half a 40 px / 54 px tab) plus the 4 px list padding.
 * A horizontal capsule is exactly that; a vertical one with round ends would cut the lens's corners
 * on the first and last tab.
 */
const barRadius = computed(() => (vertical.value ? (layout.value === 'stacked' ? 31 : 24) : 999))
const enabled = computed(() => props.items.filter((i) => !i.disabled))
const selectedIndex = computed(() => Math.max(0, props.items.findIndex((i) => i.value === model.value)))
const selectedItem = computed(() => props.items[selectedIndex.value])
if (model.value === undefined && enabled.value[0]) model.value = enabled.value[0].value

const tabId = (i: number) => `wk-glass-tab-${uid}-${i}`
const panelId = `wk-glass-tabpanel-${uid}`
const hasPanel = computed(() => !!selectedItem.value && !!(slots.default || slots[`panel-${selectedItem.value.value}`]))

/* ── geometry ──
 * The lens moves along the main axis (x, or y when vertical) and sits still on the cross axis.
 * Main-axis values are px from the list's left (top) edge; offsets are physical in both directions. */
interface Box {
  /** Start and length along the main axis. */
  x: number
  w: number
  /** Physical offset of the tab in the list (for the face clips). */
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

function measure() {
  const host = list.value
  if (!host) return
  tabEls.value.length = props.items.length
  faceEls.value.length = props.items.length
  const v = vertical.value
  boxes = tabEls.value.map((el) => ({
    x: v ? el.offsetTop : el.offsetLeft,
    w: v ? el.offsetHeight : el.offsetWidth,
    left: el.offsetLeft,
    top: el.offsetTop,
  }))
  const sel = tabEls.value[selectedIndex.value]
  if (!sel) return
  lensW = v ? sel.offsetHeight : sel.offsetWidth
  lensH = v ? sel.offsetWidth : sel.offsetHeight
  crossStart = v ? sel.offsetLeft : sel.offsetTop
  listW = host.clientWidth
  listH = host.clientHeight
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
  // at its lifted size (its size is a design choice, not motion) while the pill stays the tab's.
  const g = reduced.value ? 0 : Math.max(0, lift)
  const gs = reduced.value ? (lift > 0.001 ? 1 : 0) : g
  // It stretches along its travel and narrows across it.
  const stretch = reduced.value ? 0 : Math.min(0.2, Math.abs(xSim.velocity) / 5000)
  const size = bubbleSize.value
  const growBy = size === 'inset' ? INSET_GROW : size === 'onset' ? crossStart : crossStart + OUTSET_OVERHANG
  // Along the bar the stretch shares the growth's layout budget (`lensDragScale`): the glass is only
  // ever drawn 1:1 or smaller, never upscaled — upscaling a backdrop-filtered element blurred its
  // rim into a halo and smeared its map while the bubble moved fast.
  const sMain = lensDragScale(lensW, growBy, gs, stretch)
  const sCross = (1 + (gs * growBy * 2) / lensH) * (1 - stretch * 0.5)
  const pMain = (1 + (g * growBy * 2) / lensW) * (1 + stretch)
  const pCross = (1 + (g * growBy * 2) / lensH) * (1 - stretch * 0.5)
  // The lens at rest, physical: left/top, width/height and scale.
  const v = vertical.value
  const x = v ? crossStart : pos
  const y = v ? pos : crossStart
  const w = v ? lensH : lensW
  const h = v ? lensW : lensH
  const sx = v ? sCross : sMain
  const sy = v ? sMain : sCross
  const s = el.style
  s.setProperty('--_lx', `${x}px`)
  s.setProperty('--_lt', `${y}px`)
  s.setProperty('--_lw', `${w}px`)
  s.setProperty('--_lh', `${h}px`)
  s.setProperty('--_sx', String(sx))
  s.setProperty('--_sy', String(sy))
  s.setProperty('--_px', String(v ? pCross : pMain))
  s.setProperty('--_py', String(v ? pMain : pCross))
  // The glass lens is laid out at its lifted size and scaled down from it, so when lifted (the only
  // time it shows) it is drawn 1:1. Upscaling a backdrop-filtered element blurs its rim into a halo
  // over the neighbouring tabs and stretches its refraction map out of shape. An inset lens settles
  // smaller than its rest size, so it is laid out at rest size: it too only ever scales down.
  const grow = Math.max(0, growBy)
  s.setProperty('--_grow', `${grow}px`)
  s.setProperty('--_gx', String((w * sx) / (w + grow * 2)))
  s.setProperty('--_gy', String((h * sy) / (h + grow * 2)))
  s.setProperty('--_lift', String(Math.min(1, Math.max(0, lift))))
  // A convex lens magnifies the tab only when it is at least the tab's size: an inset lens settles
  // inside the tab, and a magnified tab would outgrow it and lose its label's edges to the rim (its
  // rim still bends what is under it). Minifying always fits.
  const magnify = growBy >= 0 ? MAGNIFY : 0
  // Along the bar (--_mag) and across it (--_mag-across): the same, except for a saddle. Convex
  // along the bar and concave across it (`saddle`) widens the tab and flattens it; the inverse
  // narrows it and stretches it tall.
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
  const b = boxes[i]
  if (!b) return
  if (b.w !== lensW) lensW = b.w // tabs normally share one width; a different one resizes the lens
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
  const item = props.items[index]
  if (!item || item.disabled) return
  focusIndex.value = index
  if (item.value !== model.value) {
    model.value = item.value
    emit('change', item.value)
  }
  if (focus) tabEls.value[index]?.focus()
}

function nextEnabled(from: number, step: 1 | -1): number {
  const n = props.items.length
  for (let k = 1; k <= n; k++) {
    const i = (from + step * k + n) % n
    if (!props.items[i]?.disabled) return i
  }
  return from
}

/* ── swipe between panels (touch / pen; as WTabs) ── */
let swipe: { x: number; y: number; t: number; id: number } | null = null
function onPanelDown(e: PointerEvent) {
  if (!props.swipeable || e.pointerType === 'mouse' || swipe) return // one finger owns the swipe
  swipe = { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId }
}
function onPanelCancel(e: PointerEvent) {
  if (swipe?.id === e.pointerId) swipe = null
}
function onPanelUp(e: PointerEvent) {
  if (!swipe || swipe.id !== e.pointerId) return
  const dir = swipeIntent(e.clientX - swipe.x, e.clientY - swipe.y, e.timeStamp - swipe.t)
  swipe = null
  if (!dir) return
  // The content moves with the finger: a swipe towards the start reveals the next tab (mirrored in RTL).
  const forward = (dir < 0) !== (getDirection(list.value) === 'rtl')
  const i = selectedIndex.value
  const target = nextEnabled(i, forward ? 1 : -1)
  if ((forward && target > i) || (!forward && target < i)) {
    liftForTravel()
    select(target, false)
  }
}

function onKeydown(e: KeyboardEvent, index: number) {
  // The arrows along the bar move (a vertical bar leaves ←/→ alone, as WTabs does).
  const rtl = !vertical.value && getDirection(list.value) === 'rtl'
  const next = vertical.value ? 'ArrowDown' : 'ArrowRight'
  const prev = vertical.value ? 'ArrowUp' : 'ArrowLeft'
  let target: number | null = null
  if (e.key === next) target = nextEnabled(index, rtl ? -1 : 1)
  else if (e.key === prev) target = nextEnabled(index, rtl ? 1 : -1)
  else if (e.key === 'Home') target = nextEnabled(-1, 1)
  else if (e.key === 'End') target = nextEnabled(props.items.length, -1)
  else if ((e.key === 'Enter' || e.key === ' ') && props.activation === 'manual') {
    e.preventDefault()
    if (index !== selectedIndex.value) liftForTravel()
    select(index)
    return
  }
  if (target === null) return
  e.preventDefault()
  focusIndex.value = target
  if (props.activation === 'auto') {
    // The selection travels as visibly as a click's: lift, spring across, drop on arrival.
    if (target !== selectedIndex.value) liftForTravel()
    select(target)
  }
  else tabEls.value[target]?.focus()
}

/** A mouse click travels like a tap on iOS: the lens lifts into glass on the way and drops on arrival
 * (a touch press already lifted it on pointerdown). A keyboard selection and a panel swipe move the
 * lens just as invisibly — at rest the glass is transparent (the resting pill shows) — so they share
 * this: lift, let the lens spring across, drop when the tap's travel would settle. */
let dropTimer: ReturnType<typeof setTimeout> | undefined
function liftForTravel() {
  if (reduced.value) return
  setLift(true)
  clearTimeout(dropTimer)
  dropTimer = setTimeout(() => !press && !dragging.value && setLift(false), 200)
}
function onTabClick(e: MouseEvent, index: number) {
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
// Along the bar; a swipe across it is left to the page (it scrolls).
let drag = createDragSession({ axis: vertical.value ? 'y' : 'x' })
let press: { index: number; grab: number } | null = null
/** Where the pointer puts the lens. Release decides from this, not from the spring, which may lag a frame behind a flick. */
let dragTarget = 0

/** The pointer along the main axis in list coordinates (corrects for a scaled bar). */
function localX(e: PointerEvent): number {
  const host = list.value!
  const r = host.getBoundingClientRect()
  return vertical.value
    ? ((e.clientY - r.top) * host.offsetHeight) / (r.height || 1)
    : ((e.clientX - r.left) * host.offsetWidth) / (r.width || 1)
}
function lensTargetFor(px: number, grab: number): number {
  const raw = px - grab - lensW / 2
  const lo = minX()
  const hi = maxX()
  if (raw < lo) return lo + rubberBand(raw - lo)
  if (raw > hi) return hi + rubberBand(raw - hi)
  return raw
}
/** The enabled tab whose centre is nearest the lens centre (ties go to the leading one). */
function nearestTab(): number {
  const c = dragTarget + lensW / 2
  let best = selectedIndex.value
  let bestD = Infinity
  boxes.forEach((b, i) => {
    if (props.items[i]?.disabled) return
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
  const tab = (e.target as Element).closest<HTMLElement>('.wk-glass-tabs__tab')
  const index = tab ? tabEls.value.indexOf(tab) : -1
  if (index < 0 || props.items[index]?.disabled) return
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
  if (m.phase === 'rejected') return cancelPress() // a swipe across the bar: the page scrolls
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
    // A tap: the click that follows selects the tab (and moves the lens there). If no click comes
    // (released off the tab), the lens must not stay where it headed: re-aim it after the click.
    setTimeout(() => {
      if (!press && !dragging.value) moveLensTo(selectedIndex.value, MOVE)
    }, 0)
    return
  }
  // The click after a drag would select the tab the drag started on.
  suppressNextClick(list.value)
  dragging.value = false
  const target = nearestTab()
  if (target === selectedIndex.value) moveLensTo(target, SETTLE)
  else {
    nextSpring = SETTLE
    // Focus follows only if it was already in the tab list (a mouse press focuses the tab). A touch
    // drag never focused anything, and focusing from script then would draw the keyboard ring.
    select(target, !!list.value?.contains(document.activeElement))
  }
}

/** pointercancel / lostpointercapture / a vertical swipe: snap back, never commit. */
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
function remeasure(jump: boolean) {
  measure()
  if (!dragging.value) moveLensTo(selectedIndex.value, MOVE, jump)
  else paint()
}
onMounted(() => {
  focusIndex.value = selectedIndex.value
  remeasure(true)
  ready.value = true
  if (list.value && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => remeasure(true))
    resizeObserver.observe(list.value)
  }
})
/**
 * What the items put on screen, as a value: an inline `:items="[…]"` is a new array on every render
 * of the parent (a selection re-renders it), and remeasuring then jumped the lens to the new tab
 * instead of letting it slide there. Only a real change (a tab added, renamed, re-iconed, badged or
 * disabled) remeasures.
 */
const itemsKey = computed(() => JSON.stringify(props.items.map((i) => [i.value, i.label, i.icon ?? null, i.badge ?? null, !!i.disabled])))
watch([itemsKey, layout, () => props.orientation], () => nextTick(() => remeasure(true)))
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
})
</script>

<template>
  <div
    ref="root"
    :class="[
      'wk-glass-tabs',
      `wk-glass-tabs--${layout}`,
      {
        'wk-glass-tabs--vertical': vertical,
        [`wk-glass-tabs--align-${align}`]: !vertical && align !== 'center',
        'wk-glass-tabs--pressed': pressed,
        'wk-glass-tabs--dragging': dragging,
        'wk-glass-tabs--draggable': draggable,
        'wk-glass-tabs--concave': curvature === 'concave',
        'wk-glass-tabs--saddle': curvature === 'saddle',
        'wk-glass-tabs--saddle-inverse': curvature === 'saddle-inverse',
      },
      `wk-glass-tabs--bubble-${bubbleSize}`,
    ]"
    :data-ready="ready ? '' : undefined"
  >
    <!-- The frame holds the bar and, beside it (not inside), the lens: a glass bar is a backdrop
         root, so a lens inside it could not see past the bar's edges when it lifts over them. -->
    <div class="wk-glass-tabs__frame">
    <WGlass class="wk-glass-tabs__bar" :radius="barRadius" :bezel="16" :thickness="24" :tint="tint">
      <div
        ref="list"
        class="wk-glass-tabs__list"
        role="tablist"
        :aria-label="label"
        :aria-orientation="vertical ? 'vertical' : undefined"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="cancelPress"
        @lostpointercapture.self="cancelPress"
      >
        <span class="wk-glass-tabs__pill" aria-hidden="true" />
        <button
          v-for="(item, i) in items"
          :id="tabId(i)"
          :key="item.value"
          :ref="(el) => setTabEl(i, el)"
          type="button"
          role="tab"
          class="wk-glass-tabs__tab"
          :aria-selected="i === selectedIndex ? 'true' : 'false'"
          :aria-controls="hasPanel ? panelId : undefined"
          :aria-disabled="item.disabled ? 'true' : undefined"
          :tabindex="i === focusIndex ? 0 : -1"
          @click="onTabClick($event, i)"
          @keydown="onKeydown($event, i)"
        >
          <span :ref="(el) => setFaceEl(i, el)" class="wk-glass-tabs__face">
            <slot name="tab" :item="item" :selected="i === selectedIndex">
              <span v-if="item.icon" class="wk-glass-tabs__icon" aria-hidden="true" v-html="item.icon" />
              <span class="wk-glass-tabs__label"
                >{{ item.label }}<span v-if="item.badge !== undefined" class="wk-glass-tabs__badge">{{ item.badge }}</span></span
              >
            </slot>
          </span>
        </button>
        <!-- The selected look, clipped to the lens (decorative: the real tabs carry the semantics). -->
        <div class="wk-glass-tabs__copy" aria-hidden="true">
          <div class="wk-glass-tabs__copy-track">
          <span v-for="(item, i) in items" :key="item.value" class="wk-glass-tabs__copy-tab">
            <span class="wk-glass-tabs__face">
              <slot name="tab" :item="item" :selected="i === selectedIndex">
                <span v-if="item.icon" class="wk-glass-tabs__icon" v-html="item.icon" />
                <span class="wk-glass-tabs__label"
                  >{{ item.label }}<span v-if="item.badge !== undefined" class="wk-glass-tabs__badge">{{ item.badge }}</span></span
                >
              </slot>
            </span>
          </span>
          </div>
        </div>
      </div>
    </WGlass>
    <!-- The lifted bubble's shadow: a sibling, as the lens's feathered mask would clip its own. -->
    <span class="wk-glass-tabs__shadow" aria-hidden="true" />
    <!-- A soft-edged dome, as iOS 26's: a wide convex-circle rim that bends gently (squeezing the
         backdrop to half, not a quarter), a feathered outline, a highlight just inside it, and a
         slight red/blue split where content crosses the rim. See liquid-glass.md §10. -->
    <WGlass
      v-if="curvature === 'concave'"
      as="span"
      class="wk-glass-tabs__lens"
      aria-hidden="true"
      :radius="999"
      :bezel="16"
      :feather="0.6"
      :material="CONCAVE"
      tint="none"
    />
    <!-- Saddle: convex along the bar, and across it the rim wraps outward so the bar's edge lines
         sweep around the top, bottom and corners (the user's spec, iOS 26 Beta 5/6). The inverse,
         approved as-is, crosses from its convex bend to its concave one through each corner. -->
    <!-- Lip: a convex rim over a minifying centre (kube.io's switch profile) — the rim refracts
         inward where a dish's reaches outward, and the centre zooms out where a dome magnifies. -->
    <WGlass
      v-else-if="curvature === 'lip'"
      as="span"
      class="wk-glass-tabs__lens"
      aria-hidden="true"
      :radius="999"
      :bezel="16"
      :feather="0.6"
      :material="LIP"
      :zoom="LIP_ZOOM"
      tint="none"
    />
    <WGlass
      v-else-if="curvature === 'saddle' || curvature === 'saddle-inverse'"
      as="span"
      class="wk-glass-tabs__lens"
      aria-hidden="true"
      :radius="999"
      :bezel="SADDLE_BEZEL"
      :feather="0.6"
      :material="SADDLE"
      :saddle="(curvature === 'saddle') !== vertical ? 'x' : 'y'"
      :saddle-corner="curvature === 'saddle' ? 'outward' : 'direct'"
      tint="none"
    />
    <WGlass
      v-else
      as="span"
      class="wk-glass-tabs__lens"
      edge="magnify"
      aria-hidden="true"
      :radius="999"
      surface="convex-circle"
      :bezel="24"
      :thickness="18"
      :min-scale="0.5"
      :blur="0"
      :specular="0.75"
      :feather="0.6"
      :dispersion="0.3"
      tint="none"
    />
    </div>
    <div
      v-if="selectedItem && hasPanel"
      :id="panelId"
      :class="['wk-glass-tabs__panel', { 'wk-glass-tabs__panel--swipeable': swipeable }]"
      role="tabpanel"
      @pointerdown="onPanelDown"
      @pointerup="onPanelUp"
      @pointercancel="onPanelCancel"
      tabindex="0"
      :aria-labelledby="tabId(selectedIndex)"
    >
      <Transition name="wk-glass-tabs-panel" mode="out-in">
        <div :key="selectedItem.value">
          <slot :name="`panel-${selectedItem.value}`">
            <slot :item="selectedItem" :value="selectedItem.value" />
          </slot>
        </div>
      </Transition>
    </div>
  </div>
</template>

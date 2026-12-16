# Kits & contracts — the architecture north star

> The decision (2026-12): WaveKit ships **design kits**, not one look. The **Material kit**
> (Material Design 1, 2 and 3, complete) and the **Liquid Glass kit** are separate kits with their
> own architecture and design principles; further kits can be added. No kit's implementation may
> interfere with another's principles — the enforced precedent is the Liquid Glass isolation rule
> (req 48: every glass rule scoped, fallbacks per axis, zero effect on non-glass states).

## 1. The kits

| Kit | Identity in the tree | Components |
|---|---|---|
| **Material** (M1/M2/M3) | The standard components: tokens (`--wk-*`), elevation, state layers, ripple | ~80 components; the M3 gap review ([vue-component-gap-review](./vue-component-gap-review.md)) tracks coverage |
| **Liquid Glass** | The shared `WGlass` engine (SVG displacement maps, rim light, resize stream) + dedicated glass components: `WGlassTabs`, `WGlassField`, `WGlassSwitch`, `WGlassSlider`, `WGlassToolbar`, `WGlassAlert`, `WGlassMagnifier`, the navigation trio (`WNavCore` engine) | The physics: [liquid-glass.md](./liquid-glass.md) §§1–40; the platform spec: [sources/11](./sources/11-apple-liquid-glass.md) |
| **Future kits** | Same shared core (tokens, motion engine, overlay/focus/gesture infrastructure); own component classes and principles | — |

**The bridge, today.** Material components carry an optional `glass` layer (40 of 86 interactive
components) and a site-wide switch (`createWaveKit({ glass })`). This is the Liquid Glass kit
applied to Material *hosts* — the isolation rule keeps the kits' CSS/motion from mixing. The
dedicated glass components own no Material look at all. A kit boundary drawn as a package split
(`@wavekit/material`, `@wavekit/glass`) stays possible because every glass behaviour is already
scoped; it is a restructuring decision, not a rewrite.

**Adapter order.** Vue is the reference adapter: complete, green, probed. React parity follows the
Vue contract; Angular comes after. No React/Angular work starts before the Vue kit is fully green
and its contracts frozen.

## 2. The shared contract (what every kit reuses)

Values implemented once, consumed by many components. Vocabulary grounded in the field: Vuetify's
universal axes ([sources/03](./sources/03-vuetify.md)), Glisse's glass primitives
([sources/12](./sources/12-glisse.md)), the platform slider ([sources/11](./sources/11-apple-liquid-glass.md)).

| Contract | Values | Rule | Where it lives |
|---|---|---|---|
| **v-model** | `string \| number \| boolean \| Array \| null` per component | `defineModel`; a programmatic change is **never echoed** (the kit-wide echo test) | all form/selection components |
| **Routing** (`to` / `href`) | `to: string \| { name, params }` (RouteTarget), `href: string` | `resolveRouterLink()` → NuxtLink → RouterLink → `<a href>` for a string; a disabled link keeps semantics, loses the target, stays focusable | WButton, WChip, WCard, WListItem, WFab, WAvatar (added 2026-12) |
| **Disabled** | boolean | No interaction, no navigation, dimmed (kit-specific dim); focusability per ARIA | 39/86 interactive components (action/input/toggle/select classes) |
| **Readonly** | boolean | Value fixed, still focusable + in forms (native `readonly` semantics on fields); toggles: value shown, `aria-readonly`, changes swallowed, no dim — the dashed-ring idiom | field class + toggle class (switch, checkbox, radio, rating) |
| **Loading** | boolean (+ `loadingLabel` where announced) | Progress announced without stealing focus; interaction suspended | action + select classes |
| **Size** | `xs sm md lg xl` | Fields size via seven geometry variables ([variants-and-sizes](./variants-and-sizes.md)) | controls |
| **Variant** | M3: `elevated flat tonal outlined text plain` + kit-specific (`glass`, `underlined`, …) | The look axis, never the state axis | 23/86 |
| **Density** | `default` (roomiest) → `comfortable` (−8 px height / −4 px padding) → `compact` (−16 / −8) — Material's density ladder, Vuetify's vocabulary | Deltas are tokens (`--wk-density-height/padding/gap/row`) set by `[data-density]` on **any ancestor**; components emit the attribute only when they override, so `default` inherits instead of blocking | buttons, the field family, list rows, menu rows (12 components); next: chips, tabs, toolbar, FAB |
| **Glass layer** | `glass: boolean \| 'light' \| 'dark'` + `glassCurvature` (convex/concave/lip/saddle/saddle-inverse) + `glassBubble` (inset/onset/outset); site-wide `glassClarity` dial (`clear/regular/dense`, iOS 27's slider) + the rim pair (brighter specular + `--wk-glass-edge-shade` darkened edge) | One engine; bubbles and curvatures are shared across kits' glass surfaces (nav trio, switch, FAB); the dial retints ambient glass only — materials, layer levels and state washes win | 40/86 |
| **Close reasons** | `'esc' \| 'backdrop' \| 'select' \| 'drag' \| …` per family | One vocabulary per overlay family | dialogs, menus, sheets, drawer |
| **Exposed focus** | `focus()` on every focusable composite | `useExposedFocus`; `focusInto` for fields | the 23-field matrix ([component-review-menus-and-fields](./component-review-menus-and-fields.md)) |

### The density strength rule

The deltas compose at **full strength** where the height ladder is coarse (buttons, fields, table
rows, the 64 px toolbar, the FAB, the search bar) and at **half strength** where the size axis is
already fine-grained (chips: 24–48 in 4–8 px rungs, tabs: 32–48) — so compact `md` lands on the
next rung down (a compact md chip is the xs chip's 24 px; a compact md tab is the sm tab) instead
of collapsing below the smallest size. Every composition is floored so the densest setting stays
drawable, and the touch-target insets (`::after`, 48 px) read the composed height.

## 3. The states checklist (every component, every kit)

Each component documents and tests: **hover · focus-visible · active/press · disabled · readonly ·
loading · error · selected/checked · reduced-motion · reduced-transparency · forced-colors · RTL**.
Semantics are per class, not per component:

| Class | hover/press | disabled | readonly | loading |
|---|---|---|---|---|
| Action (button, fab, chip, split button, list item) | content dim (glass: 0.72/0.56), press response | dim + inert; links keep semantics | n/a | progress in place, inert |
| Input (text/number/mask/otp/search, pickers) | field states | inert, value kept | `readonly` attr, caret hidden, still focusable | announced, inert |
| Toggle (switch, checkbox, radio, rating) | thumb/face response | inert | fixed value, focusable, no change | announced, inert |
| Select (select, combobox, file) | trigger states | inert | open denied, value shown | options' own states |
| Container (card, dialog, sheet, toolbar) | interactive affordances only | content policy | n/a | skeleton/progress |
| Navigation (bar/rail/drawer, tabs, breadcrumbs) | destination dim, lens/flex | per-destination, keyboard skips | n/a | n/a |

### The states audit (2026-12, the Vue-completeness gate)

Method: survey every component CSS file for the eight state hooks, then read the result through two
lenses that a per-file grep misses — **composition** (a sub-control inherits the states of a class
it also carries: the number-input steppers are `.wk-field__action.wk-number-input__button`, so
hover/focus/active come from field.css) and the **global preferences layer** (reduced-motion,
reduced-transparency and forced-colors are handled once in preferences.css, not per component).
`test/state-styles.test.ts` enforces the mechanical core: every selector that reacts to `:hover`
must have focus **and** pressed feedback (or a documented entry in its allowlist).

Findings of the 2026-12 pass:

- **Complete.** Steppers, chip remove, table sort, OTP slots, calendar cells, menu rows, tabs —
  every interactive element carries hover, focus-visible and pressed layers, disabled included.
- **One gap found and fixed**: the slider thumb had no hover state — it now grows (4 → 6 px, M3's
  handle growth) and shows the value bubble on hover, RTL mirrored, hover-capable pointers only.
- **Recorded follow-up — CLOSED**: the glass slider's thumb cannot be hovered (`pointer-events:
  none`; the input overlays the whole track). Closed without an engine change: `:has()` carries
  the input's hover to the thumb, which lifts a step toward its pressed size (× 1.14 of the rest
  scale, shadow deepening — the same fast-spatial transition), hover-capable pointers only.
  Live-verified: rest 0.667 → hover 0.76 → press 1.0.
- **Naming note**: WPagination's `compact` variant is a display form (bigger mobile-touch buttons),
  not density; the shared density axis composes on top of either base size.

### The RTL / forced-colors sweep (2026-12)

RTL: every directional geometry was surveyed (translateX, scaleX(-1), physical sides, rotations).
The kit composes on **logical properties** (`inline-size`, `padding-inline`, `inset-inline-start`,
`:dir()`), so most surfaces mirror for free; the deliberate exceptions are documented in place —
the breadcrumbs' `›` separator is Bidi_Mirrored (the browser flips it; no transform), the
time-picker's clock hand stays put (clocks don't mirror; digits are pinned LTR), and the carousel
flips via its `--rtl` modifier. Chevron/180° rotations are direction-neutral. Forced colours: the
global layer (preferences.css) covers the state-as-background category with system colours
(Highlight/HighlightText for selected, GrayText disabled, ButtonText edges, CanvasText borders) —
selected chips, calendar days, the current page, tabs' indicator, sliders' fill/thumb, switch
parts, the nav pill. The sweep found **no bugs**.

### The mode matrix (2026-12)

`Foundations/Modes` renders the same control stack (buttons, chips, glass field, switch, at
`default` and `compact` density) in all four provider cells — light/dark × plain/glass — over the
striped wallpaper. Verified live: themes resolve per cell, glass reaches every family through the
provider's setting (12 glass layers per glass cell), density composes identically in both modes
(buttons 40/24), and the plain/glass field shapes are the designed pair (`4px 4px 0 0` filled vs
`16px` glass container). This is the standing evidence for "all modes created/checked".

## 4. Coverage matrix (the 2026-12 review, 86 interactive components)

| Contract | Have | Gap class (the roadmap) |
|---|---|---|
| v-model | 50/86 | correct: displays/layout carry no model |
| to/href | 7/86 | action class complete (WAvatar joined 2026-12: linked avatars, no visual change, keyboard focusable) |
| disabled | 39/86 | complete for action/input/toggle/select; containers intentionally excluded |
| readonly | 15/86 | toggle class complete (WRadio + WRadioGroup cascade added 2026-12; WSwitch's dashed-ring idiom reused) |
| loading | 14/86 | action class complete (WFab, WChip, WSplitButton added 2026-12 — spinner in place, no layout shift, `aria-busy`) |
| size | 28/86 | controls: extend to fab sizes vocabulary where missing |
| variant | 23/86 | per-component by design |
| density | 17/86 | **the axis exists**: WButton · WTextField · WNumberInput · WSelect · WCombobox · WMaskInput · WTimeInput · WList · WListItem · WMenu · WDataTable (the virtualiser derives the row height from the same ladder) · WChip + WChipGroup · WTabs · WToolbar · WFab · WSearch · WPagination (whose `compact` variant is a display form, not density — the axis composes on top of it) take the prop — and anything under a `[data-density]` ancestor inherits through the tokens; see it live in the Foundations/Density story |
| glass layer | 40/86 | by design: components whose look has no glass expression are excluded |

Each addition follows the same bar: the prop joins the shared contract, its states join the class's
checklist, the change is tested in the component's suite and pinned in `component-meta.json`.

## 5. The Vue gate (2026-12) — the freeze line for the React adapter

The user's criterion: React only when every Vue component is complete, all modes created/checked/
tested, and everything correct. The evidence, each with its enforcing test or story:

| Evidence | Where it lives |
|---|---|
| Shared contracts: v-model (echo-tested), routing `to`/`href` (7), disabled, readonly (toggle class, dashed-ring idiom), loading (action class, spinner-in-place), size, variant | contracts.test.ts (every template usage vs runtime props/emits/slots, union literals checked), per-component suites |
| Density — the last big gap, closed | 17 components take the ladder (full strength on coarse heights, half on fine-grained); the WDataTable virtualiser derives its row height from the same numbers; Foundations/Density story verified live (40/32/24 buttons, 32/28/24 chips, 56/48/40 fields, pager clamped at its floor) |
| Glass kit as its own kit | the six-knob surface + materials + per-corner bends; the transparency dial (`[data-glass-clarity]`, custom-property indirection, live-verified) and the darkened edge (`--wk-glass-edge-shade`); §41–42 of liquid-glass.md |
| States (hover/focus/active/disabled/readonly/loading/error) | the 2026-12 audit (composition + global-layer lenses): one gap found and fixed (slider hover); `state-styles.test.ts` enforces hover ⇔ focus + pressed with a documented allowlist |
| RTL / forced colours | the sweep found no bugs: logical properties throughout, documented exceptions (Bidi-mirrored separator, unmoved clock hand, the carousel's `--rtl` modifier); the preferences layer paints state-as-background with system colours |
| All modes | Foundations/Modes: light/dark × plain/glass × density verified live (themes resolve per cell, glass reaches every family, density composes in both modes) |
| Reduced motion / transparency / contrast | preferences.css, global; per-component behaviour pinned in the glass suites |
| Mechanics | 160 files / 4445 tests green · vue-tsc clean · builds 430.65 kB / 64.38 kB gzip CSS, vue and react adapters byte-identical · component-meta.json in sync |

Known deferred items (recorded, none blocking): Glisse-style mark-and-WebGL refraction for Safari
is a roadmap decision, not a gap (the fallback equals the field's shipped baseline);
glass-in-glass edge rings coincide only where edges meet (physically right at 0.14). The glass
slider's hover was the last states deferral and is closed (the isolation-matrix survey, above).

## 6. The navigation trio's dual mode (2026-12) — the correction to the glass-only rewrite

The req-50 rewrite made WNavigationBar / WNavigationRail / WNavigationDrawer glass-only: WNavCore
rendered the glass engine unconditionally, so a plain trio rendered `wk-glass-nav` + `WGlass` and
the wrappers' Material chrome was gone (the user's report: "glass effects leak even with
glass:false — they have even damaged the default modes"). The correction restores the trio to the
kit's DUAL-MODE contract (the same shape WTooltip/WPopover already had):

- **The shared `glass` contract decides the mode** — prop → provider via `useGlass`, resolved
  independently but identically in the wrapper (its chrome) and WNavCore (its engine), so the two
  can never disagree. `tint` became a pure glass-only knob (default from the decision, `undefined`
  in withDefaults to defeat Vue's Boolean casting).
- **WNavCore is dual-root**: `glass` resolves → the engine (frame, fixed WGlass panel, floating
  lens, springs, drag); `null` → a plain `.wk-nav-items` root — the M3 destination
  (`.wk-nav-item`: the pill, the state layer, the focus ring, the kit's ripple attached per
  indicator), sections with dividers, the shared selection/keyboard/link machinery verbatim. No
  glass DOM, no glass class, no glass chrome can reach the plain branch (the JS/TS/CSS separation:
  glass-nav.css owns every `--glass`-scoped rule; navigation.css is the Material base, imported
  before it).
- **The Material chrome came home**: bar (80px surface strip), rail (96 ↔ 240, expansion applies
  BOTH phases at once — the two-phase morph is glass-only), drawer (surface sheet, its modal
  machinery values shared by both modes; the glass panel paints nothing and drives drag/slide with
  `translate`, the Material one with `transform`, so they cannot compose a double offset).
- **Enforcement**: `nav-modes.test.ts` (default is Material even under a glass provider; explicit
  `glass:false` wins; `glass:true`/provider mounts the engine; plain expansion is instant; plain
  keyboard/sections) + the glass suite's chrome pins re-aimed at the `--glass` scopes.
- **Found on the way**: the drawer wrapper re-derived select-vs-reselect from the model the core
  had already synced — every select arrived as a reselect (fixed: the wrapper mirrors the core's
  events); the glass scrim read the Material base's `opacity: 0.32` and doubled it down (fixed:
  full opacity, the wash itself is dimmer).
- **Verified live** (Storybook + headless Chromium): Material bar/rail/drawer render zero glass
  elements with the M3 pill, badges, elevation and 0.32 scrim; glass bar/rail/drawer mount the
  engine (panel + lens glass, capsule chrome, two-phase morph gated on glass, stepped-back scrim).

### The mode-isolation matrix and the separation survey (2026-12, continued)

The hunt the trio's repair started did not stop at the trio — the flaw class is now impossible to
miss anywhere in the kit:

- **`glass-isolation.test.ts`** mounts every one of the 42 glass-capable components (+ the
  provider) twice — bare, and with `glass: false` under a `glass: 'light'` provider (the worst
  case: the site says glass, the component opts out) — and asserts ZERO glass DOM (`.wk-glass`,
  the root every WGlass mounts with; `.wk-glass-nav`). 84 tests. A future component that leaks
  glass into its default mode fails CI, not the user's eye.
- **The CSS separation survey** (every `backdrop-filter` in core styles): 17 real applications —
  all glass-gated or dead in plain mode. Two suspects cleared by DOM gates (WFabMenu's drop and
  WRating's gems render only `v-if` a resolved tint). **One real leak found and fixed**: the
  dialog scrim's `blur(2px)` was unconditional — every PLAIN dialog blurred the page behind it.
  The soften is glass vocabulary (the kit resets it under reduced-transparency, admitting as
  much): it moved under `.wk-dialog:has(.wk-dialog__panel--glass)`, pinned in WDialog.test.ts,
  live-verified (plain: `none` + the 40% M3 wash; glass: `blur(2px)` + 28%).
- **The JS gate audit**: every `--glass` class binding in every adapter component is gated on a
  resolved tint expression — no ungated glass class exists.
- **Forced colors, the restored Material nav** (found re-sweeping the trio's default mode): the
  preferences layer painted the GLASS nav's pill but the restored MATERIAL indicator pill had no
  opt-out — under forced colours the active destination's pill vanished. Fixed (the `::before`
  opts out alone and paints Highlight when active; the section divider keeps a CanvasText
  hairline), pinned in state-styles.test.ts, live-verified with emulated forced colours; the
  plain drawer's RTL rest edge re-verified (logical inset-inline-start → the right edge).
- The Vue Boolean-casting trap (`glass: undefined` must appear in `withDefaults`, or an absent
  `glass` prop arrives as `false` and pins the component to plain) was audited across all 44
  glass-bearing components: the trio was the only offender.

### The runtime health sweep (2026-12, after the dual-mode restore)

With the restoration shipped, the whole gallery was re-validated in real Chromium (not jsdom):
**all 458 stories load with zero console errors, zero Vue warnings and zero page errors**, and an
**axe-core pass over the trio's six modes plus the Foundations/Modes matrix reports zero
accessibility violations** (the hand-written plain branch was the risk surface). The CSS
separation hunt also closed its last survey: every consumer of a `--wk-glass-*` wash token in the
ten non-glass component stylesheets sits inside a `--glass`-gated rule (or on an element that only
exists in glass mode) — the glass kit's variables cannot tint a plain surface.

A follow-up axe sweep then ran over **all 458 stories** (one axe per iframe, violations only).
Aggregate: `landmark-unique` ×2 and `color-contrast` ×6 — every finding triaged:

- **`landmark-unique` (fixed)** — both hits were gallery artifacts of repeated demo instances, not
  component flaws. `foundations-density--ladder` rendered four `WPagination`s all named "Example
  pager"; `components-expansion-panels--variants` rendered six expansion groups whose regions share
  the titles "First/Second/Third". Both stories now generate unique names per instance
  (`'Example pager (' + l.key + ')'`, `'First (' + v + ' · ' + l + ')'`); the stories re-ran axe
  clean. (Lesson: story demo templates must not contain raw backticks — the outer `template:` is
  itself a template literal, so interpolations belong in single-quoted string concatenation.)
- **`color-contrast` (record-accepted, WCAG 1.4.3 exempt)** — list--settings: all three nodes sit
  inside the `disabled` three-line item (`--wk-color-on-surface-variant`-family muted ink, the M3
  disabled treatment); rangeslider--disabled flags the muted label of a disabled field;
  textfield--disabled flags the muted support text of a disabled field; motion-scroll--reveal-on-scroll
  was captured mid fade-in (`opacity: 0.49`). Proof the muted ink is disabled-specific, not a token
  flaw: **every enabled sibling story of all three components passes axe clean**. Two transient
  navigation stories that flagged in the bulk sweep re-ran manually → zero.
- Separately, the sweep surfaced that **WTabs named its tablist nothing by default** — WPagination,
  WBreadcrumbs, and the navigation family all name their landmarks (`'Pagination'`, `'Breadcrumb'`),
  so WTabs now defaults `label: 'Tabs'` too (pinned in WTabs.test.ts).

**The live-computed-style isolation sweep** (the matrix's third leg — jsdom cannot resolve
computed custom properties or filters): a static harness mounted all 42 glass-capable components
in real Chromium against the built dist CSS, three ways each — bare (the default resolution),
`glass: false` under a `glass: 'light'` provider (the prop must win), and `glass: undefined`
under the same provider (inheritance must OPEN the gate — the mode the matrix never checked).
Verdict per component: bare and opt-out mounts contain **zero glass DOM, zero `wk-glass*`
classes, and zero elements with a computed `backdrop-filter`** (standard or `-webkit-`);
inheritance opens the glass in 31/42 — the 11 that don't are closed overlays (dialog, menu,
popover, snackbars), empty groups (chip/radio groups mounted without children), a nested
provider (writes no glass DOM of its own) and the confirm-edit bar — none of which render glass
chrome while closed. The sweep found the shipped-CSS flaw of §44 (the minifier had stripped the
standard `backdrop-filter` from 24 rules) and the reduced-motion behavioural probe (glass lens
jumps under `prefers-reduced-motion`, travels otherwise). The harness recipe: an import-map page
(`vue` → `vue.esm-browser.prod.js`, `@wavekit/core` → `dist/index.js`, `@wavekit/vue` → dist
bundle) served by any static server from the repo root.

**The dark-theme sweep** (the gallery had only ever been swept in light): all 548 index entries
(458 stories + the docs pages) re-loaded with `globals=theme:dark` — zero console findings, zero
page errors, and axe flags exactly the four already-accepted stories of the light sweep (the
disabled items' muted ink, accepted under WCAG 1.4.3, and the mid-animation reveal). No dark-only
violation exists; the landmark fixes hold in dark. **The dark sweep found one real defect.** The
shared focus-ring token is declared at `:root` as `var(--wk-color-primary)` — and custom
properties substitute their `var()` references at the DECLARING element's computed-value time, so
the light primary (#493cdb) was baked into the token and inherited by every scope: in the dark
theme the keyboard ring painted at 2.71:1 against the dark surface (WCAG 1.4.11 wants 3:1 for a
focus indicator). Measured live on a glass button under `theme:dark`; the dark-glass
`color-mix(primary 55%, #fff)` overrides had masked it on dark-TINTED glass only. Fixed by
re-declaring the token inside both dark scopes (base.css — tokens.css is generated) so the
reference re-evaluates there: the ring now paints the dark primary #b8c2ff (11.20:1 on the same
probe). Pinned in state-styles.test.ts.

**The composed-token audit** (the bug class generalised): every root-level custom property whose
value references another token was checked against what the dark scopes re-declare. Exactly one
had the flaw — the focus-ring token, fixed above. The motion aliases (`--wk-animate-duration`,
`--wk-animate-easing`) reference duration/easing tokens that dark never re-declares (they bake
the same value everywhere — safe); the dark scopes themselves declare only literals. The
cross-scope composition then went through a live island probe: a `theme:'dark'` glass island on
a light page resolves the dark primary `#b8c2ff` and the element-level dark-glass ring mix
`color-mix(#b8c2ff 55%, #fff)`, and a `theme:'light'` island on a dark page resolves the light
primary `#493cdb` — both directions compose correctly. `prefers-contrast: more` is implemented
(preferences.css layer 3: low-contrast outlines promoted, glass more opaque).

**The preset chain, end-to-end live** (unit tests covered the merge; the browser path was
unexercised): all seven theme presets mounted through WThemeProvider — each derives its own
primary from its seed (Wave, Ocean, Forest, Sunset, Grape, Graphite, Mono; buttons paint it),
radius scales monotonically with `roundness` (Mono lands at 0 px, sharp; Sunset(1.5) at 24 px),
`motion: 'standard'` switches the provider attribute, and a preset under `theme:'dark'` derives
a distinct dark tone. One noted coincidence, not a flaw: Wave's seed `#4f46e5` quantizes to the
same tone-40 as the default palette (#493cdb), so Wave renders identically to the default.

**Mount/unmount hygiene** (live, headless Chromium with `--js-flags=--expose-gc`): the glass
engine's four surfaces (glass tabs, glass navigation bar, a glass dialog mounted open, bare
WGlass) each cycled mount → settle (60 ms, so ROs fire, maps build, the rAF loop starts) →
unmount 75 times. Result: zero residual attached nodes, zero residual `.wk-glass__defs` SVG
trees, and a flat heap (10 → 10 → 10 MB across the three batches) — the engine's observers,
spring loops and filter defs all tear down with the component.

**`prefers-reduced-transparency`, behaviourally confirmed** (the rules were pinned textually
only): emulating the media feature, the nav lens and the tabs lens are `display: none`, the
resting pill stays visible (white 12 % tint) and carries the selection, and the glass panels
compute the documented opaque near-black `rgb(28 28 30)` with `backdrop-filter: none` — the §
"Preferences" dark-glass treatment, in both engines.

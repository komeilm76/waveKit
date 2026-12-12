# WaveKit Roadmap

## ✅ v0.1: Foundations + Vue (this milestone)
- `@wavekit/core`: OKLCH theming (WCAG AA tested), spring engine → CSS `linear()`, M3 Expressive motion tokens, Liquid Glass physics, ripple, tilt, focus trap stack, scroll lock, generated `tokens.css`, motion utilities.
- `@wavekit/vue`: plugin, config context, 8 composables, `v-ripple`, and 14 components: ThemeProvider, Button, Switch, Checkbox, TextField, Slider, Tabs, Dialog/BottomSheet, Tooltip, Card (3D tilt), Glass, AspectRatio, Transition, Spinner.
- Vitest: 203 tests (unit, component, story smoke tests, token guard). Storybook 11 with docs, a11y, theme/motion/RTL toolbars and device viewports.
- Knowledge base: `docs/Knowledge/`.

## ✅ v0.2: Essential components (ordered by usage frequency)
- `@wavekit/core`: `computePosition` + `autoUpdate` (flip, shift, size, transform-origin, visual viewport), layered `onDismiss` (stack walk on pointer-down, Escape for the top layer), list navigation (disabled skipping, RTL, typeahead), gesture physics (velocity tracker, shared dismiss thresholds, rubber band), `createToastQueue`, wavy path generators, `getInitials` / `hashString`, `getDirection`, **virtual range maths**, **ranked accent-insensitive search with highlight ranges**, **scroll-linked bar reducer**.
- `@wavekit/vue`: `WPopover`, `WMenu` (cascading submenus), `WSelect` (virtualised; bottom sheet on phones), **`WCombobox`**, `WRadio` / `WRadioGroup`, `WChip` / `WChipGroup`, `WBadge`, `WAvatar`, `WProgress`, `WSnackbarHost` + `useSnackbar`, **`WAppBar`, `WNavigationBar`, `WNavigationRail`, `WNavigationDrawer`, `WNavigationScaffold`**, **`WList`, `WListItem` (swipe actions), `WDivider`**, **`WButtonGroup`, `WSplitButton`, `WFab`, `WFabMenu`**; composables `useFloating`, `useThemeScope`, `useVirtualList`, `useScrollBehavior`.
- 418 tests. Knowledge docs: [positioning & composite widgets](./Knowledge/positioning-and-composite-widgets.md), [navigation, lists, search & expressive actions](./Knowledge/navigation-lists-and-actions.md).

| # | Item | Status |
|---|---|---|
| 1 | Radio / RadioGroup; Select / Combobox (listbox, typeahead, **virtualised**, **editable autocomplete**) | ✅ |
| 2 | Menu / Dropdown (anchored, touch-friendly, **submenus**), Popover | ✅ |
| 3 | Snackbar / Toast (queue, swipe to dismiss, live region) | ✅ |
| 4 | Chip / ChipGroup (filter, input, assist, suggestion), Badge, Avatar | ✅ |
| 5 | Progress: linear and circular, **M3 wavy** determinate and indeterminate | ✅ |
| 6 | Navigation: AppBar (elevate / hide / collapse), NavigationBar, NavigationRail (expandable), Drawer (swipe to close), adaptive scaffold by window size class | ✅ |
| 7 | List / ListItem (swipe actions on touch + button fallback, animated removal), Divider | ✅ |
| 8 | **Shape-shifting button group** (standard + connected), Split button, FAB, extended FAB, FAB menu | ✅ |

**Follow-ups found along the way** (scheduled into v0.3/v0.4): variable-height virtual rows; multi-select combobox with chips; navigation rail with a FAB-to-menu morph; search bar / search view (M3); toolbar component (floating / docked); drag-to-reorder lists.

## v0.3: Motion and effects ✅
- `WMotion` / `v-motion`: declarative `initial`/`enter`/`leave`/`whilePress`/`whileHover` driven by spring tokens
- **Shared-element transitions** (card → dialog) with FLIP plus the View Transitions API where supported
- Scroll-driven utilities (native `animation-timeline`, with an IntersectionObserver fallback)
- Number flow (animated digits), text reveal (screen-reader safe), stacking-scroll cards, grid stagger
- Glass components: GlassToolbar, GlassSwitch (lip surface), GlassSlider, magnifier
- Move component CSS into `core/styles/components/` (framework-neutral)

**Delivered:** a core motion engine (`MotionController` with velocity-preserving interruption, `createMotionBinding` state stack, `staggerDelays` with grid ripples, FLIP with radius correction, `registerSharedLayout`, scroll helpers, `splitText`, `numberParts`, `trackInteraction`), plus `WMotion`, `WPresence` (stagger, exits, move FLIP), `v-motion`, `v-reveal`, `useInView`, `useScrollProgress`, `WNumberFlow`, `WTextReveal`, `WStackCards`, `WScrollProgress`, `WGlassToolbar`, `WGlassSwitch`, `WGlassSlider` and `WGlassMagnifier`. All component CSS now lives in core. See [Motion engine & effects](./Knowledge/motion-engine-and-effects.md).

**Follow-ups:** View Transitions for route-level changes in a router integration; drag-to-reorder built on `layout`; a `WMotion` timeline/sequence API (GSAP-style `at` labels); a canvas-free magnifying zoom for the loupe; visual regression tests in a real browser (Playwright) for refraction and scroll timelines.

## v0.4: Data and forms ✅
DatePicker / TimePicker (touch-friendly), DataTable (sort, filter, virtual scroll, responsive card mode), Form validation helpers, File upload (drag and drop plus camera on mobile), Stepper, Pagination, Skeleton.

**Delivered:** framework-neutral core modules: `date` (time-zone-free `PlainDate`, 6-row locale-aware month grid, typed-date parsing in locale order with ISO and Persian/Arabic digits, WAI-ARIA date-grid keys with RTL and min/max, time parsing and clock-dial maths), `data` (stable natural multi-sort with empties last, accent-insensitive filtering, constant-width pagination), `forms` (rules, race-safe async validation, the "reward early, punish late" error-timing policy, grapheme-correct lengths) and `files` (`accept` matching, validation, decimal sizes). Vue: `WCalendar` (single and range, swipe, year view), `WDatePicker` and `WTimePicker` (typed input plus popover/sheet; spinbuttons and clock dial with a 24 h inner ring), `WDataTable` (multi-sort, search, tri-state and range selection, pagination, virtual rows with `aria-rowcount`, skeleton loading, server mode, card mode on phones), `WPagination`, `WStepper`, `WSkeleton`, `WForm` with `useForm`/`useField` (first-invalid focus, linked error summary) and `WFileUpload` (drop, paste, camera, per-file rejections, progress). See [Data and forms](./Knowledge/data-and-forms.md).

**Follow-ups:** column resizing, reordering and pinning; expandable and grouped rows; inline cell editing; variable-height virtual rows in tables; a date-range picker field with presets ("Last 7 days"); a time-zone-aware `ZonedDateTime` for scheduling; non-Gregorian calendar grids (Persian, Hijri) beyond localised digits and names; resumable chunked upload helpers; raise coverage of WList, WSwitch, WTransition, WGlass, WSelect and `v-reveal` to the 80% component gate.

## v0.5: Ecosystem ✅
Theme editor and presets, Figma variables export generated from TS tokens, `llms.txt` and an MCP server, a CLI, Nuxt module, playground.

**Delivered:**
- **`@wavekit/core/theming`:** 7 presets (seeds + roundness + motion + fonts), a WCAG 2.2 contrast audit, URL-safe share codes with hostile-input validation, W3C DTCG 2025.10 export (springs as durations with exact physics in `$extensions`), a Figma Variables REST plan (Light/Dark modes, `codeSyntax`), and name-based reconciliation so pushes are idempotent.
- **`@wavekit/cli`:** `init`, `theme --format css|dtcg|figma|json`, `audit` (CI exit code), `presets`, `share`, `figma export|push --dry-run` and `mcp`, with zero runtime dependencies beyond core.
- **MCP server:** dual-era (2026-07-28 `server/discover` with per-request versions, plus legacy `initialize`). Seven tools: component search and full APIs, composables, presets, theme generation, contrast audit and setup guides.
- **Generated component metadata:** `vue-component-meta` covers 79 components, 18 composables and 12 directives, with a sync guard test.
- **`llms.txt`:** plus `llms-full.txt` and per-component `.md` twins, served by Storybook.
- **`@wavekit/nuxt`:** auto-imported components, composables and directives; a build-time theme CSS file; SSR colour mode from a cookie with no flash; verified end-to-end in Nuxt 4.
- **Vue:**
  - **`WThemeEditor`** (the playground) has a live preview, a live audit, five export tabs, `sync-url`, and a container-query layout.
  - **`WThemeProvider`** gains `preset`, `roundness` and `fonts`.
- See [Ecosystem and tooling](./Knowledge/ecosystem-and-tooling.md).

**Changed scope:** a shadcn-style `npx wavekit add` (copying component source into the app) was **not** built. WaveKit ships as a package with framework-neutral CSS, so `init` (config + theme file + setup steps) covers onboarding. Copy-in only becomes useful once components are split into standalone files, so it is reconsidered for v1.0.

**Follow-ups:**
- A Figma plugin for non-Enterprise plans, which can't use the REST variables API.
- Import from DTCG/Figma back into `ThemeOptions`.
- An MCP HTTP transport and resources (`wavekit://components/…`).
- `llms.txt` for the core package's functions.
- A hosted docs site serving the theme editor.
- A Vite plugin equivalent to the Nuxt module.

## v1.0: Multi-framework 🚧 (phase 1 done: React foundation)
- `@wavekit/react` (hooks + same CSS), `@wavekit/angular` (signals + standalone components)
- Shared story specs and a cross-framework visual regression suite (Playwright + Storybook)
- Stable API, semver, documentation site

**Phase 1 delivered (React foundation):**
- **Core extraction:** config resolution (`core/config`), plus `field.css` and `listbox.css`, moved out of the Vue package, so adapters share them.
- **`@wavekit/react`** (React 19):
  - 21 components: ThemeProvider, Button, Spinner, AspectRatio, Switch, Checkbox, Radio, RadioGroup, TextField, Slider, Tabs, Tooltip, Dialog (sheet + centred), Card (tilt/glare), Glass, Transition, Divider, Badge, Avatar, Progress and Chip.
  - 8 hooks.
  - A `CssTransition`/`SwitchTransition` that reproduces Vue's transition class protocol, so the same CSS animates both.
  - SSR-safe portals.
- **Same CSS:** `wavekit-react.css` is byte-identical to `wavekit-vue.css`.
- **Parity suite** (`test/parity`): 106 cases render in Vue and React and must produce the same normalised DOM. It found a React keyboard bug, a dangling `aria-controls` in **both** adapters (fixed in Vue too), and missing attribute fallthrough in 11 React components.
- **Tests:** 84 React behaviour tests, including StrictMode and SSR via `react-dom/server` in a node environment. The total is now 927 tests in 64 files.
- **Storybook:** a React Storybook (`npm run storybook:react`, :6007) with the same theme, motion, reduced-motion, RTL toolbars, viewports and a11y gate as Vue.
- See [React adapter & parity](./Knowledge/react-adapter-and-parity.md).

**Stability audit delivered (before the rest of the port):**
- An **automated audit of every story** (axe, broken ID references, leaks after unmount, SSR + hydration) and a **DOM-less SSR audit**. Both fail on any finding. The exception list is empty.
- 19 bugs fixed in Vue, core and React. Highlights:
  - A real-SSR crash in WDialog and the four components that embed it.
  - Hydration mismatches in every overlay.
  - Missing focus traps after hydration.
  - A leaked global listener.
  - `aria-label` landing on wrappers in 7 controls.
  - Nested interactive cards.
  - A `NaN` tilt loop.
  - Props that were captured once and never updated again.
  - No Windows High Contrast support.
  - Invisible reveal content when printing.
- New `preferences.css`: forced colours, reduced transparency and more contrast.
- Total tests: 1459. See [Stability audit](./Knowledge/stability-audit.md).

**Contract review and Vue completion delivered:**
- I/O contract gates: template contracts (props, emits, slots and literal unions of every `<W…>` usage), model echo, value types, gesture cancel, and Vue warnings failing tests. 10 bugs fixed (see [Stability audit](./Knowledge/stability-audit.md) §2b).
- **WRangeSlider** (Vue): two thumbs that never cross, `minDistance`, nearest thumb grabs a track press, each thumb's ARIA range limited by the other. Shared core helpers (`core/forms/slider.ts`) now drive WSlider in both adapters.
- **Slider change semantics:** `change` (Vue) / `onValueCommit` (React) fire once per commit and only when the value changed.
- **Multi-select WCombobox** (Vue, `multiple`): input chips, keyboard chip navigation (RTL-aware), tags mode with `allow-custom`, announcements and one hidden input per value.
- **WSearch** (Vue): M3 search bar with a docked suggestion view (medium+) and a full-screen modal search view (compact), server suggestions, the suggestion and content slots, and SSR-exact hydration.
- Total tests: 1636 in 80 files.

**State and positioning review delivered (Vue):**
- Every story driven in headless Chrome (real hover, keyboard focus, mouse press; geometry in LTR, RTL and at 390 px). 18 bug groups fixed (see [Stability audit](./Knowledge/stability-audit.md) §2c), including an SSR hydration mismatch in WDivider.
- One icon-slot contract (`icon-slot.css`) for every place that renders an app icon; border-box for every `wk-*` element.
- M3 field details: 12 px icon padding, notch label with a leading icon, error focus, descenders.
- No pressed feedback on disabled controls; M3 focus/pressed layers for checkbox and radio; M3 disabled switch.
- Phone widths: button groups shrink, scroll regions stop widening the page.
- New variant stories: divider insets/vertical/labelled, button group and split button colours, chip scroll row, vertical glass toolbar.
- New gate `test/state-styles.test.ts`. Total tests: 1704 in 81 files.

**Open-items follow-up delivered:**
- **WCard `disabled`** (Vue and React, parity-locked): `aria-disabled`, no tabindex, a link drops its `href`, the overlay button is natively disabled, no ripple, tilt or pressed state; the actions slot stays usable. React WCard got the stretched overlay for nested actions that Vue already had.
- **Neutral icon buttons:** `color="neutral"` on WButton (on-surface-variant) for app-bar, rail and scaffold actions; the stories use it instead of borrowing `.wk-scaffold__menu`.
- **State gaps:** a completeness gate in `test/state-styles.test.ts` (every interactive class has hover, focus and pressed, or a documented exemption). It closed gaps in the stepper, snackbar host, chip remove, FAB menu, data-table sort, date-picker actions, file-upload remove, list quick buttons, search bar hover and theme-editor swatches. Calendar layers use currentColor, so selected days get layers too. The FAB rests lower.
- **Pressed opacity is 0.10** (current M3, equal to focus; 0.12 was M2).
- **390 px:** pagination (`FromTotal` story) and the drawer (`min(360px, 100vw − 56px)`) fit phones.
- **Fixes:** WScrollProgress followed the page instead of its `container`; outlined fields never got the 12 px trailing padding next to an action; `component-meta.json` dropped exposed names that are also props (WPopover `anchor`, WCombobox `open`, WSearch `open`); eight window-size-dependent components hydrated with a mismatch on desktop clients.
- **Variant stories:** scroll progress, app-bar positions, menu and popover placements, transition modes, FAB-menu colours, glass tints, chip wrapping, presence swap modes, nested theme modes, a disabled card.
- **CI:** `.github/workflows/ci.yml` runs typecheck, build, tests with coverage and the CSS size on every push to main and every PR, and builds both Storybooks.
- Total tests: 1766 in 82 files.

**Button shape, expansion panels and gesture precision delivered (Vue, plus React fixes):**
- **Button corners** no longer flicker on press and release: finite pill radius everywhere a radius animates, locked by a `shape morphs` gate.
- **WExpansionPanels / WExpansionPanel** (Vue): single, multiple and mandatory modes; connected or separated groups; elevated, filled and outlined variants; standalone panels; heading levels; subtitle, icon and action slots; animated grid rows with reduced motion; forced colours; disabled styling.
- **Gesture precision** (see [Stability audit](./Knowledge/stability-audit.md) rows 57–67): real touch drags no longer die when the finger starts on a child element; per-pointer slop; one pointer per gesture; release velocity measured at release; flicks for tabs and calendar months; slider grab offset, touch scrolling over sliders and cancel-revert; switch taps that wobble; the bottom-sheet close button works with a mouse; pinch-zoom is never blocked. New core helpers: `createDragSession`, `dragSlop`, `swipeIntent`, `suppressNextClick`, `grabOffset`. React received the capture-loss fix (WSlider, WSwitch, WDialog) and the sheet fix.
- Total tests: 1864 in 85 files.

**Vue component gap review delivered** (see [Vue component gap review](./Knowledge/vue-component-gap-review.md)):
- **New components:** WLoadingIndicator (morphing M3 shapes, contained, determinate), WToolbar (docked/floating, standard/vibrant, FAB, vertical, roving focus through the new `useRovingFocus`), WSideSheet (standard/modal/detached), WCarousel (multi-browse, uncontained, hero, full-screen; core `dom/carousel.ts`), WScrollField (M3 Expressive spinbutton wheel), WDateRangePicker (typeable start/end plus a range calendar).
- **Variants:** WButton toggle (`v-model:selected`, shape morph) and icon widths; WSlider sizes XS–XL, centred and vertical; WTabs icons (stacked/inline); WList `segmented`; WAppBar subtitle and two-line flexible titles; WTooltip `rich` with title and actions.
- Forced-colour borders for the new elevated/background-only surfaces. The gates caught a carousel `:active` rule on disabled controls, a pinch-zoom-blocking `touch-action: none` and an undefined token before the commit.
- Total tests: 2142 in 93 files.

**Vue API review delivered** (see [Vue API review](./Knowledge/vue-api-review.md)):
- **Form binding everywhere:** `error?: string | boolean` on every field (WCheckbox, WSwitch, WGlassSwitch, WSlider, WRangeSlider, WGlassSlider, WScrollField, WRadioGroup message, WChipGroup, WButtonGroup, WFileUpload). Composites emit one `blur` when focus leaves them, groups and switches submit through `name`, WSelect submits an empty value, WFileUpload submits through a synced file input, and `useForm` focuses the right control inside an invalid group.
- **Attributes:** a user `aria-describedby` is merged, not replaced (`joinIds`); WCombobox honours a user `id`; `class`/`style` → root, the rest → the control, on every wrapper.
- **New props/emits/exposes:** `readonly` on WTimePicker and WSelect; WTimePicker `min`/`max`; WRangeSlider `size`; WTooltip `v-model:open`; `opened`/`closed` on WSideSheet and WNavigationDrawer; `focus()` (and `open()`/`close()`) on the pickers, WCheckbox and WScrollField; `defineSlots` on WAspectRatio, WThemeProvider (scoped `mode`, `reducedMotion`) and WTransition.
- **One close-reason vocabulary** (`'esc' | 'backdrop' | 'drag' | …`); `NavigationDrawerCloseReason` exported. Breaking: `'escape'` → `'esc'`, `'scrim'` → `'backdrop'`, `'swipe'` → `'drag'`.
- Fixed a WFileUpload hydration mismatch on touch devices.
- Total tests: 2211 in 94 files.

**Vue directives and cross-library gap components delivered** (see [Vue directives and gap components](./Knowledge/vue-directives-and-gap-components.md)):
- **Directives (3 → 12):** `v-click-outside` (press must start outside, `include`), `v-intersect`, `v-mutate`, `v-resize` (one call per frame), `v-scroll`, `v-touch` (swipes via `swipeIntent`), `v-touch-hold` (swallows the click after a hold), `v-tooltip` (hover, focus-visible and long-press; describedby merged), `v-drag` (2D, bounds, grid, handle, Escape and arrow keys). `createWaveKit({ directives })` registers all, none or a list. Directives find their theme provider through the DOM (`providerRoots`), not `binding.instance`.
- **Core `dom/in-view.ts`:** `meetsInView` and `inViewThresholds` fix the three IntersectionObserver traps (any-overlap `isIntersecting`, the unconditional first callback, elements taller than the viewport); used by `useInView`, `v-intersect`, `v-reveal` and WInfiniteScroll.
- **New components:** WAlert, WBreadcrumbs, WRating, WOtpInput, WNumberInput, WTimeline, WEmptyState, WKbd, WAvatarGroup, WInfiniteScroll and WTreeView (79 Vue components).
- `v-drop` was deliberately not built (native drag-and-drop has no touch or keyboard model); drag-to-reorder stays a candidate.
- Total tests: 2492 in 111 files.

**RTL audit and component depth delivered** (see [RTL audit and component depth](./Knowledge/rtl-audit-and-component-depth.md)):
- **RTL audit** of all 282 stories in headless Chrome: numbers, `hh:mm`, OTP codes and shortcuts always read LTR while labels and AM/PM follow the page; WNumberFlow lays out with `visualNumberParts`; scroll lock reserves the gutter with `scrollbar-gutter`; inputs use plaintext bidi. New guard `test/rtl-css.test.ts` bans physical inline CSS outside `:dir()` rules. WBreadcrumbs chevrons pointed backwards in RTL (`›` is Bidi_Mirrored and was flipped twice); fixed.
- **WListItem swipe:** `revealedAtEnd`, mouse swipes by default, no native drag, slide-back, the post-drag click swallowed.
- **WTreeView:** any data shape (`itemValue`/`itemTitle`/`itemChildren`/`itemDisabled`), select strategies `independent`/`leaf`/`classic`/`trunk` with cascading tri-state, activation, single-open accordion, search with highlight, guide lines, lazy-load errors with retry, `reveal`/`open`/`select`.
- **WBreadcrumbs:** icons and icon-only crumbs, `prepend` slot, router `to`, `maxItems="auto"` (fits on resize), `collapse="menu"` (hidden crumbs as real links), focus-safe `expand()` with custom slots, `maxItemWidth`, full title on keyboard focus.
- **Snackbar:** named queue holds (`pause('hidden')`) fix three pause bugs: hover and focus stopped pausing the next message, and a message promoted while the tab was hidden expired unseen. A host unmounted while hovered no longer leaves a shared queue paused. New **`WSnackbarQueue`** (`v-model` inbox).
- **WSwitch:** submits like a checkbox (nothing while off or disabled; React too), form reset, `trueValue`/`falseValue`, `readonly`, `loading`, `hint`. No indeterminate state, on purpose (ARIA switch has no `mixed`).
- Total tests: 2598 in 112 files; 80 Vue components.

**Deep review delivered** (see [Deep review: motion, switch, lifecycle](./Knowledge/deep-review-motion-and-switch.md)):
- **WSwitch:** `size` `xs`–`xl`, `variant="inset" | "outset"` (thin track, raised overhanging thumb), `orientation="vertical"` (on = up, drag vertically, not mirrored in RTL). Drag travel is measured from the geometry; direction is read once per gesture.
- **Bugs:** WMotion/WPresence exits crashed on WaveKit easing names passed to WAAPI (`cssEasing`); a closed inline WFabMenu reserved its hidden list's space; WThemeEditor overflowed phones (`auto` grid tracks); WTabs leaked a ResizeObserver; WInfiniteScroll could load after unmount; WPresence stagger timers outlived the component.
- **Motion:** headless-Chrome sweeps (styles and pop-in) over all 295 stories, each flag confirmed by per-frame sampling. Added colour blends (tree, chips, list, data-table sort, breadcrumbs, timeline, FAB, nav items, number-input), enter motion for revealed tree rows, the calendar year grid, the switch glyph and nav-bar labels, all with reduced-motion fallbacks. Guard: `test/motion-coverage.test.ts`.
- Total tests: 2635 in 113 files.

**Vuetify parity batch delivered** (see [Vuetify parity: inputs and feedback](./Knowledge/vuetify-parity-inputs-and-feedback.md)):
- **WSwitch:** `shape="square"` and `v-model:indeterminate` (mid-track dash; announced as a mixed checkbox, since ARIA has no mixed switch). This replaces the earlier "no indeterminate" decision.
- **WCheckbox:** the check mark sat 2 px off-centre (svg in the content box) — fixed in both adapters; `indeterminate` is a model and survives clicks while the parent keeps it.
- **Toggle groups:** WButtons with a `value` inside a selectable WButtonGroup join it (`aria-pressed`), with `mandatory` / `'force'`, `max`, `disabled` and the array in document order.
- **Snackbars:** the core queue shows several at once (`maxVisible`, `mode: instant | queue`, `owner`); WSnackbarHost stacks with a FLIP glide and keeps the declaring page's direction when teleported; WSnackbarQueue gets `totalVisible` (3) and `gap`; new **WSnackbar** (`v-model`, no host needed).
- **New WConfirmEdit** (edit a deep copy, OK / Cancel, `isPristine`) and **WTimeInput** (masked typing via core `time-mask.ts`, ↑/↓ per segment, min/max, 12-hour periods, Persian/Arabic digits, commit on blur/Enter).
- Total tests: 2735 in 117 files; 83 Vue components.

**Component review delivered** (see [Component review: focus and input](./Knowledge/component-review-focus-and-input.md)):
- **Focus never falls to `<body>`:** WPopover falls back to the pre-open focus (fixes Escape in the time, date and date-range pickers); WCalendar keeps focus across a month swap; WNumberInput hands focus to the input when − / + disable at a limit; WAlert, the standard WSideSheet and WExpansionPanel move focus on when they close (`rescueFocus`).
- **Leaving transition surfaces take no clicks** (no double "Delete" on a closing dialog).
- **Typed input:** WNumberInput / WOtpInput read Persian, Arabic and full-width digits, grouping in either convention, and keep the value on invalid text; WNumberInput Home/End, held repeat and `aria-valuetext` fixes.
- **Input methods:** Enter / Esc during an IME composition no longer pick, submit or close (WCombobox, WSearch, WNumberInput, WTimeInput, popovers, WDialog, WSideSheet, WNavigationDrawer).
- **Escape order:** an open tooltip takes the first Esc, so the dialog around it stays open.
- **WTextField** floats the label for native date/time/colour inputs and autofill, and slot controls keep their clicks; **WSelect / WCombobox** do not re-emit when re-picking the selection; the WSelect phone sheet uses the `option` slot and a localisable Done.
- React: WDialog, WTooltip and WTextField got the same fixes.
- Total tests: 2776 in 118 files (core 310).

**Pickers, tabs and sliders batch delivered** (see [Component review: pickers, tabs and sliders](./Knowledge/component-review-pickers-tabs-sliders.md)):
- **WTimePicker:** typing into a segment applies live (`11` + Enter now gives 11:30, not the old 9:30), the hour moves on to the minutes once complete, focus selects the segment, an incomplete entry reverts on blur; minute arrows follow the `step` grid and typed minutes snap on OK. New `layout` (`auto` / `portrait` / `landscape`): `auto` turns landscape when the portrait panel would scroll the popover (OK was hidden at 800 px tall). The phone sheet no longer overflows a 360 px screen; the 24-hour inner ring no longer touches the knob.
- **Popovers in RTL:** `-start` / `-end` placements are logical (a `bottom-start` popover lines up with the anchor's right edge in RTL); sides stay physical.
- **WConfirmEdit:** `actions` placed inside another component's slot (a card footer) no longer renders a second fallback row; the Playground wires every prop; new "Own buttons (hideActions)" story.
- **WTabs:** `orientation="vertical"` (indicator on the inline-end edge, ↑/↓) and `size` (`sm` / `md` / `lg`: 32 / 40 / 48 px, stacked 48 / 56 / 64).
- **WSlider:** `marks` (stop dots, optional labels; a label is the `aria-valuetext`; pressing a label jumps there) and an inset `icon`. **WRangeSlider:** `orientation="vertical"` and `marks`.
- **WTimeline:** the horizontal layouts align their rows (subgrid), keep the dot halos unclipped and scroll the active item into view without moving the page.
- **WScrollField:** keys during an IME composition are ignored.
- Total tests: 2852 in 120 files.

**Roving focus and time-input picker delivered** (see [Roving focus and the time-input picker](./Knowledge/roving-focus-and-time-input.md)):
- **One tab stop per group:** WButtonGroup (toggle groups by default, `roving` to opt in or out), WChipGroup (`roving`, default on), WStepper (header buttons; Tab lands on the header nearest the current step) and WSplitButton (← / → between the halves). `useRovingFocus` gained `preferred` and `enabled`, skips hidden inputs and handles only keys pressed on its items.
- **Input chips** hand focus to a neighbour when removed (Backspace: previous; Delete / ×: next), also while the chip is still leaving. **WPopover** restores focus after Esc while its surface is still leaving.
- **WTimeInput:** `picker` (clock button and Alt+↓ open the time panel in a popover, or a sheet on phones; OK keeps the seconds and respects `min` / `max` / `step`) and `formatHint` (grey rest of the shape while typing, also in RTL). The panel is shared with WTimePicker (`WTimePanel`); core `timeMaskHint`.
- **WDialog** takes its direction from where it is declared, not from the focused element (RTL sheets opened from Safari clicks or a `dir="ltr"` field).
- Total tests: 2891 in 121 files.

**Navigation items decided** (see [Navigation, lists and actions §5.1](./Knowledge/navigation-lists-and-actions.md)):
- **WNavItem stays internal.** The containers own selection, layout and closing; a public item would push that wiring onto every app.
- **`to` on navigation items** (bar, rail, drawer, scaffold): `NuxtLink` / `RouterLink` when registered, `<a href>` otherwise. A Ctrl/⌘/Shift/Alt-click on a link opens it elsewhere without selecting. A disabled item is a `type="button"` (it could submit a form before).
- **WNavigationDrawer `sections`:** labelled groups after a divider, one `v-model` across all of them.
- Total tests: 2901 in 121 files.

**WDataTable keyboard grid delivered** (see [Data and forms §3.5a](./Knowledge/data-and-forms.md)):
- **`grid`** (opt-in) makes the table a WAI-ARIA data grid: one tab stop, arrow keys between cells (mirrored in RTL), Home/End, Ctrl+Home/End, PageUp/PageDown. A cell with one control focuses that control; other cells take focus themselves (Enter / F2 in, Esc out). Works with virtual scrolling (5,000 rows checked in Chrome), sorting, search and pagination. Cells were chosen over focusable rows, because row focus is only valid in a treegrid.
- **`row-activate`**: Enter on a cell, or a click (in every mode), so keyboard and pointer share one event. Space toggles the row's selection (Shift: a range).
- Total tests: 2916 in 122 files.

**Variants and sizes completed** (see [Variants and sizes](./Knowledge/variants-and-sizes.md)):
- **Buttons:** `block` now takes `'compact'` too (full width only below 600 px) on WButton, WButtonGroup and WSplitButton. WButton also gets `to` (router link). Sizes are unchanged on purpose.
- **Chips:** `size` xs–xl (WChip, and WChipGroup for the whole group), `color` (six roles), and `to`. A filter chip keeps its own leading icon while unselected.
- **Fields:** `size` xs–xl (40–72 px) and an `underlined` variant on every field and picker. WTextField gets `loading`. The outlined label with a leading icon now lands in the notch at every size, and the picker toggle and steppers scale with the field.
- **Cards:** a built-in header (`title`, `subtitle`, `#leading`, `#trailing`), `orientation="horizontal"`, `loading` and `to`. Spacing fixes for actions right after the media or the header, and for header-only cards.
- Total tests: 2985 in 123 files.

**Full-screen dialog, Liquid Glass tabs and menu completed** (see [Liquid Glass](./Knowledge/liquid-glass.md), section 9):
- **WDialog `fullscreen`** (M3 full-screen dialog): `true`, or `'compact'` for phones only (a basic dialog elsewhere, swapping as the window resizes). Edge to edge, surface colour, no corners or elevation, safe-area padding. A 56 px header holds the close icon, a Title Large title and the new `confirm` slot. The header turns surface-container at elevation 2 once the content scrolls under it. It slides up and is never a bottom sheet. Without full screen, `confirm` goes last in the actions row.
- **WDialog `beforeClose(reason)`**: return `false`, or a promise of it, to keep the dialog open (e.g. "Discard changes?"). Only one decision runs at a time, a vetoed sheet drag springs back, and the slot's `close()` resolves to whether the dialog closed.
- **WGlassTabs** (new): the iOS 26 tab bar. A glass capsule with a selection lens; tabs are drawn twice and the tinted copy is clipped to the lens. Tap or click to select, or **drag the active tab (the lens) onto another tab** and let go. While held, the lens lifts into clear glass, magnifies the tab under it 1.16× and rubber-bands past the ends; release picks the nearest tab. Uses UIKit's spring constants, `touch-action: pan-y pinch-zoom`, the click after a drag is suppressed, and `pointercancel` is handled. WAI-ARIA tabs (automatic or manual activation), RTL, reduced motion and panels.
- **WMenu `glass`** (`true` / `'dark'`): a thick glass panel morphs out of its button and folds back into it (reworked in the review below to match iOS 26), a highlight slides between the rows, and **press and slide** works: press the button, slide onto an item, release to choose. Release only selects once the pointer has moved past the slop.
- **Bugs fixed:**
  - Menus, selects, pickers and popovers inside a modal dialog or side sheet lost keyboard focus: the focus trap pulled it out of their teleported surfaces. The trap now accepts focus in light-dismiss layers opened from inside it, submenus included.
  - WGlass measured its size with `getBoundingClientRect()`, so glass that mounts mid-transform (a scaling popover, a lifted lens) built its refraction map at the shrunken size. A resize never fixed it, because the layout size had not changed. It now uses the layout size.
- Total tests: 3062 in 126 files.

**Glass tabs and glass menu review completed** (see [Liquid Glass](./Knowledge/liquid-glass.md), section 9):
- **WMenu `glass` now opens like iOS 26:** the button's glass becomes the menu. The panel opens **over** the button (top-start corners meet for `bottom-start`, top-end for `bottom-end`, flipped upwards near the bottom of the screen), morphs out of the button's own rect and corner radius on two springs, and the button is hidden while the menu is up. On dismissal the panel folds back into the button, which reappears. Reduced motion cross-fades. Before, the menu scaled in below the button with a gap, and the button stayed visible.
- New building blocks: `computePosition({ cover })` / `useFloating({ cover })`, and WPopover's `cover` and `motion` (`PopoverMotion`: script-driven enter / leave / cancel).
- **WGlassTabs fixes:**
  - The bar overflowed narrow phones: tabs had a hard 76 px (64 px inline) minimum, so a four-tab bar stayed 312 px wide on a 300 px screen. Tabs are now equal grid columns whose 76 px width is a preference, so the bar shrinks with the screen.
  - Text-only tabs ellipsized whole words ("Mo…" at 360 px) because of a fixed 14 px padding. The padding now gives way before the label does.
  - A mouse click on another tab now lifts the lens for the trip, like a tap.
  - Idle tabs gave no pointer feedback; they now dim on hover (precise pointers) and a step more while pressed.
  - Without SVG refraction (Safari, Firefox) the lens used the frosted fallback and blurred the magnified tab; it now stays clear.
  - The right-to-left story put light glass on a fixed light scene, so in the dark theme its labels (which follow the theme, like every `light` glass control) were pale on pale. The story's scene now follows the theme, as the convention expects.
- **WMenu fix:** a glass menu's activator swallowed its first click when `performance.now()` was still 0 (seen under fake timers).
- Total tests: 3090 in 127 files.

**Glass tabs follow-up:**
- **The lifted lens had a torn rim.** The lens lived inside the glass bar, and an element with `backdrop-filter` is a backdrop root: glass inside it only sees the bar. When the lens lifted and grew past the bar's top and bottom edges, the part outside showed nothing to refract, so its rim broke up into jagged noise and the bar's own edge line cut straight through it. The lens is now the bar's sibling inside a new `__frame` (which also carries the press flex), so it refracts the page beyond the bar as well.
- **A touch drag left a keyboard focus ring** on the newly selected tab: the release focused it from script although the finger had never focused anything. Focus now follows a drag only when it was already in the tab list (a mouse press focuses the tab); the tab stop still moves to the new tab.
- Total tests: 3091 in 127 files.

**Time panel arrows stop at min / max** (the open WTimePicker question, decided as in WTimeInput and Vuetify's VTimeInput):
- In the WTimePicker and WTimeInput panels, ↑/↓ used to wrap freely (12-hour too, across noon and midnight) into times that OK could not confirm. They now stop at `min` / `max`, on the `step` grid: 16:30 ↑ with a 17:10 limit and 15-minute steps gives 17:00, and a further ↑ does nothing. They still wrap around midnight on a side with no bound.
- Typing and the dial are not clamped: the range message explains instead. A time that is already outside the range moves freely rather than jumping to a bound.
- WTimeInput's bounds account for the kept seconds (max 17:00:30 with a :45 value stops at 16:59).
- Glass toolbar in a dark theme: checked in Chrome, nothing to fix. Light glass keeps the theme's text colour by design (the Tints story), so the glass tabs now follow the same convention, and their right-to-left story's scene follows the theme.
- Total tests: 3095 in 127 files.

**Glass quality review (2026-12):**
- **Every convex glass folded the backdrop over at its rim.** The ray-traced profile of a convex squircle bends rays so steeply near the edge that the local image scale went negative. The result was a mirrored band (text upside down in the top rim of the default glass) with knots in the corners, which read as a hollow, concave edge. The fold was 5 px on the tab bar, 6 px on the default glass, and up to −4.9 on the switch's lip. The core `refractionProfile` now clamps the profile from the flat top outward (`minScale`, default 0.25; `-Infinity` gives the raw profile). The rim becomes a smooth, convex, up-to-4× magnifying band, and the physical curve is kept wherever it does not fold. The magnifier's convex-circle glass never folded and is unchanged.
- **The tab lens was an upscaled oval when lifted.** It was laid out at the tab size (76 × 54) and scaled up 1.21 × 1.30, which stretched its refraction map. It is now laid out at its lifted size and scaled down at rest, so it is drawn 1:1 when it shows.
- **The press dim stayed on the tab a mouse drag started from**, because `:active` sticks to that tab. It no longer applies once the press becomes a drag.
- Calibration checked in Chrome at 3×. Bar: bezel 16, thickness 24. Lens: bezel 12, thickness 16; a stronger rim warped the magnified labels.

**Glass edges, second pass (2026-12):** after a closer study of iOS 26 (the native tab bar's lens bends the backdrop gently across most of the bubble and splits red from blue only near the rim):
- **The tab bar's lifted bubble has softer edges.** It is a wide convex-circle dome (bezel 24, thickness 18) that squeezes the backdrop at most 2× at the rim (it was 4×, a ringed outline), with a 0.6 px feathered outline, a highlight just inside the edge and a slight red/blue split where content crosses the rim. Its shadow moved to a sibling element, because the mask clips the lens's own.
- **The switch and slider thumbs were scaled up when pressed** (1.45–1.6×), stretching their glass. They are now laid out at the pressed size and scaled down at rest, so the glass is drawn 1:1. The switch's lip profile, which bent outward all round once it could no longer fold (a hollow ring), is now a convex bubble like the slider's.
- **Core / WGlass:** interpolated displacement maps (no rings on wide bezels), `createDispersionMaps`, `createEdgeMask`, `createSpecularMap({ soften })`, and the WGlass props `minScale`, `dispersion` and `feather`. The defaults keep the crisp material elsewhere. New Liquid Glass story: Soft bubble. Details in liquid-glass.md §10.

**Component stability sweep (2026-12):** all 338 stories were run in headless Chrome twice: light, LTR, 1100 px with axe (WCAG 2.2 AA), and dark, RTL, 360 px with the contrast rule. Both passes also checked console errors, horizontal overflow and duplicate ids. There was no overflow, no duplicate id and no component console error. Fixed:
- **WCalendar:** days of the adjacent months were faded with opacity to 3.1:1. They are selectable buttons, so they now use the variant colour at full opacity (above 4.5:1).
- **WNavigationBar `labels="selected"`:** an inactive item was named by `aria-label`, which replaced its whole content, so the badge's "3 unread messages" was lost (axe label-content-name-mismatch). The hidden label is now visually hidden text, so the name carries both the label and the badge, as it does for the active item.
- **WTimeline `horizontal`:** a row that scrolls sideways had nothing focusable in it, so keyboard users could not scroll it (WCAG 2.1.1). While it overflows, the row is now a tab stop with a focus ring and scrolls with the arrow keys.
- **WDialog `fullscreen="compact"`:** in the full-screen layout the story's "Cancel" sat alone at the bottom of the screen, which M3 does not have (the close icon is the cancel). The `actions` slot now receives `fullscreen`, and an actions row that renders nothing takes no space.
- **Stories:**
  - pressing Escape on the nested "Discard changes?" confirm now means "Keep editing" (it was `persistent`, so Escape did nothing);
  - the scroll demos are focusable regions;
  - the flip card is named by its visible face;
  - the glass menu's pencil item reads "Edit".
- **Docs:** escaped backticks shown with a literal backslash in five story descriptions were removed. A repo guard (`test/doc-escapes.test.ts`) now catches them in source doc comments and markdown.
- **Left as is, by WCAG 1.4.3:** the text of disabled controls (a disabled list item, a disabled range slider's label, a disabled field's support text) keeps M3's 38 % opacity, because inactive components are exempt from the contrast requirement.

**New components, part 1 (2026-12)** (see [New components](./Knowledge/new-components.md)):
- **WImg:** a reserved box (aspect ratio or width × height), a fade-in over a blurred `lazySrc`, the placeholder slot or a tonal surface (kept underneath until the fade ends), error state, `srcset`/`<picture>` sources, `fit`/`position`, `rounded`, a legibility `gradient` and overlaid content. Server-rendered images paint before hydration, and an image that finished before Vue listened is settled on mount (core `settleImage`, `parseAspectRatio`).
- **WBanner:** a persistent, non-modal message under the app bar. Short text keeps its actions on its line; when they don't fit they wrap below, at the end, with no measuring. The message (not the buttons) is the live region. Opening and closing push the content (a height reveal, fade only under reduced motion). The actions slot gets `close`; `stacked`, `sticky`, `color`, and an `icon`/`media` slot.
- **WSlideGroup / WSlideGroupItem:** a row or column that scrolls natively, with a fade only on the edge that hides content. Arrows page by whole items, clear of the fade (core `slidePageTarget`); they show on fine pointers when the content overflows, outside the Tab order. The focused item is brought fully into view. Optional headless selection (`v-model`, `multiple`, `mandatory`/`'force'`, `max`, `centerActive`), RTL and vertical.
- **WFooter / WFooterLinks:** a `<footer>` (the `contentinfo` landmark at the top level) with a brand area, titled link columns that fit as many per row as there is room for, and a bottom bar for legal and social links. `surface`, `surface-container` or `inverse` (the content tokens flip, so nested buttons adapt), `dense`, `maxWidth`. Links take `href` or a router `to`, mark the current page and announce external links. New `footer` slot in WNavigationScaffold, clear of the bottom bar. Fixed in passing: nav item labels inherited a 24 px line height, so the bar was 88 px instead of 80.
- **Second review of WBanner, WSlideGroup, WFooter:** a banner that opens later is announced (the live region gets its text after it exists, with no visual change); keyboard dismiss keeps the focus in reading order (shared `rescueFocus` waits for the update before going back); deselecting in a slide group no longer scrolls the row; footer link columns are balanced (4 → 2 → 1, never 3 + 1) in pure CSS; footer docs render in frames; a guard rejects raw HTML tags in story descriptions.
- **WAvatar:** a photo that loaded before hydration no longer stays hidden behind the initials.

**New components, part 2 (2026-12)** (see [New components §5](./Knowledge/new-components.md)):
- **WMaskInput:** a text field that formats as you type (`(###) ###-####`, presets, custom tokens, several masks that grow by length). Literals appear once a character after them is typed, pasted text in either shape is taken, Backspace next to a literal removes the nearest typed character, Persian and Arabic digits are read. The model is the typed characters (or the formatted text with `returnMasked`); `complete` and `change`; a dimmed rest-of-shape hint while focused; an error when a partly filled field is left (`allowIncomplete` opts out). LTR values in RTL pages, a numeric keyboard for digit masks, glass and every WTextField state. Core `maskText`, `maskHint`, `maskRemove`; the format-hint overlay is now shared with WTimeInput (`utils/format-hint.ts`).
- **WColorPicker:** a saturation × brightness square (one 2D slider: both values in `aria-valuetext`, ←/→ and ↑/↓ by 1 %, Shift 10 %, Page and Home / End), hue and alpha sliders, a hex field (WMaskInput), an eyedropper where the browser has one, and swatches as a one-tab-stop listbox. Model in `hex` / `rgb` / `hsl` (any CSS colour in), live `update:modelValue` and one `change` per gesture; greys and black keep their hue. Mirrors in RTL; touch presses on the sliders wait to see if they are a scroll. Disabled, read-only, loading, `hideArea` / `hideSliders` / `hideInputs`, an `actions` slot. Core `parseColor`, `formatColor`, `rgbToHsv`, `hsvFromColor`, `sameColor`.
- **Fixed along the way:** WPopover closed from outside (`v-model:open` set to false by an Apply button inside it) dropped the focus to `<body>`; it returns to the activator now, as after Esc. WMaskInput fires `complete` again for a new complete value (a paste over a full one).

**Field states and open items (2026-12)**:
- **Error announcements:** the support-text live region of WTextField, WSelect, WCombobox, WNumberInput and WOtpInput (and React WTextField) is always in the DOM now, empty and collapsed (`__support--empty`). Before, it was created together with the first error, and screen readers do not announce a region that arrives with its text.
- **Read-only and loading:** `wk-field--readonly` and `wk-field--loading` on every field (Vue and React). Read-only fields have no hover emphasis and no open chevron; the focus indicator stays. WCombobox gained `readonly` (the list never opens, no clear button, chips without remove buttons), WSelect gained `loading` (spinner, `aria-busy`, the list still opens), React WTextField gained `loading`.
- **Floated labels** were truncated at 75 % of their room (the max width was measured before the 0.75× scale): "Combobox · En…" with space to spare. Field spinners were on-surface instead of the accent (`.wk-spinner { color: inherit }` loaded later at the same specificity).
- **Overlay API:** WSearch gained `teleport` and `opened` / `closed` (the suggestions or the full-screen view); WFabMenu gained `opened` / `closed` after its stagger (`utils/motion.ts` `motionSettled`).
- **Checked, no change needed:** WMenu focusing items with `preventScroll: false` does not scroll the page (the surface is fixed; Enter, End, Home with the button at the viewport's bottom). WSearch's glass-surface context reaches only slots that do sit on glass. WTimeInput's format hint lines up in RTL.
- **Docs:** `variant` on WButtonGroup and WSplitButton; README component count (90, plus WSlideGroupItem); a TextField `States` story (four fields × five states) and ReadOnly / Loading stories; story `<code>` readouts stay LTR in RTL.

**Liquid Glass alert and field (2026-12)** (see [Liquid Glass §11](./Knowledge/liquid-glass.md)):
- **WGlassAlert:** the iOS 26 alert. A 320 px glass panel with 40 px corners, a leading-aligned title and message, and 48 px capsule actions: two in a row, three or more (or labels that do not fit) stacked, cancel leading in a row and last in a stack. The preferred action is filled, the destructive one red. Press and slide between buttons, Esc for the cancel action, Enter for the preferred one, no scrim dismiss. Initial focus goes to a field, then cancel, never a destructive action. The panel shrinks in from 1.15× and fades out (fades only under reduced motion), over a 20 % dim with no blur. Fields in its body render flat, without glass on glass. `role="alertdialog"`, keeps the direction of where it is declared.
- **WGlassField:** a floating glass capsule field (48 px, or 36 px `sm`) for bottom bars and search. It has a visually hidden label (or `showLabel`), helper and error text in a live region, `clearable`, `loading`, leading/trailing slots, and 17 px text so iOS does not zoom. Search mode hides the native cancel button, and Esc clears only when there is text. Its text stays legible over any backdrop (tinted glass, small backings behind label and support text) and in RTL (bidi isolation).
- **One modal stack for Esc:** modal WSideSheet and WNavigationDrawer joined WDialog and WGlassAlert on a shared stack. A dialog declared inside a sheet or drawer (teleport off) no longer closes the sheet instead of itself, and a drawer opened from a dialog no longer closes both.
- **Preferences:** under reduced transparency, dark-tinted glass becomes opaque near-black instead of the light theme surface, which had left its white text unreadable.

**Liquid Glass unification (2026-12)** (see [Liquid Glass unification](./Knowledge/liquid-glass-unification.md)):
- **One material, one switch:** `glass?: boolean | 'light' | 'dark'` on WButton, WCard, WDialog, WMenu, WTextField, WSelect, WCombobox, WNumberInput, WSearch, WToolbar, WSwitch, WSlider and WTabs, set site-wide with `createWaveKit({ glass })` or `<WThemeProvider glass>`. A component's own prop wins (`:glass="false"` opts out), and content on a glass surface stays plain. Every component draws the same refractive layer (`WGlass radius="auto"` behind its content), with wash tokens (`--wk-glass-wash-{thin,regular,thick}`, `-dark-*`).
- **Deprecated** (removed in the next major): WGlassToolbar, WGlassSwitch, WGlassSlider and WGlassField. They warn once in development and name their replacement.
- **Fixed on the way:** dark glass under `prefers-contrast: more` was white text on near-white; WGlassSlider's invisible native thumb set the geometry, so presses near the glass thumb's edge jumped the value; `WGlass as="span"` wrapped its slot in a `div`; WMenu `glass` defaulted to `false`, so it could not inherit; dialog reduced motion ignored the provider's `data-wk-reduced-motion`; repeated glass surfaces each built their own maps (now cached by geometry, in Vue and React).
- **React:** the same config, `useGlass` and `<GlassSurface>`. WGlass gained `minScale`, `dispersion` and `feather`; glass on WButton, WCard, WDialog, WTextField, WSwitch and WSlider, each with a parity case.

**Vue gaps still open:**
- `useVirtualList` supports fixed row heights only.
- `WRangeSlider glass` (the lens on two thumbs) is not built yet.
- React ports of WSwitch `shape`/`indeterminate`, WSnackbar, WConfirmEdit, WTimeInput (with its picker and format hint), the toggle group and the roving groups.
- Candidates from the cross-library comparison, now being built in order (see [New components](./Knowledge/new-components.md)): CommandPalette, Splitter, Tour, a drag-to-reorder list. Not scheduled: PullToRefresh, QRCode.
- A headless-Chrome state/geometry job in CI (the §2c scripts), ideally alongside the Playwright visual-regression job.

**Remaining for v1.0:**
1. **Port the other 62 components to React**, plus the 9 new directives (including the 11 gap components from the directives review: WAlert, WBreadcrumbs, WRating, WOtpInput, WNumberInput, WTimeline, WEmptyState, WKbd, WAvatarGroup, WInfiniteScroll, WTreeView; and WRangeSlider, multi-select WCombobox, WSearch, WExpansionPanels and the six components from the gap review: WLoadingIndicator, WToolbar, WSideSheet, WCarousel, WScrollField and WDateRangePicker; and WSnackbar, WConfirmEdit and WTimeInput from the Vuetify parity batch), plus the new Vue-only variants (button toggle and widths, slider sizes/centred/vertical/marks/inset icon, WRangeSlider vertical and marks, tab icons, vertical tabs and tab sizes, WTimePicker landscape layout, WTimeInput picker and format hint, roving tab stops in button/chip groups, steppers and split buttons, navigation `to` and drawer sections, data-table grid mode, segmented list, rich tooltip, button `block="compact"` and `to`, chip sizes/colours/`to`, field sizes/`underlined`/`loading`, card header/horizontal/loading/`to`):
   - Navigation: AppBar, NavigationBar, NavigationRail, NavigationDrawer, NavigationScaffold.
   - Lists, menus and selection: List, Menu, Popover, Select, Combobox.
   - Actions: FAB, FAB menu, ButtonGroup, SplitButton, ChipGroup, Snackbar.
   - Data and forms: the date and time pickers, DataTable, Pagination, Stepper, Form, FileUpload, Skeleton.
   - Motion: Motion, Presence, NumberFlow, TextReveal, StackCards, ScrollProgress.
   - Glass controls and the ThemeEditor.
   - Lists, menus and selection also include ExpansionPanels.
   - React's WSlider and WTabs still use the older gesture code: port touch slop, grab offset, cancel-revert and `swipeIntent` from Vue, and use `createDragSession` for every swipe surface that gets ported.
   - Apply the API-review conventions to the existing React fields too (WCheckbox, WSwitch, WRadioGroup, WSlider): string `error` with a linked message, one `blur` per composite, merged describedby, `name`.
   - Port with the audit patterns: attribute routing, `aria-controls` only while open, the card overlay, client-only teleports while hydrating, and `open && ready` focus watchers.
2. **`@wavekit/angular`:** signals and standalone components, with the parity contracts extended to a third renderer.
3. **Shared story specs:** generate both Storybooks' stories from the parity contracts.
4. **Visual regression:** Playwright screenshots of both Storybooks, to compare motion, layout and pixels, which DOM parity cannot see.
5. **Stable API:**
   - Share prop types through core, so variant unions cannot drift (WButton's order had drifted).
   - Semver with changesets.
6. **A docs site** hosting both adapters and the theme editor.
7. **React-side tooling:**
   - Per-component `llms.txt` and MCP entries for React usage.
   - A Next.js recipe for flash-free colour mode.

## Ongoing quality gates
- Every component: WAI-ARIA pattern, keyboard map, touch behaviour, reduced-motion behaviour, RTL, story, tests.
- Coverage target ≥ 90 % for core and ≥ 80 % for components; axe checks in Storybook (`a11y.test: 'error'`).

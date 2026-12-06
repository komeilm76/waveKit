# WaveKit Roadmap

## ✅ v0.1: Foundations + Vue (this milestone)
- `@wavekit/core`: OKLCH theming (WCAG AA tested), spring engine → CSS `linear()`, M3 Expressive motion tokens, Liquid Glass physics, ripple, tilt, focus trap stack, scroll lock, generated `tokens.css`, motion utilities.
- `@wavekit/vue`: plugin, config context, 8 composables, `v-ripple`, and 14 components: ThemeProvider, Button, Switch, Checkbox, TextField, Slider, Tabs, Dialog/BottomSheet, Tooltip, Card (3D tilt), Glass, AspectRatio, Transition, Spinner.
- Vitest: 203 tests (unit, component, story smoke tests, token guard). Storybook 11 with docs, a11y, theme/motion/RTL toolbars and device viewports.
- Knowledge base: `docs/Knowledge/`.

## 🚧 v0.2: Essential components (ordered by usage frequency)
**Shipped so far (items 1–5):**
- `@wavekit/core`: `computePosition` + `autoUpdate` (flip, shift, size, transform-origin, visual viewport), `onDismiss` (outside pointer-down, Escape layer stack), list navigation (disabled skipping, RTL, typeahead), gesture physics (velocity tracker, shared dismiss thresholds, rubber band), `createToastQueue`, wavy path generators, `getInitials` / `hashString`.
- `@wavekit/vue`: `WPopover`, `WMenu`, `WSelect` (popover on desktop, bottom sheet on phones), `WRadio` / `WRadioGroup`, `WChip` / `WChipGroup`, `WBadge`, `WAvatar`, `WProgress` (linear/circular, flat/wavy), `WSnackbarHost` + `useSnackbar`, plus `useFloating` and `useThemeScope` (teleported surfaces keep the provider's theme).
- 315 tests; [knowledge doc](./Knowledge/positioning-and-composite-widgets.md).

| # | Item | Status |
|---|---|---|
| 1 | Radio / RadioGroup; Select / Combobox (listbox, typeahead) | ✅ (virtualised lists and an editable/autocomplete combobox → open) |
| 2 | Menu / Dropdown (anchored, touch-friendly), Popover | ✅ (submenus → open) |
| 3 | Snackbar / Toast (queue, swipe to dismiss, live region) | ✅ |
| 4 | Chip / ChipGroup (filter, input, assist, suggestion), Badge, Avatar | ✅ |
| 5 | Progress: linear and circular, **M3 wavy** determinate and indeterminate | ✅ |
| 6 | Navigation: AppBar, NavigationBar (bottom), NavigationRail, Drawer, adapting by window size class | ⏳ next |
| 7 | List / ListItem (swipe actions on touch), Divider | ⏳ |
| 8 | Icon button group / **shape-shifting button group**, Split button, FAB plus extended FAB | ⏳ |

## v0.3: Motion and effects
- `WMotion` / `v-motion`: declarative `initial`/`enter`/`leave`/`whilePress`/`whileHover` driven by spring tokens
- **Shared-element transitions** (card → dialog) with FLIP plus the View Transitions API where supported
- Scroll-driven utilities (native `animation-timeline`, with an IntersectionObserver fallback)
- Number flow (animated digits), text reveal (screen-reader safe), stacking-scroll cards, grid stagger
- Glass components: GlassToolbar, GlassSwitch (lip surface), GlassSlider, magnifier
- Move component CSS into `core/styles/components/` (framework-neutral)

## v0.4: Data and forms
DatePicker / TimePicker (touch-friendly), DataTable (sort, filter, virtual scroll, responsive card mode), Form validation helpers, File upload (drag and drop plus camera on mobile), Stepper, Pagination, Skeleton.

## v0.5: Ecosystem
Theme editor and presets, Figma variables export generated from TS tokens, `llms.txt` and an MCP server, a CLI (`npx wavekit add`), Nuxt module, playground.

## v1.0: Multi-framework
- `@wavekit/react` (hooks + same CSS), `@wavekit/angular` (signals + standalone components)
- Shared story specs and a cross-framework visual regression suite (Playwright + Storybook)
- Stable API, semver, documentation site

## Ongoing quality gates
- Every component: WAI-ARIA pattern, keyboard map, touch behaviour, reduced-motion behaviour, RTL, story, tests.
- Coverage target ≥ 90 % for core and ≥ 80 % for components; axe checks in Storybook (`a11y.test: 'error'`).

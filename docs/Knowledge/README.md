# WaveKit Knowledge Base

> Research, design principles and engineering lessons behind WaveKit.
> Rule of this folder: **every new skill or piece of knowledge gets written down here**, precisely and with its consequences for WaveKit.

_Last updated: 2026-12-06_

## How to read this folder

| If you want to… | Read |
|---|---|
| Understand what each studied library does well and badly | [`sources/`](./sources) (one file per source) |
| See how WaveKit positions itself against all of them | [Competitive analysis](./competitive-analysis.md) |
| Learn the UX rules every component must follow | [UI/UX principles](./ui-ux-principles.md) |
| Understand springs, motion tokens, transitions, 3D/perspective | [Motion system](./motion-system.md) |
| Understand the Liquid Glass physics and implementation, the glass tabs (lens, drag between tabs) and glass menu (morph, press and slide), and the iOS 26 glass alert (capsule actions, press and slide, one modal stack for Esc) and glass field (48 pt capsule, text over any backdrop) | [Liquid Glass](./liquid-glass.md) |
| Decide how Liquid Glass fits the library: one `glass` prop on the standard components plus a site-wide switch (`createWaveKit({ glass })`, `<WThemeProvider glass>`), what each component does with it, the deprecated `WGlass*` twins, the consistency audit and the performance budget | [Liquid Glass unification](./liquid-glass-unification.md) |
| Build for mouse + touch + pen + keyboard, phone → desktop | [Multi-device input](./multi-device-input.md) |
| Understand colour, OKLCH, tokens and theming | [Design tokens & colour](./design-tokens-and-color.md) |
| Understand the architecture (core + adapters) | [Architecture](./architecture.md) |
| Build overlays, menus, selects, snackbars; positioning, focus models, live regions, gestures | [Positioning & composite widgets](./positioning-and-composite-widgets.md) |
| Build submenus, virtual lists, search/combobox, adaptive navigation (router links, drawer sections, why WNavItem stays internal), swipe lists, button groups and FABs | [Navigation, lists, search & actions](./navigation-lists-and-actions.md) |
| Animate from JS: poses, interruptible springs, gestures, exits/stagger, FLIP and shared elements, scroll-driven effects, number flow, text reveal, glass controls | [Motion engine & effects](./motion-engine-and-effects.md) |
| Build date/time pickers, data tables (and their keyboard grid mode), pagination, forms with good error timing, file upload, steppers, skeletons | [Data and forms](./data-and-forms.md) |
| Build themes, presets and the theme editor; export DTCG/Figma tokens; the CLI, MCP server, `llms.txt`, component metadata and the Nuxt module | [Ecosystem and tooling](./ecosystem-and-tooling.md) |
| Port components to React (or any framework) with identical DOM; reimplement Vue's `<Transition>`; prove parity; test React 19 | [React adapter & parity](./react-adapter-and-parity.md) |
| Keep components stable: story audit (axe, ID refs, leaks, SSR/hydration), DOM-less SSR, attribute routing, overlay hydration, forced colours; the 19 bugs found and the patterns that prevent them | [Stability audit](./stability-audit.md) |
| See which M3 components and variants the Vue package covers, what the December 2026 gap review added, and what was deliberately skipped | [Vue component gap review](./vue-component-gap-review.md) |
| Follow the props/slots/emits conventions: `error` on every field, one `blur` per composite, native `name`, merged describedby, one close-reason vocabulary, exposed `focus()` | [Vue API review](./vue-api-review.md) |
| Build on the new components (WImg: reserved box, fade over a blurred preview, SSR-safe load status; WBanner: wrap-based layout, message-only live region; WSlideGroup: paging by whole items, fades only where content hides; WFooter: one landmark with titled link columns, scaffold slot clear of the bottom bar) and their design decisions | [New components](./new-components.md) |
| Use the 12 directives (click-outside, intersect, mutate, resize, scroll, touch, touch-hold, tooltip, drag, ripple, motion, reveal); see the 11 cross-library gap components (alert, breadcrumbs, rating, OTP, number input, timeline, empty state, kbd, avatar group, infinite scroll, tree view); why IntersectionObserver needs `meetsInView` | [Vue directives and gap components](./vue-directives-and-gap-components.md) |
| Find state changes that snap (per-frame sampling beats snapshots), gate `@starting-style` on a post-mount class, WSwitch geometry variables (sizes, vertical, inset/outset), lifecycle leak checklist | [Deep review: motion, switch, lifecycle](./deep-review-motion-and-switch.md) |
| Vuetify 4.4 as a checklist: mixed switch ARIA, checkbox centring, toggle groups from slotted buttons, multi-visible snackbars and owned toasts, teleport direction, confirm-edit drafts (proxy-aware `deepEqual`), time masking | [Vuetify parity: inputs and feedback](./vuetify-parity-inputs-and-feedback.md) |
| Keep focus off `<body>` (`rescueFocus`, popover fallback, calendar month swap), leaving surfaces take no clicks, typed numbers in any script (full-width too), IME `isComposing` guards, Escape closes only the top layer (window-capture tooltips) | [Component review: focus and input](./component-review-focus-and-input.md) |
| Glass states, state by state: focus moved from pointer handlers (`focusFromPointer`), the keyboard state after a pointer press, field actions that keep the input's focus, press-and-slide from a menu row, disabled/loading glass buttons, the outset glass switch | [Glass states review](./glass-states-review.md) |
| Glass scenarios, layout by layout: vertical glass tabs (the visionOS model), what the glass tab bar keeps from `WTabs` (swipe, align), glass slider sizes, multiline labels, picker and group glass, a layer's surface vs its activator, opaque full-screen dialogs | [Glass scenario review](./glass-scenario-review.md) |
| Time-picker typed input and landscape layout, logical popover `start`/`end` in RTL, WConfirmEdit actions in nested slots, vertical tabs and tab sizes, slider marks / inset icon / vertical range, horizontal timeline subgrid | [Component review: pickers, tabs and sliders](./component-review-pickers-tabs-sliders.md) |
| One tab stop per group (`useRovingFocus` `preferred` / `enabled`; button group, chip group, stepper, split button), input-chip focus after removal, popover focus restore while leaving, the shared time panel, WTimeInput picker and RTL-safe format hint, dialogs keep their declared direction | [Roving focus and the time-input picker](./roving-focus-and-time-input.md) |
| Keep RTL right (what always reads LTR, Bidi_Mirrored glyphs, the `rtl-css` guard); the depth pass on tree view, breadcrumbs, snackbar queue holds, switch forms and list swipes | [RTL audit and component depth](./rtl-audit-and-component-depth.md) |
| Menus open and close right: touch compatibility clicks over a glass menu, GPU-canvas `toDataURL` stalls (use `willReadFrequently`), morphing from a pressed button (`layoutRect`), Tab out of a teleported menu, picker focus returns to its opener; the 23-field contract matrix (`focusInto`, `useExposedFocus`) | [Component review: menus and fields](./component-review-menus-and-fields.md) |
| Size and variant scales for buttons (`block`, compact-only full width), chips (xs–xl, colours), fields (xs–xl via seven geometry variables, `underlined`, `loading`) and cards (header, horizontal, loading); why fill-the-container needs a sized parent | [Variants and sizes](./variants-and-sizes.md) |
| Avoid pitfalls we already hit (Vue, React, TS, Vitest, Storybook 11) | [Engineering lessons](./engineering-lessons.md) |

## Source studies

| # | Source | Category | Key takeaway for WaveKit |
|---|---|---|---|
| 01 | [MUI](./sources/01-mui.md) | React component library | Breadth and docs quality are the bar; avoid runtime CSS-in-JS and React lock-in |
| 02 | [Ant Design](./sources/02-ant-design.md) | React enterprise system | Algorithmic theming and "AI-friendly" docs/CLI; values-driven design |
| 03 | [Vuetify](./sources/03-vuetify.md) | Vue Material library | Our direct Vue competitor; strong ecosystem, but Material-bound and heavy |
| 04 | [ui-layouts.com](./sources/04-ui-layouts.md) | Copy-paste effect blocks | Delight sells; but blocks are not a system |
| 05 | [Material Design 3 (Expressive)](./sources/05-material-design-3.md) | Design system spec | Spring motion tokens, shape morphing, dynamic colour, window size classes |
| 06 | [kube.io Liquid Glass](./sources/06-kube-liquid-glass.md) | Technique article | Physically-based refraction with SVG filters |
| 07 | [Animate.css](./sources/07-animate-css.md) | CSS animation utilities | Simple class API, CSS variables, reduced-motion etiquette |
| 08 | [Motion (motion.dev)](./sources/08-motion.md) | Animation library (React/Vue/JS) | Hybrid WAAPI engine, layout animations, accessible gestures |
| 09 | [GSAP](./sources/09-gsap.md) | Animation platform | Timelines, ScrollTrigger, Flip, Draggable + inertia |
| 10 | [Anime.js](./sources/10-animejs.md) | Modular animation library | Small modules, stagger grids, layout API, scope/media queries |
| 11 | [Apple — Liquid Glass](./sources/11-apple-liquid-glass.md) | Platform design language (iOS 26 → 27) | The primary spec: lensing, bubbles, the container compositing model; iOS 27's diffusion tuning, darkened edge + brighter specular, the graduated transparency slider, no opt-out |
| 12 | [Glisse](./sources/12-glisse.md) | React Liquid Glass primitives | The field's glass vocabulary confirmed: Size/Depth/Bend/Dispersion/Zoom/Frost ≈ the WGlass contract; claims Safari support (study its technique) |

## Glossary

| Term | Meaning |
|---|---|
| **Spatial spring** | Spring used for position, size, rotation and corner radius. It may overshoot (bounce). |
| **Effects spring** | Spring used for colour and opacity. It is critically damped and never overshoots. |
| **Damping ratio (ζ)** | 1 means no bounce; below 1 bounces; above 1 is sluggish. |
| **Stiffness (k)** | Spring strength. Higher is faster. |
| **`linear()` easing** | CSS easing made of many points. It lets CSS replay a real spring curve with no JavaScript. |
| **Window size class** | M3 breakpoints by window width: compact below 600, medium 600–839, expanded 840–1199, large 1200–1599, xlarge 1600 and up. |
| **Tonal palette** | A hue/chroma family sampled at lightness "tones" from 0 to 100. Roles such as `primary` and `on-primary` pick tones. |
| **OKLCH** | A perceptual colour space (lightness, chroma, hue). Equal steps look equal. |
| **FLIP** | First, Last, Invert, Play: animate layout changes cheaply using transforms. |
| **Hit area / touch target** | The interactive area, which can be bigger than the visible element. WaveKit's minimum is 48×48 px. |
| **Roving tabindex** | In a composite widget only one item has `tabindex=0`, and arrow keys move between items. |
| **`aria-activedescendant`** | "Virtual focus": DOM focus stays on a container (e.g. a combobox) and this attribute names the currently highlighted child by id. |
| **Light dismiss** | Closing a non-modal surface by pointer-down outside or Escape, without an explicit close button. |
| **Live region** | An element (`role="status"` / `"alert"`, `aria-live`) whose content changes are announced by screen readers. It must exist before its content changes. |
| **Visual viewport** | The part of the page actually visible on screen. It shrinks when the mobile keyboard opens or the user pinch-zooms (`window.visualViewport`). |
| **Virtualisation** | Rendering only the rows in (and just around) the viewport, with spacer elements standing in for the rest, so 10 000-item lists stay fast. |
| **Hover intent** | A short delay (120 ms) before hover opens something, so sweeping the pointer across items doesn't flash every submenu. |
| **Direction accumulator** | Scroll distance summed only while the scroll direction stays the same; used to hide/show bars without flicker. |
| **Armed (swipe)** | The state where releasing a swipe will commit the action; signalled by colour, an icon pop and a haptic tick. |
| **Pose** | A flat set of animatable channels (`x`, `scale`, `rotate`, `radius`, `opacity`, `blur`…) that WaveKit composes into one `transform`/`filter` in a fixed order. |
| **Interruption with velocity** | When a new target arrives mid-animation, the new spring starts from the current position *and speed*, so reversals feel physical instead of restarting from rest. |
| **Presence** | Keeping an element mounted until its exit animation finishes (`WPresence` + the exit registry). |
| **Stagger** | Offsetting the start of sibling animations. WaveKit staggers linearly, from the centre, or as a 2-D euclidean ripple across a grid, capping the total spread at 600 ms. |
| **Shared element / `layoutId`** | Two elements with the same id are treated as one: the newcomer FLIPs from the old one's box and radius (card → dialog), then back on close. |
| **Scroll-driven animation** | A CSS animation whose progress follows a scroll position (`animation-timeline: scroll()` / `view()`) instead of time; it runs on the compositor. |
| **Place-value key** | Number-flow digits are keyed by their power of ten (`i0` = units), so adding a digit doesn't re-animate the others. |
| **PlainDate** | A calendar day (`{ year, month, day }`) with no time and no time zone, exchanged as an ISO string. A birthday is a PlainDate, not an instant. |
| **Grapheme** | What a user perceives as one character (👨‍👩‍👧, é, क्षि). One grapheme can be several code points and even more UTF-16 units. |
| **Reward early, punish late** | The error-timing policy: show an error only after blur or submit, but clear it on the very keystroke that fixes it. |
| **Natural sort** | Ordering that compares digit runs as numbers ("Item 2" before "Item 10"); `Intl.Collator({ numeric: true })`. |
| **Staged selection** | On a phone sheet, a pick is held until OK is pressed, so a mis-tap can be cancelled. On desktop a click commits immediately. |
| **Card mode** | A data table rendered as one card per row (label/value pairs) on compact windows instead of a sideways-scrolling table. |
| **Share code** | A theme (seeds, roundness, motion, fonts) encoded as compact base64url JSON, so a theme fits in a link (`?theme=…`). |
| **DTCG** | The W3C Design Tokens Community Group format (stable 2025.10): `$value` + `$type` JSON that design tools exchange. |
| **MCP** | Model Context Protocol: JSON-RPC tools that AI assistants call. Since 2026-07-28 there is no handshake; the version travels on every request. |
| **`llms.txt`** | A Markdown index at a site's root for language models: H1, blockquote summary, H2 link lists, with `.md` twins of pages. |
| **Lip surface** | Glass height profile with a raised rim and a concave centre; used for the pressed glass-switch thumb. |

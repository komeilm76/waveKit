# Liquid Glass unification: one material, not a second component set

_Study of 2026-12-12. Question asked: should Liquid Glass be a variant/config of the standard components, switchable for a whole site, instead of separate `WGlass*` components? What does it cost, what breaks, and is it the most efficient route?_

## 1. Where the library stands

| Kind | Components | API | Material actually drawn |
| --- | --- | --- | --- |
| Primitive | `WGlass` | `radius`, `bezel`, `thickness`, `refraction`, `blur`, `specular`, `surface`, `tint`, `fallback`, `minScale`, `dispersion`, `feather` | Refraction (Chromium), frosted fallback elsewhere |
| Standalone glass components | `WGlassAlert`, `WGlassField`, `WGlassMagnifier`, `WGlassSlider`, `WGlassSwitch`, `WGlassTabs`, `WGlassToolbar` | `tint: 'light' \| 'dark' \| 'none'` | Refraction |
| Glass built into standard components | `WButton variant="glass"`, `WCard variant="glass"`, `WDialog glass` (boolean), `WMenu glass` (`boolean \| 'light' \| 'dark'`) | Three different spellings | Button, card, dialog: **frosted blur only**. Menu: refraction |

Feature parity between the pairs (from `component-meta.json`):

| Standard | Glass twin | Gap |
| --- | --- | --- |
| `WSwitch` (20 props: sizes, vertical, inset/outset, square, icons, `readonly`, `loading`, `indeterminate`, `hint`, `trueValue`/`falseValue`, form reset) | `WGlassSwitch` (5 props) | 15 props. Forms differ: the glass switch submits `""` when off and ignores form reset; `WSwitch` submits nothing when off, like a checkbox |
| `WSlider` (16 props: sizes, vertical, centred, marks, ticks, bubble, inset icon, `name`) | `WGlassSlider` (8 props) | 8 props, no `name` |
| `WTextField` (prefix/suffix, multiline, counter, password reveal, 5 sizes, 3 variants) | `WGlassField` | No prefix/suffix, multiline, counter or password reveal. Has `submit`, search Esc-to-clear and a hidden label of its own |
| `WToolbar` (floating/docked, vibrant, fixed, hide on scroll, `fab` slot) | `WGlassToolbar` | Static capsule only |
| `WTabs` (variants, align, vertical, sizes, swipeable panels) | `WGlassTabs` | Lens, drag between tabs; no vertical, no sizes |

So a developer who wants a glass site today has to swap component names (and lose features), and the four standard components that already say "glass" draw two different materials. A site cannot be switched to glass by configuration.

## 2. Consistency audit of the glass foundation

| # | Finding | Severity | Fix |
| --- | --- | --- | --- |
| 1 | `WButton`, `WCard` and `WDialog` "glass" is a frosted blur; `WMenu`, which is opened from such a button, is real refractive glass. The morph from button to menu changes material mid-flight | Visual inconsistency | One material: the glass layer (§4) on all of them |
| 2 | Every glass component invents its own legibility wash: field 55 %, menu 62 %, alert 70 % of `surface-container`; dark 38 %, 55 %, 60 % black | Drift | Tokens: `--wk-glass-wash-{thin,regular,thick}` and `-dark-*` (Apple: larger glass is a thicker material) |
| 3 | `prefers-contrast: more` turns every `.wk-glass` into 88 % of the theme surface, also dark glass, whose text stays white: white on near-white | **A11y bug** | Dark glass gets an opaque dark surface under more contrast, as it already does under reduced transparency |
| 4 | `WGlassSlider`: the range input that takes the pointer is invisible and unstyled, so its native 16 px thumb, not the 36 px glass thumb, sets the geometry. Pressing the visible thumb near its edge jumps the value (by up to ~10 % on a 300 px slider), and taps land up to ~10 px off. The ratio is also not clamped, so a model outside `min`–`max` draws the thumb off the track | **Bug** | Native thumb sized to the glass thumb; ratio clamped |
| 5 | `WGlass` always wraps its slot in a `<div>`, also when rendered `as="span"` inside a `<button>` (switch thumb): a `div` in phrasing content is invalid HTML | Markup | The wrapper is a `span` when `as` is a phrasing element |
| 6 | Maps are built per instance with no sharing. Measured (Node, `core/glass`): 1.6 ms for a 120 × 40 button (+~1 ms PNG encode), 4.7 ms for 320 × 200, 31 ms for 800 × 600. Thirty identical glass buttons are one ~80 ms long task at mount | Performance | Cache data URLs by geometry: identical surfaces build once |
| 7 | `WMenu glass` defaults to `false`, so it could never follow a global setting | API | `undefined` = inherit |
| 8 | `tint` vocabulary: `light` actually means "theme-adaptive" (it keeps the theme's text colour in dark mode too) | Naming | Kept (renaming breaks every glass user); documented as "adaptive" |

Points 3–6 are defects regardless of the decision below and are fixed in this pass.

## 3. Options

| | A. Keep separate `WGlass*` components | B. `variant="glass"` everywhere | C. **`glass` material prop + global config** (recommended) | D. CSS-only theme switch |
| --- | --- | --- | --- | --- |
| Site-wide switch | No | No (variant must be set on each use) | Yes: `createWaveKit({ glass: true })` or `<WThemeProvider glass>`, nestable, `:glass="false"` for dense regions | Yes |
| Feature parity | Each glass twin must re-implement its standard twin forever (WGlassSwitch is 15 props behind) | Yes | Yes: one implementation, the material is a layer | Yes |
| Composes with existing variants | – | No: a button cannot be both `filled` and `glass`, a field cannot be `outlined` and `glass` | Yes: `filled` + glass = tinted glass (Apple's `.glassProminent`), `tonal`/`outlined`/`elevated` + glass = clear glass | Yes |
| Real refraction | Yes | Yes | Yes | **No**: refraction needs a per-element SVG filter built from the element's size; CSS alone can only blur |
| API size | 7 extra components, 7 extra sets of docs | One more enum value per component | One optional prop per component (`glass?: boolean \| 'light' \| 'dark'`), same meaning everywhere | None |
| Breaking changes | None | `WDialog glass`/`WMenu glass` change spelling | None: `variant="glass"` (button, card) stays as an alias; `WGlass*` stay | None |
| Bundle | – | +WGlass in each component chunk | +WGlass in each component chunk: core glass maths are 3.4 kB min / **1.6 kB gzip**; nothing runs unless glass is on | 0 |

Why C and not B: glass is a **material**, orthogonal to emphasis. Material 3's variants (`filled`, `tonal`, `outlined`, `text`) say how prominent an action is; glass says what the surface is made of. iOS 26 makes the same split (`.glass` and `.glassProminent`). A variant forces a choice between the two and makes a global switch impossible (the switch would have to overwrite every variant). C also matches the API that already exists on the newest pieces (`WMenu glass: boolean | 'light' | 'dark'`).

## 4. Architecture (C)

**Core (framework-neutral, shared with React):**
- `WaveKitConfig.glass?: GlassPreference` (`boolean | 'light' | 'dark'`), carried by `resolveProviderConfig` like `motion` and `ripple`.
- `resolveGlass(local, inherited) → 'light' | 'dark' | null`: an explicit prop wins (`false` turns glass off inside a glass site), `undefined` inherits.
- Material tokens: `--wk-glass-wash-thin | regular | thick` (adaptive) and `--wk-glass-wash-dark-thin | regular | thick`. Controls use thin, bars regular, menus, dialogs and cards thick.

**Vue:**
- `useGlass(() => props.glass)`: the resolved tint for a component, or `null`.
- `createWaveKit({ glass })` and `WThemeProvider glass` (props > preset > parent, like every provider setting; teleported menus and dialogs get it through context).
- **The glass layer.** A glass component keeps its own DOM and gains one decorative child, `<WGlass class="wk-glass-layer">`, absolutely positioned behind its content (`isolation: isolate` on the host, `z-index: -1` on the layer, `border-radius: inherit`, `pointer-events: none`). `WGlass radius="auto"` reads the host's computed corner radius, so the refraction map follows theme roundness. Consequences:
  - No component is rewritten or re-parented: its states, focus ring, ripple and ARIA are untouched.
  - The host must not become a backdrop root (no `opacity` < 1, `filter`, `mask` or `clip-path` on it or its ancestors while glass shows), the existing glass rule.
  - Safari and Firefox get the frosted fallback from the same layer, so every engine draws the same component.

**Where the global switch applies.** Components with a glass surface follow it: buttons with a container (`filled`, `tonal`, `elevated`, `outlined`; a `text` button has no surface and stays text unless `glass` is set on it), cards, dialogs, menus, toolbars, horizontal tabs, fields, switches and sliders. Components where glass hurts reading or density never take it: data tables, lists, calendars, timelines, trees, skeletons, progress, badges, avatars, dividers.

**Performance budget.** Frame cost scales with the number of refracting surfaces on screen. Headless Chromium (software GL, so pessimistic) scrolling a striped page under 120 × 40 surfaces: 10 surfaces keep 16.7 ms frames; 30 surfaces cost 50 ms median frames with refraction and 16.7 ms with a plain blur; 60 cost 150 ms vs 50 ms. On a GPU the absolute numbers are far lower, but the ratio (refraction ≈ 3× a blur) holds. Guidance: keep refracting surfaces in view to about 20; turn glass off (`<WThemeProvider :glass="false">`) for dense content regions such as forms with many fields and card grids. The map cache (§2 #6) removes the mount cost of repeated surfaces.

**Accessibility.** Text on glass sits on the material washes; dark glass carries white text and becomes opaque near-black under reduced transparency and more contrast; forced colours get a `CanvasText` border (existing rule). Glass never removes a state style: hover, focus, pressed, disabled, read-only and loading keep the standard component's rules.

## 5. What happens to `WGlass*`

| Component | Becomes | Why |
| --- | --- | --- |
| `WGlass` | Stays: the primitive (and the layer) | – |
| `WGlassToolbar` | `WToolbar glass` covers it; kept as a thin deprecated alias | No behaviour of its own |
| `WGlassSwitch`, `WGlassSlider` | `WSwitch glass`, `WSlider glass` (the glass bubble thumb, with every standard feature); kept as deprecated aliases | The twins are 15 and 8 props behind |
| `WGlassField` | `WTextField glass` (and every field built on the field styles: select, combobox, number input, pickers); `WSearch glass` is the glass search capsule. Kept as a deprecated alias | Its search extras (`submit`, Esc clears) live in `WSearch` |
| `WGlassTabs` | `WTabs glass` renders it for horizontal tabs; stays public | Its lens and drag interaction is genuinely different and well tuned |
| `WGlassAlert` | Stays | An alert pattern (`actions`, press and slide), not a dialog skin. `WDialog glass` is the general case |
| `WGlassMagnifier` | Stays | An effect, not a skin of a standard component |

Removal of the deprecated aliases is a breaking change: proposed for the next major, not now.

## 6. Decision and what was built

Decided on 2026-12-12: **C**, the global switch covers **every glass-capable component**, and `WGlassToolbar`, `WGlassSwitch`, `WGlassSlider` and `WGlassField` are **deprecated aliases** (removed in the next major). `WGlassTabs`, `WGlassAlert`, `WGlassMagnifier` and `WGlass` stay first-class.

**Using it.**

```ts
app.use(createWaveKit({ glass: true }))          // the whole app ('dark': white text over photos)
```

```vue
<WThemeProvider glass>…</WThemeProvider>          <!-- one subtree -->
<WThemeProvider :glass="false">…</WThemeProvider> <!-- a dense region back to opaque -->
<WButton :glass="false">…</WButton>               <!-- one component -->
<WTextField glass="dark" />                       <!-- one component, without a site setting -->
```

- **Precedence:** a component's own `glass` prop → (unless it sits on a glass surface) the nearest provider's `glass` → off. `glass` is not written onto the provider element, so it never leaks into CSS.
- **`'light'` means adaptive:** it keeps the theme's text colour, so it is light glass in light mode and dark glass in dark mode. `'dark'` is always dark glass with white text, for photos and video in either mode.
- **Content of a glass surface stays plain.** Glass refracts only what is behind its own backdrop root, so glass inside glass would show the panel, not the page, and stack two washes. A button in a glass card or a glass toolbar is therefore not glass unless its own prop says so. Floating layers (menus, dialogs) are surfaces of their own and do follow the site setting from inside a glass surface.
- **Fields inside a `WGlassAlert`** draw flat on the panel (a translucent fill, a rim on focus and error), whatever their variant; an explicit `glass` prop still wins.
- **Glass needs something behind it.** A `WThemeProvider` paints the page background by default (`app`); over a photo or a coloured backdrop, give it `:app="false"`.
- **Dense regions:** keep about 20 refracting surfaces in view. Turn glass off for forms with many fields, card grids and toolbars full of buttons.

**What each component does with it.**

| Component | Glass | Material |
| --- | --- | --- |
| `WButton` | A layer behind the label. `filled` is tinted glass, `tonal`, `outlined` and `elevated` clear glass; `text` only with its own prop. `variant="glass"` stays as an alias | thin |
| `WButtonGroup`, `WSplitButton` | `glass` is a scope for the buttons they render or slot (and the split button's menu), as `<WThemeProvider glass>`; connected groups keep the segmented shape, and a pressed glass button keeps its resting corners (the glass follows each corner, liquid-glass.md §21) | thin |
| `WTextField`, `WSelect`, `WCombobox`, `WNumberInput`, `WDatePicker`, `WDateRangePicker`, `WTimePicker`, `WTimeInput` | The filled layout on a rounded glass container whose rim lights up on focus (red in error); support text gets a small backing. Interactive: a light follows the pointer, a press blooms it and swells the field a few px, and an error wobbles an idle field once (§19). Multiline too. The pickers hand `glass` to their field(s); the calendar / clock stays opaque. The select's and combobox's option list opens on a frosted panel (24 px, rows inset with rounded highlights), as the search's and the glass menu's | thin |
| `WSwitch` | The resting knob is a **bright dome** (contact shadow, soft cast, top specular, underside shading); the tracks are **glass channels** (recessed insets), ON primary at 72 % (outset included). The knob **squashes and stretches** through its travel; the pressed bubble pulls along it. It swells into a clear lens while pressed or dragged: convex (the default), `glassCurvature="concave"` (a dish; the resting knob dimpled), `lip`, `saddle`, `saddle-inverse` | clear, no wash |
| `WCheckbox`, `WRadio`, `WRadioGroup` | The box / ring is a frosted glass bead, filled with tinted glass when checked; a clear convex lens swells over it while pressed. `WRadioGroup glass` is a scope for its radios (liquid-glass.md §19) | bead (CSS frost) + clear lens |
| `WOtpInput` | Frosted glass tiles: the active one lifts with an accent rim, characters drop in, a light follows the pointer through them; error wobbles the row | tiles (CSS frost) |
| `WScrollField` | The wheel is a pane of glass, the selected band a tinted lens that magnifies the passing rows, swells while the wheel moves and stretches with its speed; the wheel settles on a spring | thin |
| `WFileUpload` | The drop zone is a pane of glass edged by a dashed light; a file over it swells and lights it; glass-bead buttons, frosted file rows | thin |
| `WRating` | A capsule of glass behind the stars; the default star is glass itself (clear frosted glass when empty, a tinted gem when filled, a specular hairline rim); the score flows star to star and new stars pop; a clear lens swells over a pressed star | thin + clear lens |
| `WConfirmEdit` | `glass` passes to its two buttons | thin |
| `WSlider` | The track is a **recessed glass channel** that blurs what passes behind it; the fill translucent primary (78 %; disabled 32 %, error 78 %); the **value bubble a frosted glass capsule** (dark variant included); the white knob swells into a clear lens while dragged. The track leaves half a knob at each end. Along the track the knob is at most 48 px: on md / lg / xl it is an upright handle | clear, no wash |
| `WRangeSlider` | As `WSlider` (glass channel, frosted value bubbles), with a lens in each knob; only the knob being dragged swells (liquid-glass.md §18) | clear, no wash |
| `WSearch` | The docked bar is a glass capsule; suggestions float 8 px below on a frosted panel. Full screen stays opaque | regular |
| `WToolbar` | The bar is glass; `vibrant` tints it | regular |
| `WNavigationBar`, `WNavigationRail`, `WNavigationDrawer` | The bar is a capsule floating above the bottom edge; the rail a panel inset from the edges; the drawer a clear side panel (standard or modal) — all **clear glass** over content (iOS 26 sidebars). Idle destinations take the content colour; the active one is marked by the **travelling capsule** that springs between destinations (the tabs' lens, `useNavLens`; the M3 pill and the ripple are off), hover/press wash white. Header controls take their own glass when asked; panels inside stay plain (liquid-glass.md §20, §30, §31) | clear |
| `WTabs` | Renders `WGlassTabs` in either orientation (vertical: a glass column on the leading side, as the visionOS tab bar). Items, label, activation, icon layout (secondary keeps inline icons), align, swipeable, slots and events carry over; `size` does not (the glass bar keeps 62 / 48 px). `glassCurvature`: a convex lens (default) or a concave one, with a sunk selection pill | regular |
| `WMenu` | Refractive panel with the morph from its opener | regular |
| `WPopover`, `WTooltip` | Floating layers: they follow the site setting from inside a glass surface. The popover's content scrolls in a glass panel (flipped to white on dark glass); a one-line tip is a capsule. They grow with a transform and fade through their painted parts. Components built on `WPopover` keep their own surface (`glass: false`) | regular |
| `WFab` | A layer behind the icon, tinted with the FAB's colour (iOS 26's prominent glass); `surface` is clear glass. One shape (a circle, or a capsule when extended): the pressed corner morph is off, the press is the uniform settle. Disabled keeps the glass untinted | thin |
| `WFabMenu` | The FAB is prominent glass (primary while open); every action is a capsule of clear glass that buds off the FAB as a drop and flows out into place (liquid-glass.md §17) | thin |
| `WChip`, `WChipGroup` | A layer behind the chip; selected chips are tinted, coloured chips lightly tinted, the edge an outline drawn over the glass. Content of a glass surface (plain in a glass card). `WChipGroup glass` is a scope for its chips, and a scrolling group drops its fade mask | thin |
| `WAlert` | A layer behind the content: tonal and filled are tinted with the type's colours, outlined is clear with a coloured outline. A surface: its action buttons stay plain. Opens and closes through its painted parts, never as a whole | regular |
| `WSnackbar`, `WSnackbarHost`, `WSnackbarQueue` | Each message is a glass capsule with concentric buttons; errors are tinted. A floating layer: follows the site setting from inside a glass surface. Enter, leave and swipe fade the painted parts, not the message | regular |
| `WCard` | A layer behind the content; `variant="glass"` stays as an alias. On dark glass the content's theme tokens flip to white, as a popover's | thick |
| `WDialog` | Glass panel (basic, `size="full"`, sheet); its content stays plain (its theme tokens flipped to white on dark glass). The full-screen layout is opaque: edge to edge it is the content layer (as an iOS 26 sheet at full height) | thick |

Not glass, by design: tables, lists, calendars, timelines, trees, skeletons, progress, badges, avatars and dividers.

**React.** The same config (`WaveKitProvider`/`WThemeProvider` `glass`), `useGlass` and `<GlassSurface>`. Glass is ported for `WGlass` (now with `minScale`, `dispersion` and `feather`), `WButton`, `WCard`, `WDialog`, `WTextField`, `WSwitch` and `WSlider`. The parity suite checks each against the Vue DOM. `WCheckbox`, `WRadio` and `WRadioGroup` take `glass` too (`GlassScope` is the group scope). The glass field's touch, light and wobble, and the glass checkbox and radio press, are ported (`hooks/useGlassTouch.ts` over core's `createGlassTouch`). Not yet ported: glass `WChip` (React has no `WChip` glass prop; the parity suite compares the plain DOM). `WAlert`, `WSnackbar` and `WRangeSlider` have no React counterpart.

**Storybook.** `Foundations/Theming › Site-wide Liquid Glass` switches a page of components with one setting; `WTextField`, `WSwitch`, `WSlider`, `WSearch`, `WToolbar` and `WTabs` each have a `Glass` story (with `WButton`, `WCard`, `WDialog` and `WMenu`, which had one). The scenario review (2026-12-12) added `Tabs › Glass, vertical` and `Glass, align`, `Slider › Glass, sizes`, and `Glass` stories for the button group, split button and date range picker; see [glass-scenario-review.md](./glass-scenario-review.md). `Chip`, `Alert` and `Snackbar` each have `Glass` and `Glass (dark)`, and `RangeSlider` has `Glass` (liquid-glass.md §18). `Navigation bar`, `Navigation rail`, `Popover` and `Tooltip` each have `Glass` and `Glass (dark)` (liquid-glass.md §20).


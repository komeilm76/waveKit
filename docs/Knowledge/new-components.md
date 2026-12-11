# New components (December 2026)

> The components that were still missing after the cross-library comparison
> ([Vue directives and gap components §4](./vue-directives-and-gap-components.md)), built in this order:
> WImg, WBanner, WSlideGroup, WFooter; then WColorPicker, WMaskInput, WCommandPalette; then
> WSplitter, WTour and a drag-to-reorder list. Each section records the decisions and why.

## 1. WImg: a responsive image that loads gracefully

**Studied:** Vuetify `VImg` (lazy-src, aspect ratio, cover, gradient, placeholder and error slots),
Next.js `Image` (reserved box, blur placeholder, `priority`), the HTML spec for `img.complete`,
`decode()` and `loading="lazy"`, and M3 imagery guidance (images fill shaped containers; text over an
image needs a scrim).

**Decisions:**
- **The box comes first.** `aspectRatio` (`16/9`, `"16:9"`, `"1.5"`, `1.5`) or a numeric
  `width` × `height` reserves the space before a byte arrives, so nothing shifts. Without either, the
  image is in flow and keeps its own proportions, and a `lazySrc` lends *its* proportions until the
  image arrives (a 16 × 9 thumbnail reserves a 16 : 9 box). Parsing lives in core: `parseAspectRatio`.
- **Fill vs flow.** With a set shape (a ratio or a height) the image fills the box with `fit` and
  `position` (`object-fit`/`object-position`). Without one it spans the width at its natural ratio,
  which is what `fit` would give anyway.
- **The fade reveals the image over what was there.** The preview (`lazySrc`, blurred 12 px and
  scaled 1.08× so the blur's soft rim is clipped), the `placeholder` slot and the tonal surface stay
  *under* the image until its opacity transition has ended (`transitionend`/`transitioncancel` on the
  `<img>`, opacity only). Removing them when the load event fires would flash the page background
  mid-fade. The fade uses the slow effects spring (a large surface changing). It is an opacity fade,
  so it stays under reduced motion.
- **Server rendering.** Server markup carries `wk-img--ssr` and no hidden state, so the image paints
  progressively before hydration (no image invisible until JS). The image can finish before Vue
  attaches its listeners. Its `load` event has then already fired, so the status is settled on mount
  by core `settleImage`:
  - `complete` with pixels → loaded, shown at once with no second fade (`wk-img--instant`);
  - `complete` without pixels → either broken or an SVG without an intrinsic size (Firefox reports
    0 × 0). `decode()` tells them apart: it rejects only for a broken image;
  - still downloading or lazily deferred → wait for the events. `decode()` is never called then,
    because it would force a deferred image to load.

  The same check runs after a source change (a cached image).
- **Errors.** The `error` slot (default: a broken-image glyph on a tonal surface). The `<img>` stays
  in the DOM at opacity 0 with its `alt`, so assistive technology still gets the description. A
  broken image with no reserved shape gets a 96 px minimum height so the error is visible.
- **`alt` is required** (a TypeScript and runtime required prop): every use decides between a
  description and `""` (decorative). A silent default of `""` would hide meaningful images from
  screen readers.
- **Sources.** `srcset`/`sizes`, or `sources` (`{ srcset, type?, media?, sizes? }[]`) rendered as a
  `<picture>` for modern formats and art direction. The `<picture>` is `display: contents`, so the
  `<img>` keeps WImg's box.
- **Overlays.** `gradient` takes stops (`"to top, rgb(0 0 0 / 0.6), transparent 60%"`, wrapped in
  `linear-gradient`) or any full gradient function. The default slot lies over everything and
  receives `{ status }`.
- **Attributes:** `class`, `style` and listeners go to the box. Everything else (`crossorigin`,
  `fetchpriority`, `referrerpolicy`, `data-*`) goes to the `<img>`. `loading` defaults to `lazy`; use
  `eager` above the fold.
- **Width:** the box spans its container (`inline-size: 100%`, so it also works as a flex item). A box
  whose layers are all absolutely positioned has no intrinsic width, so inside a shrink-to-fit
  ancestor (inline-block, a centred flex story) it needs a `width`. Chrome showed this: the Overlay
  story first rendered 0 × 0.

**Fixed along the way: WAvatar after hydration.** WAvatar keeps its photo at opacity 0 until `load`.
A server-rendered avatar whose photo finished before hydration never received that event, so it
showed the initials forever. It now uses the same status helper (`useImageStatus`) as WImg.

**Checked in Chrome:** every story in LTR and RTL. Art direction picks the 800 × 800 source at
420 px and the 1600 × 900 one at 1024 px. In the load sequence, sampled mid-fade, the image is at
opacity 0.68 with the preview still underneath; after the fade the preview has been removed.

## 2. WBanner: a persistent message at the top of a screen

**Studied:** the Material banner guidelines (full width, below the top app bar, one at a time,
non-modal, one or two text-button actions, dismissed by an action, pushes the content down),
Vuetify `VBanner` (`stacked`, `sticky`, icon/avatar, `lines`) and MDC's banner (which used
`role="alertdialog"`).

**How it differs from WAlert:** WAlert is an inline message about a task or a form, inside the
content, with a close icon. WBanner belongs to the screen: it spans the width under the app bar,
stays until the user acts, and its dismissal is one of its actions ("Dismiss", "Not now").

**Decisions:**
- **Layout without measuring.** Text and actions share one wrapping flex row. The body's flex basis is
  its single-line width (`flex: 1 1 auto`) and the actions are `flex: none` with
  `margin-inline-start: auto`. Short text keeps the actions on its line, at the end (the
  single-line banner). When both don't fit, the actions wrap below, still at the end. This needs
  no JS and cannot flip-flop. Measuring the text's line count would oscillate: stacked, the text gets
  wider, fits on one line, flips back to inline, wraps again. `stacked` forces actions below
  (`flex-basis: 100%`), and Vuetify's `lines` is not needed.
- **Live region on the message only.** `role="status"` sits on the text, so a screen reader announces
  the message, not "Dismiss, Verify". `alert` is for urgent problems; `none` for banners present at
  page load. It is never `role="banner"` (Vuetify uses it): that is the page-header landmark.
  MDC's `alertdialog` is wrong too, because a banner is not a dialog and must not take the focus.
- **Pushes the content.** Open and close animate the height with the 0fr → 1fr grid (as in
  WExpansionPanel): the default spatial spring to open, and a faster accelerating exit to close.
  Reduced motion keeps only the fade. The divider sits inside the clipped part, so nothing is left
  over when it is closed.
- **Actions get `close`** through the slot props: "Dismiss" needs no `v-model` wiring.
  Closing while the focus is inside moves the focus on first (`rescueFocus`, as in WAlert).
- **Visuals:** the surface with an outline-variant divider (default), or a container colour
  (`primary`, `secondary`, `tertiary`, `error`). The `icon` slot is a 40 px circle in the accent
  colour; the `media` slot (e.g. a WAvatar) keeps its own semantics. Beside a 40 px icon, the first
  line of text is centred on it and further lines flow below. `sticky` pins it to the top of the
  scroll container.

**Checked in Chrome:**
- Single line at 900 px, actions below at 380 px or with long text, in LTR and RTL.
- No contrast violations from axe in light or dark.
- Sticky holds after scrolling 300 px.
- The open animation measures 31 px mid-way and 57 px at rest.
- After closing, the focus moved to the scroll region rather than `<body>`.
- Found and fixed in the story: an app bar inside a focusable `role="region"` scroller made a nested
  banner landmark. The app bar now sits above the scroll region, as in a real layout.

**Fixed in the second review:**
- **Announcement on insert.** A live region inserted together with its text is often not announced
  (NVDA and JAWS in particular stay silent for `status`). A banner that opens or mounts after the
  page has loaded now renders its message in an `aria-hidden` copy first and swaps in the live copy
  150 ms later. It is the same text in the same place, so nothing moves (the height stayed 73 px in
  Chrome), but Chrome's accessibility tree shows the region empty at 30 ms and filled at 280 ms.
  The quiet copy is switched on in `onMounted`, which never runs on the server, and skipped while
  hydrating (detected because the component's vnode already has its element): a server-rendered
  banner was there at page load, with nothing to announce.
- **Focus on dismiss.** In the Playground, Dismiss by keyboard dropped the focus to `<body>`: the
  only other control appeared in the same update, after the focus rescue had looked. `rescueFocus`
  (shared with WAlert, WExpansionPanel and WSideSheet) now moves forward only at once; when nothing
  follows yet, it waits for the DOM update, then tries forward again (from the container's old
  place if it is already gone) before falling back to an earlier control. Reading order continues
  where the banner was.
- The story's reopen button removed itself, losing the focus again; it is a persistent show/hide
  toggle now.

## 3. WSlideGroup and WSlideGroupItem: a row of items that scrolls

**Studied:** Vuetify `VSlideGroup`/`VSlideGroupItem` (selection with `multiple`, `mandatory`, `max`,
`center-active`, `show-arrows`, vertical direction, prev/next slots), the M3 tabs scroll behaviour,
and WaveKit's WChipGroup (scrolling chips with fades) and WButtonGroup (selection semantics).

**Decisions:**
- **Native scrolling stays in charge:** touch, trackpads, Shift+wheel and keyboard focus all work
  unchanged. There is no wheel hijacking (it would trap page scrolling). The fade appears only on
  the edge that hides content (`--_fs`/`--_fe` in one mask gradient, `to left` in RTL), not on both
  edges permanently as in WChipGroup.
- **Arrows page by whole items.** Core `slidePageTarget`: forward, the first item cut off at the end
  becomes the first fully in view, placed just past the 16 px start fade so it is not drawn under it;
  back mirrors this. An item wider than the viewport would make no progress, so the page falls back
  to one viewport less the fade. A test walks forward and back page by page and checks that every
  step advances and none sticks.
- **Arrows are pointer conveniences.** They are `tabindex="-1"`, `aria-hidden`, named by `title`,
  and do not take focus on mousedown. Keyboard and screen-reader users reach every item directly, and
  the focused item is brought fully into view (core `slideRevealTarget`, clear of both fades; the
  browser alone may leave it under a fade). `showArrows="auto"` shows them only when the content
  overflows on a fine pointer (`(hover: hover) and (pointer: fine)`): touch users swipe, and a
  disabled pair of arrows on a phone only costs width. With arrows the scrollbar is hidden; without
  them (`never`, touch) the thin native scrollbar remains for mouse users.
- **Logical coordinates.** All geometry is measured from the inline start; `logicalScroll` converts
  RTL `scrollLeft` (0 → negative). The direction is re-read at every user action, not cached
  from mount.
- **Selection is optional and headless.** WSlideGroupItem draws nothing: its slot gets
  `{ selected, toggle, select, disabled }`, and the rendered item (a filter chip, a toggle button with
  `aria-pressed`) carries its own semantics. Without items the group just scrolls (cards, images).
  The semantics are WButtonGroup's: `mandatory` keeps the last selection, `'force'` selects the first
  enabled item, `max` caps a multiple selection, an array keeps document order, and values no item
  renders are kept. The selected item is revealed on mount (jumping, so the page doesn't open with a
  glide) and when the selection changes; `centerActive` centres it. Under reduced motion, paging
  jumps instead of gliding.
- **The content has 4 px of padding** so focus rings and selection outlines aren't cut by the
  scroll clip.

**Checked in Chrome** (700 px, LTR and RTL, arrows forced on because headless Chrome reports no
fine pointer):
- After one page forward, the first fully visible item starts at 16 px. After one page back, the
  last fully visible item ends 16 px from the end.
- RTL mirrors to the pixel (`scrollLeft` −521 / −879). At the end, the next arrow disables and the
  end fade goes.
- Tabbing through the chips leaves each cut-off one exactly 16 px from the end edge.
- `auto` was checked with a stubbed fine-pointer media query: the arrows show when the content
  overflows.

**Fixed in the second review:**
- **Deselecting scrolled the row.** Every selection change revealed (or centred) "the last
  selected item", including deselection: in a `multiple` group, deselecting a chip while browsing
  elsewhere jumped back to another selected chip (500 → 984 in Chrome). Now only values *added* to
  the selection are revealed, the first in document order; deselecting never moves the row.
- The scroll position is read as `|scrollLeft|`, the logical offset in both directions, so a scroll
  event is measured correctly even before the direction is re-read after a run-time switch.

## 4. WFooter and WFooterLinks: the closing band of a page

**Studied:** Vuetify `VFooter` (a coloured band with `app`/`absolute` placement, height and
elevation; the content layout is left to the user). Material 3 has no footer component. Also the
HTML landmark rules: a `<footer>` is the `contentinfo` landmark only when it is not inside
`<main>`, `<article>`, `<aside>`, `<nav>` or `<section>`. And common site footers: a brand block,
titled link columns and a bottom bar with copyright, legal links and social links.

**Decisions:**
- **Structure instead of a bare band.** Vuetify's footer is only a coloured box, so every app
  rebuilds the same layout. WFooter has three optional areas: `start` (brand, tagline), the default
  slot (balanced link columns, each at least 160 px wide; see the second review below) and a bottom bar
  (`legal`, `end`). The divider above the bottom bar is drawn only when there is content above it
  (`.wk-footer__main + .wk-footer__bottom`), so a `dense` one-row footer has none.
- **No `app`/fixed mode.** A footer pinned to the viewport covers content and, on phones, competes
  with the bottom navigation bar. The footer goes in the document flow at the end of the page. In
  WNavigationScaffold it goes in the new `footer` slot, after `<main>` (so it is the top-level
  `contentinfo`, not nested in `main`).
- **The scaffold's bottom-bar clearance moved from `<main>` to the scroll body,** so the footer
  clears the fixed WNavigationBar as well, not just the content. Measuring this exposed a real bug in
  the nav items: `font: inherit` brought in the page's 24 px body line height, so the 12 px label
  was 24 px tall and the bar 88 px instead of M3's 80 px. That left 8 px of `<main>` permanently
  under the bar. Nav items now use the label-medium line height (16 px): the bar is 80 px, and
  collapsed rail items are 64 px, as their paddings intended. Expanded rail and drawer items are
  unchanged (56 px).
- **One landmark, not one per column.** WFooterLinks is a heading (`titleTag`, default `h2`) and a
  list, not a `<nav>`. Five columns would otherwise add five navigation landmarks to every page,
  each to be named and skipped. The footer is the landmark and the headings structure it.
- **Links:** `href`, or `to` through the app's NuxtLink/RouterLink (a string `to` falls back to
  `href` without a router, the same rule as WButton). `current` gives `aria-current="page"` and an
  underline, so it is not shown by colour alone. `external` opens a new tab with
  `rel="noopener noreferrer"`, shows an icon (mirrored in RTL) and appends hidden text
  (`externalLabel`, translatable) so screen-reader users are told too. Link rows are 32 px tall and
  bare links in the bottom bar 24 px, both at least WCAG 2.5.8's 24 px.
- **`inverse` flips the content tokens for everything inside:** on-surface, on-surface-variant,
  primary, on-primary, outlines and the focus ring. A WButton or a brand mark in `primary` then
  stays legible on the dark band. Surfaces are not swapped: `--a: var(--b)` and `--b: var(--a)` on
  one element is a cycle that invalidates both. So text, outlined and icon buttons adapt, while
  filled and tonal ones are a designer's call there.

**Checked in Chrome** (1280 px and 390 px, LTR and RTL, light and dark, axe):
- The brand sits on the start side and the columns follow and mirror in RTL. At 390 px the brand
  stacks and the columns go two by two.
- Inverse in light and dark: the icon buttons, the brand and the focus ring stay legible.
- In the scaffold at 390 px, scrolled to the end, the footer ends exactly where the bar begins (680
  / 680 px; it was 8 px under the bar before the line-height fix).
- axe is clean on the footer stories. The scaffold's existing `region` note about its skip link
  appears on its own story as well.

**Fixed in the second review:**
- **Orphan columns.** `auto-fit` columns broke four link columns into 3 + 1 at tablet widths (the
  docs page showed "Legal" alone on a row). The columns are now balanced in pure CSS, right on the
  first paint: `.wk-footer__columns` is an inline-size container, `:has(> :nth-child(n):last-child)`
  gives the number of links, and each width tier allows only counts whose last row is (nearly)
  full. Four links go 4 → 2 → 1, five go 5 → 3 + 2 → 2 → 1, and none ever get more columns than
  links. Checked in Chrome for 1 to 8 links at every tier boundary; more than 8 fall back to as many
  as fit.
- **The docs page.** Inline docs blocks inherited the decorator's `100vh`, so every footer story
  was a viewport tall, and the scaffold story's fixed bar spread over the docs page. Footer stories
  now render in sized frames (`docs.story.inline: false`), as WDialog's do.
- **A raw tag in a story description.** "follows <main>" in a story's JSDoc became a real `<main>`
  inside a `<p>` on the docs page (a hydration error and broken text). It is a code span now, and a
  repo guard (`doc-escapes`) fails on raw tags in story JSDoc and `docs.description` strings.

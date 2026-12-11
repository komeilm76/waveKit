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

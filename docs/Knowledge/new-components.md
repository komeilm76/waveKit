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

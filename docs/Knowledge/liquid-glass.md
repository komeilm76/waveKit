# Liquid Glass: physics and implementation

> **Status:** implemented in `@wavekit/core/glass` (pure functions, unit tested) and `WGlass` (Vue).
> **Source:** kube.io article (Sep 2025); see [sources/06](./sources/06-kube-liquid-glass.md).

## 1. The model
A glass slab is flat in the middle. Near its edges, the **bezel** of width `b` curves down. Light coming from the backdrop refracts at the curved surface, so the backdrop appears **displaced** near the edges. Displacement is zero in the flat centre.

### Height functions, with x ∈ [0, 1] (0 = outer edge, 1 = start of the flat area)
| Surface | h(x) | Character |
|---|---|---|
| Convex circle | √(1 − (1 − x)²) | Strong, quick bend |
| **Convex squircle** (default) | ⁴√(1 − (1 − x)⁴) | Soft, Apple-like |
| Concave | 1 − convex | Samples outward, past the edge, where a backdrop filter has nothing to show; avoid |
| Lip | mix(convex, concave, smootherstep(x)) | Raised rim, used for switch-like controls |

## 2. Refraction with Snell's law (vector form)
`n₁·sin θ₁ = n₂·sin θ₂`, with air n₁ = 1 and glass n₂ = `ior` = 1.5 (1.33 ≈ water). WaveKit uses the vector form, `η = n₁/n₂`.

For each of 127 radial samples x (`refractionProfile`):
1. `height = h(x) · thickness`; slope `h'(x) · thickness / bezel`, computed by central difference (δ ≈ 0.001).
2. Surface normal `n = (−slope, 1) / |…|`. The incident ray goes straight down, `i = (0, −1)`, so `cos θᵢ = n_y`.
3. `k = 1 − η²(1 − cos²θᵢ)`. If k < 0 (total internal reflection) or there is no glass, the displacement is 0.
4. Refracted ray `r = η·i + (η·cos θᵢ − √k)·n`.
5. The ray travels through the glass height down to the backdrop plane: `travel = height / −r_y`, and the lateral displacement is `r_x · travel`.
6. **No fold-over** (`minScale`, default 0.25). The local scale the bezel gives the backdrop is `1 + dd/ds` (s in px from the edge inward). Steep glass bends rays so hard that this drops below 0 near the rim: the backdrop folds over into a mirrored band, as in a crystal ball, with knots in the corners. It reads as a hollow, concave edge, even on convex glass. Every glass the library shipped did this before 2026-12: the tab bar folded over 5 px, the default glass 6 px, and the switch's lip was at −4.9. Walking outward from the flat top, the profile may therefore grow by at most `1 − minScale` px per px. Where the physical curve does not fold it is kept unchanged, so the rim becomes a smooth band that magnifies up to 4×. The bend stays clearly visible (the tab bar peaks at 7.4 px instead of 12). `minScale: -Infinity` gives the raw ray-traced profile.
7. The result is a **radial profile** of signed displacements plus `maxDisplacement`, computed once and then rotated around the shape.

## 3. Encoding the displacement map
For every pixel, find the distance to the rounded-rectangle edge and the direction toward the inside, then look up the profile:

```
R = 128 + (dx / max) · 127
G = 128 + (dy / max) · 127
B = 128, A = 255
```

### Gotcha: the SVG scale factor
The SVG spec defines `P'(x,y) = P(x + scale·(R/255 − 0.5), …)`. A *full* channel (255) shifts by only `scale/2`. **WaveKit therefore sets `scale = 2 × maxDisplacement`** (`createDisplacementMap` returns this as `scale`).

Channels are 8-bit, so precision is max/127 px. Keep `thickness` reasonable, or stepping becomes visible.

## 4. The filter graph (`WGlass`)
```
SourceGraphic (backdrop)
  → feGaussianBlur(stdDeviation = blur)              soft frosting before bending
  → feDisplacementMap(in2 = map, scale = s·refraction, R/G channels)
  → feColorMatrix(saturate 1.6)                      vivid "glass" colour
  → feBlend(screen) with feImage(specular) faded by feComponentTransfer(slope = specular)
```
- `color-interpolation-filters="sRGB"` is **required**. In linearRGB, 128 is not neutral, and the whole image shifts.
- The filter is applied with `backdrop-filter: url(#id)` (inline style).
- `refraction` multiplies `scale`, so animating it is cheap (no map rebuild).

## 5. Specular rim light
`createSpecularMap` produces a white rim whose alpha follows the bezel slope and a light direction. It is blended with `screen`, so it brightens without washing out the image.

## 6. Browser support and fallback
| Engine | Behaviour |
|---|---|
| Chromium (Chrome, Edge, Opera, Android WebView) | Real refraction via `backdrop-filter: url()` |
| Safari / WebKit, Firefox | **Frosted fallback**: `blur(blur + 10px) saturate(180%) brightness(1.05)`, inset rim highlights and a soft drop shadow |

Detection uses `supportsSvgBackdropFilter()`, which checks Chromium-only capability. The `fallback` prop forces the fallback for comparison.

### The Safari decision (2026-12, from the Glisse study — [sources/12](../../docs/Knowledge/sources/12-glisse.md))

Safari cannot SVG-filter a backdrop (WebKit bug 245510). The field's answers: paint a **marked**
backdrop into a WebGL canvas and bend the texture (Glisse; texture limits, band repaints, and a
CPU-costed live path), bend the glass's **own subtree** with `filter: url()` (Safari filters
elements fine, just not backdrops), or bend a **copy** the app hands over. WaveKit keeps the frosted
fallback for arbitrary DOM — frost, tint, rim light, never broken — and treats mark-and-WebGL as a
roadmap item with known constraints; `filter: url()` remains available for glass that owns its
content. Our fallback equals Glisse's unmarked-Safari behaviour, so the kit never claims less than
the field's shipped baseline.

## 7. Performance rules
- Maps are size-dependent. They rebuild only when the **rounded** size changes, debounced 60 ms through `ResizeObserver` (`borderBoxSize`).
- Generating a map costs roughly `width × height` operations, using precomputed radial samples. Avoid giant glass surfaces.
- Do not animate glass size continuously; animate `refraction`, opacity or position instead.
- Measure the **layout** size (`offsetWidth`/`offsetHeight`), never `getBoundingClientRect()`. Glass often mounts mid-transform (a popover scaling in, a lifted lens), and the bounding box would build the map at the shrunken size. `ResizeObserver` would never correct that, because the layout size has not changed. The transform scales the filter along with the element anyway.

## 8. Design guidance
- Glass needs **something behind it**: colourful content, images or gradients. On a flat background it is invisible.
- Keep text on glass high-contrast: the `tint` prop (`light`/`dark`) plus a text shadow if needed.
- Use glass for **floating controls** (players, toolbars, FABs, sheets), not for dense content.

## 9. Glass tabs and the glass menu (2026-12)

Sources: measurements of the iOS 26.2 `UITabBar` (facebook/astryx PR #8141), issues in liquid_glass_widgets and liquid_glass_easy, and Apple's and MacStories' descriptions of iOS 26 menus. These are the numbers `WGlassTabs` and `WMenu glass` follow.

### WGlassTabs: the tab bar lens
| Aspect | iOS 26 | WaveKit |
| --- | --- | --- |
| Geometry | Capsule 62 pt; items 76 × 54, 4 pt inset | The same (`stacked`); `inline` is 48 px for text-only tabs. Tabs are equal grid columns (`minmax(0, 1fr)`): 76 px is a preferred width (a zero-height strut), not a minimum, so a bar with many tabs shrinks with a narrow phone instead of overflowing it |
| Press | Begins at once (no hold). The lens heads for the finger (spring response 0.4 s, ζ 0.85) | Touch or pen: lifts on `pointerdown`. Mouse: a click stays a click (the lens lifts for its trip to the new tab and drops on arrival, like a tap), and the drag starts past the slop |
| Lift | The lens grows 8 pt per side into clear glass and magnifies the item under it 1.16× (0.25 s, critical). The bar flexes to 1.0488 | `GROW = 8`, `MAGNIFY = 0.16`, the bar scales to 1.04 |
| Drag | Starts past 10 pt. The lens chases the finger (0.15 s, critical) and rubber-bands past the ends | `createDragSession` (slop: mouse 4, pen 6, touch 8), `rubberBand()` |
| Release | The nearest tab wins, ties go to the leading tab, and leaving the bar does not cancel. The lens settles at 0.5 s critical; the lift drops at 0.36 s, ζ 0.6 | The same. The decision uses the pointer's target, not the spring, which can lag a frame behind a flick |
| Rendering | Items drawn twice; the tinted copy lives inside the lens, so a tab half under it is half tinted | `.wk-glass-tabs__copy` is clipped (`--_clip`) to the drawn lens and magnified about its centre. The plain faces get a lens-shaped even-odd `clip-path` hole, so the copies never overlap |
| Scroll | Vertical moves are not claimed | `touch-action: pan-y pinch-zoom`. A vertical gesture is rejected and the lens lets go at once |
| Reduced motion | Nothing scales and the glass only fades; the lens still follows the finger | Scale, stretch and flex are off, taps jump, and the dragged lens follows the pointer 1:1 |

Implementation notes:
- Springs are `SpringSimulation`s painted straight to CSS custom properties (`--_lx`, `--_sx`, `--_lift`, `--_mag`, `--_clip`) in one rAF loop, with no re-render per frame. UIKit's "response r, damping ζ" maps to `stiffness = (2π / r)²` and `damping = 2ζ · 2π / r`.
- Step springs with `performance.now()`, not the rAF timestamp. The timestamp is the frame's start and can precede the moment the loop was kicked, and a negative `dt` makes the spring diverge.
- Geometry is physical (`offsetLeft`), which is correct in both directions: an RTL grid row is simply laid out mirrored. The copy track uses the same grid, so its tabs line up with the real ones.
- Text-only tabs keep 14 px of side padding as long as there is room. Two shrinkable struts carry 10 px of it (they shrink with a factor of 10000, so they give way before the label), so a 360 px phone shows "Month" whole instead of "Mo…". Labels ellipsize only when the column is narrower than the word.
- Tint and text follow the glass-wide convention (see the toolbar's Tints story): `light` and `none` keep the theme's text colour and belong on content that follows the colour mode; `dark` always carries white, for dark content such as photos in either mode. Light glass over a fixed light scene in a dark theme is therefore pale on pale: pick `dark`, or let the scene follow the theme.
- **The lens is laid out at its lifted size** (`--_grow` = 10 px a side at `outset`, 8 px before §22) and scaled *down* to the tab at rest. When fully lifted, which is the only time it shows, it is drawn 1:1. Scaling it *up* from the tab size (1.21 × 1.30) stretched its 76 × 54 refraction map into an oval and resampled the filtered backdrop. Under reduced motion it never grows, so `--_grow` is 0.
- **Calibration (2026-12).** Bar: bezel 16, thickness 24, which with the fold clamp peaks at 7.4 px. The lens was first bezel 12, thickness 16 (convex squircle); wider *squircle* bezels with more thickness (16/24, 20/30) warped the magnified label into curls. It is now a soft-edged dome, see §10.
- **The lens must not live inside the bar.** `backdrop-filter` makes the bar a backdrop root, so glass inside it refracts only the bar's own content. A lifted lens grows 8 px past the bar's edges, and outside them it had nothing to sample: a jagged rim, with the bar's edge line running through it. The lens is a sibling of the bar inside `.wk-glass-tabs__frame` (the bar fills the frame, so list coordinates are frame coordinates, and the press flex scales the frame).
- Without SVG refraction (Safari, Firefox) the lens drops the generic frosted fallback: blur would smear the magnified tab under it. It keeps a light saturate and brighten.
- The tabs are real `<button role="tab">`s. The copy, the pill and the lens are `aria-hidden`. Dragging is an extra and never the only way to select (WCAG 2.5.7).

### WMenu `glass`
- **Material**: larger glass is a thicker material (Apple). The menu uses radius 24, bezel 22, thickness 40, blur 8 and a deeper shadow. The light tint carries the theme's surface-container at 62 % so text stays legible over anything. A menu adapts to the theme but does not flip with the content behind it (small controls such as tab bars do).
- **Presentation (iOS 26)**: "when a menu originates from a glass button, the button morphs into the overlay" (WWDC25, *Build a UIKit app with the new design*). UIKit hides the source view while the menu is up, presents the menu over the source's position, and folds it back into the source on dismissal. WaveKit follows that, as in this table:

| Aspect | iOS 26 | WaveKit |
| --- | --- | --- |
| Where | Over the button, not beside it | `computePosition({ cover: true })`: `bottom-start` puts the panel's top-start corner on the button's, `bottom-end` its top-end corner. Near the bottom of the screen it flips and its bottom edge lines up with the button's. `offset` is ignored; flip, shift and the scroll height still apply |
| Open | The button's glass grows into the panel (a liquid shape morph, not a scale) | The panel starts as the button: its rect and corner radius. Width and height ride two springs (0.36 s, ζ 0.72 and 0.44 s, ζ 0.76), so the glass flows open, wider first. An overshoot becomes a stretch of at most a few percent about the button's centre, never a gap |
| Source | Hidden while the menu is up | The activator fades to `opacity: 0` (still focusable, so focus can return to it). An external `anchor` (a context-menu target) is not hidden |
| Content | Rows appear as the glass opens | The rows fade in from 40 % to 85 % of the morph, and out before it folds away |
| Close | Folds back into the button, which reappears | A critically damped spring (0.3 s). The button fades back in once the glass is under 30 % open, so the two cross over at the button's place. The closing panel takes no pointer input |
| Reduced motion | No morph | The panel and the button cross-fade in place (150 ms) |

  How it is drawn: the glass is never resized, so its refraction map stays valid. The visible shape is a rounded `clip-path: inset(… round r)` on `.wk-menu__glass`. A clip would cut off a box-shadow, so the rim and the drop shadow live on a separate `.wk-menu__rim` layer, given the same inset and radius each frame. The motion is a `PopoverMotion` (WPopover's script-driven `enter` / `leave` / `cancel` hooks, `css: false`, `appear` so an initially open menu morphs too). Closing while it is still opening keeps the springs, so the fold starts from where the panel got to. Submenus keep the CSS cascade beside their item.
- **Press and slide**: `pointerdown` on the button opens the menu. Window-level `pointermove` hit-tests with `elementFromPoint`, because a touch pointer stays captured by the button. Release on an item activates it, but only once the pointer has moved past the slop, so a still press or a tap leaves the menu open. The click that ends the press is swallowed, so it cannot toggle the menu shut. The swallow is time-boxed, so a later keyboard or AT click still works. While sliding, `.wk-menu--sliding` hides the keyboard focus ring and the sliding highlight alone marks the item.
- Focus: the press's own mouse or tap focus lands on the button after the menu has opened, so focus is moved back into the menu on release.

### Related fix: focus traps and teleported layers
A modal's focus trap only accepted focus inside its own DOM. Menus, selects and pickers are teleported to `<body>`, so the trap pulled focus straight back out of them. `isInLayerOpenedFrom(target, container)` in `dom/dismiss.ts` treats a target as inside when it sits in an open light-dismiss layer whose anchor is in the container, or, for submenus, in such a layer.

## 10. Soft edges, dispersion and glass bubbles (2026-12, second pass)

Sources: reverse-engineered measurements of the native tab bar's lens (sdegenaar/liquid_glass_widgets PR #541), the MacStories iOS 26 review (lensing, spherical and chromatic aberration on the tab bar's selection bubble and on the slider knob), and open recreations of the material (anuero/LiquidGlass, ALEXalesha/LiquidGlass, panzerstadt/liquid-glass, Ken Sorrell's write-up).

What iOS 26 does at the edge of the selection bubble:
- **Two warps.** The tinted copy of the tabs is warped strongly with a circle profile only 11.2 pt deep; the bar and page behind the lens get a second, gentle outward warp with the same profile 36 pt deep, about the lens's half-height. So the backdrop bends gradually across most of the bubble, and the edge is never a narrow, steep band.
- **Dispersion.** Red and blue split across the outer 14 pt of the bubble, about 2.7 pt at the rim, fading to nothing further in: content crossing the edge fringes in colour, the middle stays sharp.
- **The rim catches the light as a thin arc** just inside the edge (a Blinn-Phong lobe on the lit side, a dimmer one opposite), not as a hard line on the outermost pixel.

What WaveKit changed, after comparing candidates side by side in Chrome at 3× in both themes and in RTL (a page-level lab that swaps the lens's maps for candidate profiles):

| | Before | Now |
| --- | --- | --- |
| Profile | Convex squircle, bezel 12, thickness 16 | Convex circle, bezel 24, thickness 18: a dome over most of the 70 px lifted height, peaking at 3.4 px |
| Squeeze at the rim (`minScale`) | 0.25: the outer band compressed 4×, a ringed outline | 0.5: at most 2× |
| Outline | One-pixel `border-radius` cut | `feather` 0.6 px: an SDF mask (outline inset by 1.3 × feather, blurred by feather) |
| Highlight | 0.9, brightest on the clipped edge pixel | 0.75, faded in over the outer ~1.2 px, so it peaks just inside the edge |
| Dispersion | None | 0.3 in the outer third of the bezel (8 px) |
| Shadow | On the lens | On a sibling `.wk-glass-tabs__shadow` drawn where the lens is drawn (a mask clips everything its element paints, shadows included) |

Rejected along the way: a smootherstep dome (bends the label), a stronger circle (thickness 24, magnifies the label too much), a 1.2 px feather (the bubble looks out of focus), dispersion over the whole bezel (fringes the labels), and removing the shadow (on a light theme the bubble then nearly disappears).

**The bubbles of the glass controls.** The switch and slider thumbs had the same flaw the tab lens had before §9's fix: laid out at their resting size and scaled up 1.45–1.6× when pressed, which stretched their refraction maps and thickened their 1 px rims. They are now laid out at the pressed size (switch 46 × 36, slider 54 × 38) and scaled down at rest, centred where the resting thumb sat. The switch's `lip` profile also went: at knob proportions (bezel 10, depth 14) the raw lip folds hard (local scale −4.9 — its convex rim's pull overruns its own concave middle), and once the fold clamp applied it flattened that rim into the concave valley, leaving 126 of 127 samples negative (outward): the swollen thumb showed a hollow inner ring instead of a rim that refracts. Both thumbs are convex circles now (switch 14/12, slider 16/14), `minScale` 0.5, dispersion 0.3. A feather was tried on them and rejected: on a small thumb over a solid colour it reads as out of focus. (The lip returns as an explicit `glassCurvature` — composed fold-safely from a convex bevel and a minifying lens; see §28.)

**Core and WGlass.**
- `createDisplacementMap` reads the profile with linear interpolation between samples instead of the nearest one (rounding stepped wide bezels in rings).
- `createDispersionMaps({ amount, band })` returns red, green and blue maps for one shared filter scale; the gain eases from `1 ± amount` at the edge to 1 at the band's inner side (default bezel / 3).
- `createEdgeMask({ feather })` and `createSpecularMap({ soften })`.
- `WGlass` props: `minScale` (default 0.25), `dispersion` (0) and `feather` (0). With dispersion the filter runs three `feDisplacementMap`s, keeps each to its channel with `feColorMatrix` and sums them with two arithmetic `feComposite`s. The feather mask is built at the layout size with the maps and applied as `mask-image` (Chromium applies a mask to the backdrop-filtered output). Glass with a feather cannot cast its own shadow.
- Defaults are unchanged, so the toolbar, the menu, the magnifier and the bar keep their crisp material; the Soft bubble story compares the two.


## 11. Glass alert and glass field (2026-12)

Sources: Apple's HIG (Alerts; Search fields), WWDC25 "Meet Liquid Glass" and "Get to know the new design system", a glass alert measured against a native `UIAlertController` on the simulator (Blotch-Smart-Frames/AngularLynx PR #141), the iOS 26 alert spec in sdegenaar/liquid_glass_widgets, a press-and-slide recreation (Hashmora vitrine PR #156), measurements of a stock iOS 26.2 search tab (jessepollak/home PR #2039), the native glass text field defaults (jezsung/cupertino_native_ui) and iOS 26 bar-button sizes (OpenChat PR #112).

### WGlassAlert: what changed from iOS 15–25

| | iOS 15–25 | iOS 26 (WGlassAlert) |
| --- | --- | --- |
| Panel | 270 pt, 14 pt corners, blurred material | 320 pt, 40 pt corners, Liquid Glass |
| Text | Centred title and message | Leading-aligned; title 17 pt semibold, message 15 pt secondary |
| Buttons | 44 pt text buttons between hairlines | 48 pt capsules inset 16 pt (concentric with the panel: 40 = 16 + 48 / 2), 8 pt apart, on a faint wash of the glass's foreground colour |
| Default action | Bold text | Filled with the tint, weight 600 |
| Destructive | Red text | Red text on the plain capsule (also when preferred) |
| Page | Dimmed | Dimmed to 20 % black, not blurred |

Layout and behaviour, as WGlassAlert implements them:
- **Two actions side by side, three or more stacked** (HIG: at most three). Cancel goes leading in a row and last in a stack, so the default action is trailing in a row and on top of a stack. Long labels stack automatically (measured once the panel lays out: a label that overflows its half switches to the stack); `stacked` forces it.
- **Keys.** Esc runs the cancel action (or the only action); there is no light dismiss, and a tap on the scrim does nothing. Enter runs the preferred action unless focus is on a button, link, textarea, select or contenteditable (they own Enter). Both are skipped while an input method composes.
- **Press and slide.** A press highlights the button under the finger, sliding moves the highlight to other buttons, and lifting fires the one under the finger (`elementFromPoint`; nothing when lifted off all buttons). A press released where it started is left to the button's own `click`, so keyboard and assistive technology activate the same way; once the press has slid, the slide decides, even back on the first button, and the click that may follow is swallowed for 400 ms. Disabled actions, secondary buttons and presses while closing do nothing.
- **Initial focus:** a field in the body, otherwise the cancel action, otherwise the first non-destructive one: never a destructive default.
- **Motion.** The panel shrinks from 1.15× while fading in (400 ms, emphasized decelerate) and only fades out (200 ms). Under reduced motion there is no scale anywhere. Opacity is set on the glass panel and on the scrim separately: an ancestor with opacity below 1 becomes a backdrop root, and the glass would then refract nothing.
- **Semantics:** `role="alertdialog"`, `aria-modal`, labelled by the title and described by the message (labelled by the message when there is no title).
- **No glass on glass.** Fields inside the alert render flat (a 10 % wash of the text colour) through an injection key; WGlassField picks it up without a prop.

### WGlassField: the floating capsule field

- **48 pt capsule**, as the open search field of the iOS 26.2 tab bar (its Close button is a separate 48 pt capsule 12 pt away); `size="sm"` is 36, the content slot of a 44 pt bar button. The radius is `999`, a full capsule. The native glass field's 16 pt default suits a multi-line field, not a bar.
- **Input text is at least 16 px** (`max(16px, …)`, 17 px by default): below 16 px iOS Safari zooms the page on focus.
- **Over anything.** The field floats over photos and maps, so its text cannot rely on the backdrop: the light glass carries the theme's surface tint at 55 %, the dark glass a 38 % black, and a visible label or support text sits on a small tinted backing. Without them, a dark error message over a bright blob in the story was hard to read, and axe could not decide the contrast at all.
- **Search:** `type="search"` hides the native cancel button (WaveKit's clear button replaces it), sets `enterkeyhint="search"`, and Esc clears the text, but only when there is text, so a second Esc still reaches the surface around it.
- **RTL:** `unicode-bidi: plaintext` on the input, label and support text, aligned to the page's direction. Without it an English helper inside an RTL page renders as ".Used to show local times".
- **Disabled:** text and icons at 38 % (M3), the glass itself at `opacity: .7`. The opacity is set on the glass element, not on an ancestor, so the glass keeps refracting.
- **Preferences:** under reduced transparency, dark-tinted glass becomes an opaque near-black (`rgb(28 28 30)`), not the theme surface, because its text stays white; the text backings become opaque. In forced colours the box gets a `CanvasText` border and the focused rim turns `Highlight`.

### Related fix: one modal stack for Esc

Dialogs and alerts listen for Esc on `document`; modal side sheets and drawers on their panel. Two combinations closed the wrong surface: a dialog declared inside a sheet or drawer with `teleport` off bubbled its Esc through the panel, so the sheet closed and the dialog stayed; and a drawer opened from a dialog did not stop propagation, so one Esc closed both. All four now share `utils/modal-stack.ts` (symbols, top-most last), and each reacts only while it is on top (`test/components/modal-stack.test.ts`).

## 12. Edges, adhesion and rim light (2026-12, iOS 26 calibration)

> **Superseded by §13.** The outward "adhere" refraction, the two-channel rim light and the filter graph below were replaced: they contradict Apple's own description and the two reliable references (kube.io, Glisse), and the result read as flat glass. The CSS contract (`--_wash`, `--_drop`), the inner refraction layer, the soft normal, the DPR-sized rim map and the pitfalls still apply; `--adhere` is now `--layered`.

Sources: recreations that measured iOS 26 glass against the device (ALEXalesha/LiquidGlass, anuero/LiquidGlass in Metal, edisonrees/winliqglass, panzerstadt/liquid-glass, a vaneailab write-up, html-in-canvas.dev) and iOS 26 screenshots (Weather, a tab bar over a photo, dark-mode buttons). They agree on one thing: iOS 26 glass is almost clear in the middle, and all the work happens at the rim, in refraction, light and blending. Until this pass, waveKit's rim was cut off from its surroundings: it magnified what was under the glass, a white `screen` highlight sat on top, and a wash and a shadow showed a dark seam at the edge.

### What changed

| | Before | Now (iOS 26) |
| --- | --- | --- |
| Rim refraction | Inward: the rim magnified the backdrop under the glass, a cut-out | **Adheres**: the rim gathers the backdrop just *outside* the glass and squeezes it in, so the glass reads as a lens resting on the page (`edge="adhere"`, the default) |
| Where it filters | `backdrop-filter` on the element, which only sees its own box | On an inner layer `.wk-glass__backdrop`, larger than the glass by the refraction's reach plus 3 σ of blur (`data-pad`), clipped back to the shape by `.wk-glass__lens` |
| Rim light | One white specular map, blended with `screen` | **One rim-light map, two channels.** R is a glow: the refracted backdrop lifted toward white, so it takes the colour of what is behind the rim. G is a Fresnel hairline in white. A key light (top-left, −125°) and a fill on the far side (0.45) light both channels. |
| Corners | The true SDF normal, which seams along the diagonal in tight corners | A softened normal: the gradient of a rounded rectangle with a larger radius, so light and refraction turn smoothly |
| Density | The rim map at 1×, stretched on dense screens | Rendered at the device pixel ratio, up to 2×, so the hairline stays crisp |
| Wash | Light 55–70 %, dark 0.38–0.6 | Light 50–62 %, dark 0.32–0.54; the clear `light` tint is 8 %, near the 4–10 % that recreations found keeps glass clear |
| Shadow | `box-shadow` on the glass, which the rim gathered in as a dark border | On `::after`, painted after the refracting layer. Materials set the depth: thin 4/14 px, regular 10/30 px, thick 18/44 px. |
| Fallback (Safari, Firefox) | A uniform white inset ring | A lit rim from box-shadows: a bright top hairline, a fainter leading one, a dim far edge and a faint ring, with no dark border |

`edge="magnify"` keeps the old inward sampling for glass that lifts above its content: the switch and slider thumbs, the glass slider, the tab lens and the magnifier. On these, a rim that pulls in the surroundings would read as wrong.

### The math

- **Outward profile.** The inward profile is 0 on the outer edge, because the circular arc's slope is vertical there. Mirroring it outward would fold a sliver of the backdrop back into the rim. `outwardProfile(profile)` shifts the peak to the edge and makes the profile monotone. It keeps `sample(s) = s − D(s)` strictly increasing, so the rim never folds, and it keeps the same filter scale, so the two directions share one `feDisplacementMap` scale.
- **Rim light.** `createRimLightMap({ angle, fill, band, hairlineAt, resolution })`.
  - Each lobe is `max(0, ±n·l)^1.5` on the soft normal.
  - R is the glow: `(1 − inset / band)^1.6 × (key + 0.8 × fill)`, where `band = min(0.6 × bezel, 10)`.
  - G is the hairline: a 0.6 px Gaussian at `hairlineAt` (0.75 px, or `2 × feather`), times `0.32 + 0.68 × key + 0.55 × fill`. The 0.32 floor keeps a faint line all round, which separates the glass from its backdrop.
  - The map is opaque. Values ride in the colour channels, which canvas premultiplication would otherwise round away.
- **Filter.**
  1. `blur → displace → saturate 1.6` makes **vivid**.
  2. **lifted** = vivid × 0.5 + 0.58.
  3. **lifted** is drawn inside `R × specular × 2`, over vivid.
  4. A white line with alpha `G × specular × 1.7` goes on top.

### The CSS contract

A glass surface sets only two custom properties: `--_wash`, its tint, and `--_drop`, its outer shadow. It never sets `background-color` or `box-shadow`. Both properties are reset on every `.wk-glass`, so nested glass never inherits its panel's. When refracting with adhesion, the root gets `wk-glass--adhere`. The host is then transparent and paints no shadow. The wash is the layer's background, above the refracted backdrop, and `::after` (z-index −1) casts `--_drop`. Without the class you get a double rim and no adhesion.

Hosts follow the same rule. **A host must not paint a shadow under its glass layer.** The layer reaches past the host's edge and would gather the shadow in as a dark rim. The glass card now puts its shadow, and its hover shadow, on `.wk-glass-layer` through `--_drop`. The glass menu sets its drop to transparent because its rim layer casts the shadow and follows the morph.

### Pitfalls found on the way

- **Backdrop root.** If the element itself has a `backdrop-filter`, a mask or a clip, the inner layer sees nothing behind it. An adhering glass sets `backdrop-filter: none` on itself.
- **3-D transforms.** Inside a 3-D transformed ancestor, such as a tilting card's media, Chromium clips a backdrop-filtered layer to its rectangle and ignores the parent's rounded `overflow: hidden`. A capsule then shows square ends. The layer therefore also carries the outline as its own mask: a plain rounded-rectangle SVG, or the feather mask, placed at `pad`.
- **`clip-path` on a backdrop filter.** Chromium clips only the filter's *output*, and only to the clip's bounding box. During the menu morph this showed square corners and a stray line. The morph now insets and rounds the **lens** instead, counter-shifts the layer so its filter keeps its geometry, and clips the content. The glass and the layer are never clipped.
- **Card media at the edge.** Edge-to-edge media hid the rim, which is where the glass refracts and catches the light. In a glass card the media are now inset 6 px with concentric corners: the card radius minus 6 px. `padding="none"` keeps media edge to edge. The opt-in hook `--wk-card-radius` sets the card's corner and the media's together; the Glass Gallery uses 28 px.

### Glass Gallery

The story was rebuilt to show glass the way iOS 26 does: over a landscape wallpaper (sky, mountains, a lake, hills) that follows the theme. It has four cards with inset media, a dark glass count pill on each image, and a heart glass button. The rim bends the lake's ripples and the cloud edges, which shows adhesion at a glance.

## 13. The convex lens and the rim light (2026-12, rebuilt from Apple, kube.io and Glisse)

Sources, in order of trust:

- **Apple.** WWDC25 session 219, *Meet Liquid Glass*, and the HIG page *Materials*. Lensing is the primary cue: the material bends, shapes and concentrates light, and it materialises by modulating the lensing, not by fading. Its highlights respond to the geometry, and larger glass is thicker: deeper shadows, more pronounced lensing, softer scattering. Glass belongs to the functional layer (bars, controls, sheets), not the content layer, and is used sparingly. Regular and Clear never mix; Clear suits media.
- **kube.io**, *Liquid Glass in the Browser*. Snell's law at n = 1.5 over a convex squircle bevel; Apple's glass is convex everywhere (the rays stay inside the shape) except the switch. The rim light depends on the surface normal against a fixed light.
- **Glisse** (glisse.kelvinzhang.ca, source on GitHub), the most careful port, with values its notes say were measured on iOS 26.1. waveKit's bevel, band, rim light and CSS defaults below follow it.

Recreations that disagree with these (an outward-pulling rim, a light wash over the whole surface) were not used. §12's adhesion came from such sources; it was the reason the cards read as flat glass.

### What the glass is made of

| Layer | What it does | waveKit |
| --- | --- | --- |
| Lens | The rim is a convex bevel. Each point of it shows what lies further *in*, squeezed into the edge and bent round the corners; the middle stays exact | `edge="bevel"` (default): `systemProfile` on the inner layer `.wk-glass__backdrop` |
| Frost | A light blur before the lens; thicker glass scatters more | `blur` (card 6 px, dialog and menu 8, bars 2–3) |
| Vibrancy | The refracted backdrop is saturated | `saturate(1.6)` at the end of the filter |
| Wash | A thin tint above the refracted backdrop | `--_wash` (regular 50–62 %, clear 34 %) |
| Rim light | A fine line and a soft glow on the edge: the key light from the upper left, its reflection on the opposite rim, a dim ambient line all round | `.wk-glass__rim`, a white map over the wash (`createRimLightMap`) |
| Shadow | A soft drop under the glass, never inside it | `--_drop`, cast by `::after` |

### The math

- **Band.** `bevelBand(w, h) = clamp(0.3 × min(w, h), 0, 36)`; `bezel="auto"` uses it, so larger glass gets a deeper rim.
- **Bevel.** A point a share x of the way into the band shows what lies `bend × bezel × (1 − √((2 − x)·x))` further in: the whole band at the edge, half of it about 13 % in, almost nothing past the middle (`systemProfile`, after Apple's shader as Glisse ports it). It is much stronger at the rim than the ray-traced squircle at a moderate thickness, and it folds the outermost pixels over: the backdrop squeezed and mirrored into a bright edge is what makes the glass read as a thick convex lens. The maps always sample inward; the edge direction is the soft normal of §12.
- **Rim light.** `createRimLightMap({ angle = −135°, fill = 0.6, ambient = 0.3, line = 1.5, glow = max(1.5, 0.07 × min side) })`. Per pixel, with `facing = n·l` on the soft normal: `strength = ambient + (1 − ambient) × max(key, fill × back)`, and `alpha = strength × max(line², 0.45 × glow²) × coverage`, where `line` and `glow` fall linearly from the edge (or from `hairlineAt`, `2 × feather`) over 1.5 px and the glow width. The colour is white everywhere; only the alpha carries light, so canvas premultiplication keeps it exact.
- **Strength.** The rim span's opacity is `min(1, specular × 1.6)`.
- **Filter.** `blur → displace (or three channels for dispersion) → saturate 1.6`. No light is mixed into the backdrop inside the filter: the rim light is a layer of its own, so it lights the fallback (Safari, Firefox) exactly as it lights Chromium.
- **Reach.** The bevel samples inward only, so the inner layer is larger than the glass by the blur's reach alone: `pad = ⌈3 σ⌉ + 1`.

`edge="magnify"` keeps the ray-traced profile (`surface`, `thickness`, `minScale`) on the element itself, for glass lifted above its content: the switch and slider thumbs, the glass slider, the tab lens and the magnifier.

### The clear tier

`.wk-glass-layer--clear` is the Clear material for glass over media: a 34 % wash (`--wk-glass-wash-clear`) and, dark, `--wk-glass-dark-clear` (`rgb(20 20 24 / 0.38)`). Combined after a thickness tier, it keeps that tier's shadow. The glass card uses `thick clear`: its own media make it a media surface.

### The card

`WCard variant="glass"` (Vue and React): `radius="auto" bezel="auto"`, thick and clear. *Since §14 the card's look is its `glassMaterial` (default `clear`), which replaces these numbers.* Its glare under the pointer is plain white (`rgb(255 255 255 / 0.16)` fading out), blended normally: the material lighting up from within, as Apple describes it. HIG reserves glass for the functional layer, so a glass card is a design choice for media and showcase surfaces, not the default for content.

### Pitfalls: backdrop roots

Chromium gives glass inside an element nothing to refract from behind that element (the glass shows a crisp, unbent copy, or nothing) when the element is a *backdrop root*. Two causes were found on the card, both invisible in the CSS of the glass itself:

1. **A child with a non-normal `mix-blend-mode`.** The card's glare used `soft-light`. On glass hosts the glare now blends normally.
2. **An opacity animation that stays applied.** `.wk-animate` filled `both`, so after `wk-fade-in-up` ended its last keyframe stayed applied for good. Entrances and reveals now fill `backwards` (motion-system.md §8).

Ruled out: `transform`, `transform-style: preserve-3d`, `will-change`, `overflow` and masks on the host. Contract tests guard both causes.

## 14. Glass materials: named settings, morphing (2026-12)

Glass is set by **name**, not by numbers: `WGlass material` and `WCard glassMaterial` (Vue and React) take a preset or a set of named settings on top of one. The numbers live in one place, `core/src/glass/material.ts`, and each one is either measured (Glisse's iOS 26.1 values, §13) or follows a rule Apple states (WWDC25 219: "larger glass is thicker, with deeper shadows and more lensing").

```vue
<WCard glass glass-material="frosted" />
<WCard glass :glass-material="{ preset: 'clear', curvature: 'concave', thickness: 'thick' }" />
<WGlass material="crystal" :energized="hover" />
```

### Settings

| Setting | Values | What it is | Drives |
| --- | --- | --- | --- |
| `finish` | `glossy` · `satin` · `matte` | The surface polish | Saturation 1.7 / 1.45 / 1.2; rim light 1 / 0.7 / 0.4; sheen 1 / 0.45 / 0; grain 0 / 0.35 / 1 |
| `curvature` | `convex` · `flat` · `concave` | The surface's shape | Bevel sign and the whole-surface lens: convex bends in and magnifies (5 %), concave bends out (0.85 ×) and minifies (6 %), flat does neither |
| `thickness` | `thin` · `regular` · `thick` | The slab's depth | Lensing × 0.65 / 1 / 1.35 either way; the shadow (`--depth-*`) |
| `frost` | `none` · `light` · `medium` · `heavy` | The blur | 0.5 / 3 / 7 / 16 px (Glisse: clear 0.5, default 3, regular 16) |
| `clarity` | `clear` · `regular` · `dense` | The tint's opacity | Wash 34 % / 56 % / 78 % (dark: `glass-dark-clear/regular/dense`) |
| `dispersion` | `none` · `subtle` · `prism` | Colour split on the rim | Channel spread 0 / 0.3 / 0.75 (green keeps the base bend; red and blue fan out in the band's outer third) |

### Presets

| Preset | finish | curvature | thickness | frost | clarity | dispersion | For |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `regular` | glossy | convex | regular | medium | regular | none | iOS 26 Regular: legible over anything (the default of `WGlass material`) |
| `clear` | glossy | convex | regular | light | clear | subtle | iOS 26 Clear: glass over media (the default of the glass card) |
| `frosted` | matte | convex | thin | heavy | regular | none | Etched glass: diffuse light, fine grain |
| `satin` | satin | convex | regular | light | regular | none | Softened highlights |
| `crystal` | glossy | convex | thick | none | clear | prism | Thick polished glass, prismatic rim |

Unknown values fall back to the preset's (`resolveGlassSpec`), so a typo never breaks a surface.

### Optics

`resolveGlassMaterial(input)` returns `{ spec, optics, dispersion }`, where `optics = { bend, zoom, blur, saturate, rim, sheen, grain }` are plain numbers. Everything a change can morph is in `optics`; only `dispersion` (the map's channel count) and the geometry rebuild maps.

- **Bend** is the bevel's filter-scale multiplier: `k` convex, `−0.85 k` concave, `0` flat (`k` the thickness). A material always uses the unit bevel map (`systemProfile({ bend: 1 })`), so curvature and thickness morph by animating one number, and **concave mirrors the same map** rather than building another: the rim then samples outward, so the backdrop beyond the edge is drawn into the glass and the surface reads as a dish.
- **Zoom** is a second, whole-surface displacement before the bevel: a linear R/G ramp about the centre (`createLensMap`), scaled by `lensScale(extent, zoom) = extent × (1/zoom − 1)`. A linear ramp is an exact uniform zoom (straight lines stay straight), and its 8-bit steps are under 0.1 px at card sizes.
- **Filter.** `blur → lens (zoomed) → bevel (one or three channels) → saturate`. The rim light, the sheen and the grain are layers over the wash, so a fallback engine (Safari, Firefox) still shows the finish and the frost.
- **Reach.** A concave rim and a minifying lens sample outside the glass, so a material's inner layer is padded by the most any material can reach: `pad = ⌈band × 0.85 × 1.35 + (max(w, h)/2) × (1/GLASS_MIN_ZOOM − 1) + 3 σ⌉ + 1`, for every curvature, so a morph never moves the layer.

### Morphing

A material change tweens the optics (`animateGlassOptics`: 520 ms on the emphasized-decelerate curve, rAF-driven); the CSS-side changes (`--clarity-*` wash, `--depth-*` shadow) transition over `medium4` on the same curve. Convex → concave passes smoothly through flat. While the blur grows, the layer keeps the larger pad until the change lands. An equal material passed as a new object literal does not restart anything (compared by value), and reduced motion applies a change at once. Measured in Chrome: 17 ms frames throughout, one 33–83 ms frame when a heavier frost enlarges the layer.

### Energised glass

`energized` lights the glass up under touch: the lens deepens (bend × 1.15, zoom offset × 1.4) and the rim and sheen brighten (+0.2), in 280 ms. A live glass card energises under a mouse or pen and while pressed (touch has no hover). Apple describes the same response: glass "lights up from within" at the touch point.

### Classes

`wk-glass--material` plus `--finish-*`, `--curve-*`, `--depth-*`, `--clarity-*`; the layers `.wk-glass__sheen` (a soft top-left specular sweep) and `.wk-glass__grain` (a 96 px deterministic tile, normal blending: a blend mode would make the host a backdrop root). Reduced transparency and increased contrast hide the sheen and grain with the other decorative layers.

### Choosing

- **Content cards over photos or video:** `clear` (add `dense` clarity if text must stay legible over busy media).
- **Cards over UI or text:** `regular` or `frosted`; avoid `none` frost over text, since sharp text behind the glass competes with text on it.
- **Showcases and hero surfaces:** `crystal`, or `concave` for a pressed-in tile.
- **Never** glass on glass (HIG), and keep glass to the functional layer: a page of glass cards loses the effect.

Stories: *Components / Card / Glass Materials* (eight configurations side by side) and *Glass Material Lab* (every setting live, a tour, and the code to copy).

## 15. The drop: a second way for the glass menu to open (2026-12, from Glisse)

`<WMenu glass glass-motion="drop">` opens the menu the way iOS does, as Glisse measured it frame by frame (`src/menu.tsx`). The default, `grow`, is unchanged (§9): the glass grows out of the button on two springs. Submenus cascade with either.

### What happens

The button's glass **becomes a drop**:

1. It draws in to about two thirds (width × 0.68, height × 0.8 at the deepest, a `sin²` dip over the first 40 % of the spring's run).
2. It falls away below the button along a measured curve (`DROP_FALL`, furthest at 75 %, back at the top by the end), as far as `min(1.85 × button height, 0.3 × (panel height − button height))`.
3. While falling it **leans back towards the button**, up to 11.1° (`DROP_TILT`, peaking at a quarter of the run). It is taller than it is wide (up to 1.45 × its width) and **egg-shaped**: its vertical corner radii are 62 % of its height at the head (towards the button) and 38 % at the foot.
4. Its outer edge draws in by up to 0.41 × the button's width (`DROP_INSET`), then it fills out as a capsule (`grown = ((t − 0.27) / 0.73)^1.45`) and **squares up into the card's corners only in the last 10 %**.
5. The button's icon (its first SVG, else its text, with no duplicate ids) travels with the glass at the drop's centre, scaling with it and blurring to 5 px. It is lost by 22 %. The button itself fades in the first 8 %, frame by frame.
6. The rows are laid out inside from the drop's top (from its foot when it rises), about its middle, at `min(1, 1.3 × drop width / panel width)`. They are clipped to the drop and come into focus (blur 6 px → 0, opacity from 30 % to 70 %).

Closing runs it back. When leaving, the rows go first (they are fully shown only above 55 %), and the icon comes back into the glass before the button reappears.

### Springs

| | stiffness | damping | ζ | Reads as |
| --- | --- | --- | --- | --- |
| Open (`DROP_OPEN`) | 380 | 36 | 0.92 | Falls over ~7 frames, arrives in ~300 ms (was Glisse's 600 / 46, see §16) |
| Lean (`DROP_LEAN`) | 3600 | 78 | 0.65 | Follows the measured tilt: builds over ~4 frames, peaks at ~8°, sways back ~0.4° |
| Close (`DROP_CLOSE`) | 121 | 15.4 | 0.70 | Slower and springier; **over as it first passes its start** (~270 ms), so the glass is gone at once rather than settling about the button |

Interrupting either way continues from where the glass is.

### Generalised from Glisse

Glisse's card always sits at its trigger's top corner, under a round 40 px button. Ours places the panel by `computePosition({ cover })`, so the motion is defined against the button's box in the panel:

- It is held by whichever button edge the panel is aligned to: `bottom-start`, `bottom-end`, and both mirrored in RTL. The lean turns accordingly.
- It rises from the button's foot when the panel flips up, which is the motion turned over.
- From a shifted panel, the held edge travels to the panel's edge as the drop grows.
- **A wide (text) button:** Glisse's "taller than wide" term equals the width already at the start, which is harmless for a round trigger but would make a 100 × 40 button jump to 100 px tall on the first frame. The tallness is grown into from the button's own height over the same span (0 → 18 %); for a round button this is identical.
- The button's own corner radius blends to a capsule over the first 12 %.

### Rendering

The same as the grow morph: the glass panel is never resized, so its refraction map stays valid. The drop is the lens's inset and **elliptical border radii** (`r / head head foot foot`), and the rim layer takes the same geometry. The lean is the surface's `rotate` about the drop's centre. WPopover owns `transform-origin` (the button's centre), so the turn is moved back with `translate = d − R·d`, where `d = centre − origin`. During the drop the rows' scroller clips instead of scrolling, because the rows are laid out past the glass for a moment.

**Lit rim, for both motions (fix).** The glass's rim light (§13) is painted for the whole card and is a sibling of the lens, so the morph's shape did not reach it: mid-morph, the card's full-size rim showed around the small shape. As in Glisse, it is now clipped to the shape and stays off while the shape moves; the rim layer's hairlines are its edge. It comes in as it lands (`filter: opacity(landed²)` over the last 10 %, a filter because WGlass owns the span's opacity), so the card it settles as is the one it already looks.

Reduced motion: both motions are a 150 ms cross-fade in place, and nothing falls.

Story: *Components / Menu / Glass Drop*. The two buttons at the top end compare `grow` and `drop` side by side, and the menu at the foot rises.

## 16. Smoothing the drop and the grow (2026-12, review)

The first drop was reported as jumpy. Measured in Chrome frame by frame (real-time `requestAnimationFrame` log of the surface, lens and refraction layer), there were five distinct causes. All are fixed for both motions.

| # | Symptom | Cause | Fix |
| --- | --- | --- | --- |
| 1 | The first open skipped the fall: the first visible frame was already at full opacity and leaning | The clock started at mount; the first frame came ~80 ms later (a cold glass building its maps, the GPU compiling its filter), so the spring took one 64 ms step | The first frame takes one frame's step (1/60 s) whatever the gap. Every frame uses its `requestAnimationFrame` timestamp, and one step is at most 40 ms, so a stalled frame slows the motion briefly rather than skipping |
| 2 | For one frame per open the refraction slid off the shape | WGlass re-rendered (its size settling) and rewrote the refraction layer's inline `inset`, undoing the morph's compensating inset | The layer is placed by CSS: `inset: calc(-1 × (var(--_reach) + var(--_clip-*)))`. WGlass sets only `--_reach`, and the morph sets only `--_clip-t/r/b/l` on the lens. Each value has one writer, so no re-render can undo it |
| 3 | The refraction snapped in as the glass became opaque | The fade-in was the surface's `opacity`. An ancestor's opacity is the refraction layer's backdrop root, so the glass refracted nothing until it was fully opaque | The morph sets `--_fade` on the surface. The menu's CSS gives that opacity to each painted layer (the refraction layer itself, the content and the rim layer), never to an ancestor of the refraction layer |
| 4 | The lean went 0.5° → 9.6° in one frame | Glisse's spring runs the whole fall (t 0 → 0.4) in four frames at 60 Hz, and the tilt curve rises from 0.8° to 9.5° within a tenth of t | A softer opening spring gives the fall seven frames. The lean is a spring following the measured tilt (the liquid's inertia), with at most 4° per frame. The curves are sampled with a monotone cubic, not linearly, so there is no change of speed at every twentieth |
| 5 | Two forced style and layout passes per frame | Each frame read layout (`getBoundingClientRect`, `getComputedStyle`, `offset*`) after writing styles | Layout is read once as a run starts (`measure`) and only again if WPopover moves the surface. Frames only write |

Also, invisible rows are no longer blurred.

After the fix, a warm open paints a frame every 16–17 ms. The refraction layer matches the lens on every frame. The lean reads 0.1, 1.3, 5.2, 8.0, 7.0, 3.9, 1.3, −0.1, −0.4, 0. A cold open still pays once for building the maps and compiling the GPU filter, but it now slows down instead of skipping. In headless Chrome (software GL) that cost was 300 ms of raster; on hardware it is far less.

## 17. The glass FAB and the glass FAB menu (2026-12)

**WFab `glass`.** A thin glass layer behind the icon, tinted with the FAB's colour at 74 % (iOS 26's
prominent glass, as the filled glass button); `surface` is clear glass. The FAB keeps one shape, a
circle (or a capsule when extended), for two reasons: the glass's refraction and rim maps are
built for the radius it has (WGlass rebuilds them only after a resize), and a changing radius on a
spring is exactly the corner flicker of stability-audit rows 56 and 68. So the pressed corner
morph is off, and the press is the uniform settle. Its shadow is the glass's `--_drop` (a host
box-shadow would be refracted in). Disabled keeps the glass, untinted, at 70 %, with a 38 % icon.
An extended glass FAB that collapses resizes its glass; the maps follow after WGlass's 60 ms
rebuild, the shape stays a capsule of constant height throughout.

**WFabMenu `glass`.** The FAB is glass (primary while open, its circle kept while pressed open),
and every action is a capsule of clear thin glass (bezel 14, specular 0.55) behind its icon and
label. They come out as drops (`WFabMenu/drops.ts`), one spring each:

| | Opening | Closing |
| --- | --- | --- |
| Order | Closest first, 45 ms apart | Farthest first, 30 ms apart |
| Spring | UIKit response 0.46 s, ζ 0.78 (a small bob as it lands, ≈ 3 %) | response 0.32 s, ζ 1 |
| Start / end | A round bud at half size, 0.55 × its height below its place (at the FAB's top for the first) | Back into the bud, fading out as it goes |

The drop at spring position t (`dropFrame`, pure and tested): it grows from half size by 0.7; it is
up to 16 % narrower than tall while it moves fastest (sin² over t < 0.6), and from t = 0.3 to 0.92
it flows out sideways from the FAB's edge into the capsule. Its corners are always half its shorter
side, so the radius can never jump. The overshoot moves the whole action (an offset, never a
transform), and never stretches it. The content comes into focus inside the drop from half-way
(opacity from t 0.45, blur 3 → 0 px from 0.35); the shadow deepens as the capsule fills.

**Rendering.** The glass is laid out at full size and never resized; the drop is a cut
(`WGlass/clip.ts`, shared with WMenu's morph). But a cut lens cannot be the visible edge of a
refraction in Chromium: a backdrop filter is rounded by its own element only, so an ancestor's
rounded clip squares it (stability-audit row 69). While the drop is cut out, it is therefore frosted
glass on a span of its own, `.wk-fab-menu__drop` (blur 5 px, saturate 160 %, the thin wash and
hairline rim), which takes the drop's box and corners every frame. The refraction layer and the lit
rim fade in only from t = 0.92 (`--_lensed`), when the cut is exactly the capsule, so the drop lands
into a lens. Side by side at 3× the frosted drop and the lens read as one material, and the
hand-off does not show. Neither the fade nor anything else is an opacity on an ancestor of the
refraction layer (`--_fade` goes to each painted layer), and the action is never transformed.

The list stays on screen while the drops sink back (`wk-fab-menu__list--settling`, set in the same
render that hides the list), and takes no clicks. Interrupting continues from where each action
is. Reduced motion: a 150 ms fade. Reduced transparency: the drop and then the glass are opaque.
Stories: *Actions / FAB / Glass*, *Actions / FAB menu / Glass*, *Glass (dark)*, *Glass colours and
RTL*.

## 18. Glass chips, alerts, snackbars and the range slider (2026-12)

Four more components take `glass` (`true` / `'light'` / `'dark'` / `false`) and follow the site-wide
setting. Each one is built like the button and the FAB: the host paints no background, border or
shadow (the glass would refract them in). It is `isolation: isolate`, never a backdrop root (no
opacity below 1, filter, mask or clip-path), and a `.wk-glass-layer` sits first inside it.

| | Material | Tint | Precedence |
| --- | --- | --- | --- |
| `WChip` | thin; bezel 7 / 8 / 10 / 12 / 14 px (xs → xl), thickness 1.5 × | Selected: `--_bg` at 78 %. Coloured, unselected (not filter): its colour at 16 % (dark 26 %) over the wash. A coloured filter chip stays clear with a coloured outline | Content of a glass surface: plain inside a glass card or toolbar unless its own prop. `WChipGroup glass` is a scope (as `WButtonGroup`) |
| `WAlert` | regular; bezel 14 (dense 12), thickness 22 (18) | Tonal: the container colour at 72 %. Filled: the type's colour at 80 % with its on-colour text. Outlined: clear, a 1 px outline in the type's colour | A surface: `provideGlassSurface`, so its action buttons stay plain |
| `WSnackbar`, `WSnackbarHost`, `WSnackbarQueue` | regular | Error: error container at 74 %, no accent bar | A floating layer (`layer: true`): glass inside a glass card when the site setting says so |
| `WRangeSlider` | clear lens per knob | none | Same as `WSlider` |

**Chip.** The edge is an outline 1 px inside (`outline-offset: -1px`), so it is drawn over the glass
rather than refracted by it, and a transparent `--_border` hides it where the chip had none. Text
keeps the chip's colours; dark glass is white. Disabled stays glass (an opacity on the chip would
stop the refraction): text and outline at 38 %, the layer at 70 %. The scrolling `WChipGroup`
drops its edge-fade mask while it holds glass chips (a mask is a backdrop root, which would turn
every chip into frosted glass of the row).

**Alert.** The layer overhangs the border box by 1 px (`inset: -1px`) so the corners meet the
rounded edge. Dark glass: white text, the type's colour at 30 % in the dark wash for tonal, the
icon at 42 % of the type's colour in white. Plain text and outlined action buttons take the white
(the theme primary is lost on dark glass); a filled action button keeps its own colours. Opening
and closing (`<Transition wk-alert>`) never fade the alert: its root stays at opacity 1, and the
content, the refraction layer, the glass's `::after` drop and the rim (with `filter: opacity()`,
since WGlass owns its opacity) fade instead.

**Snackbar.** A capsule: radius 24 px with `padding-inline: 20px 4px` (12 px at the end when there is
no button), so the 40 px action and close buttons are concentric with it. The glass's own
`--_drop` (0 12px 32px −12px, 36 %) is the shadow. The action is the primary colour (the error
colour on errors); on dark glass both are mixed with white at 32 %. The message itself stays at
opacity 1 throughout enter, leave and swipe; `var(--_o)` (the swipe fade) and the transition
opacities go to the painted parts, as on the alert. A message closed without a swipe now leaves
8 px downwards (stability-audit row 70).

**Range slider.** Each knob carries the slider's lens (`WSlider/glass.ts`: `SLIDER_KNOB` and
`sliderLens(size)`, shared so both sliders refract identically at every size). Only the knob being
dragged swells (`.wk-slider__thumb--active`), the other stays a white knob; the vertical swell and
its reduced-motion form key off the same class.

**Preferences.**
- *Reduced transparency:* tinted glass becomes the solid colour its text was chosen for (selected
  chip, tonal and filled alert, error snackbar); the rest is the opaque glass of `preferences.css`.
- *More contrast:* the same tints, opaque (`--_wash … !important`).
- *Forced colours:* one edge (the host's border, or the chip button's), not a second one 1 px inside
  it. Text is named in system colours (`CanvasText`, `ButtonText` for the snackbar's buttons, the
  chip and the dark alert's plain buttons, `GrayText` when disabled) rather than left to the
  browser's override, since the glass colours (white, on-colour) were chosen for a tint that is gone.

**Checking forced colours in headless Chromium.** `emulateMediaFeatures([{ name: 'forced-colors',
value: 'active' }])` only matches the media query; it does not force any colour. An element with
author `color: #fff; background: #888` keeps both on screen while `getComputedStyle` reports
`color: rgb(0 0 0)`; `-webkit-text-fill-color` shows the colour actually painted. So a screenshot
shows what *our* forced-colours rules do, not what Windows would do, and computed `color` cannot be
trusted there. (Also: the Storybook dev server can keep serving a stale `index.css` after
`preferences.css` changes; touch the import chain and check the served module.)

**Known gaps.** React has no glass `WChip` yet (the parity suite compares the non-glass DOM). In
forced colours an input chip's remove button sits outside the chip button's edge; that predates
glass (the forced edge is on `.wk-chip__action`). Stories: *Components / Chip / Glass* and *Glass
(dark)*, *Alert / Glass* and *Glass (dark)*, *Snackbar / Glass* and *Glass (dark)*, *RangeSlider /
Glass*. Tests: `packages/vue/test/components/glass-feedback.test.ts`.

## 19. Glass form controls: touch, light and give (2026-12)

Every form control now has a glass form, and each state has a motion of its own. Two rules hold the
family together. First, glass reacts to touch by **giving outward** (it swells, a light blooms
from the finger), never by sinking. Second, **no opacity on an ancestor of the glass**: a disabled
control dims its content and thins its glass instead (opacity < 1 makes the ancestor a backdrop
root, so the glass would show nothing behind it).

**Interactive glass (`@wavekit/core` `createGlassTouch`, `glass/touch.ts`).** This is
framework-neutral. The surface's pointer events go to the handlers, which write:
- `data-glass-hover` on hover. Mouse and pen only, so a tap never leaves a light behind.
- `data-glass-press` while pressed, with any pointer. It ends on release or cancel anywhere (window listeners), when the surface is disabled, or on `destroy()`.
- `--_gx`/`--_gy`: the pointer position in px, in the surface's own layout box. This stays correct while the surface is scaled.
- `--_swell`: the scale that grows the surface by `swell` px across its width (`glassSwell`, capped at `GLASS_SWELL_MAX` 1.08). A wide pane gives less than a small control under the same finger.

A press on a `skip` part (a field's clear button, the combobox chevron, the drop zone's buttons)
lights the surface up but does not swell it. Vue binds the helper with `useFieldGlass` (fields) and
`utils/glassTouch.ts` (`useGlassTouch`, for the others).

**The light.** The light is a `radial-gradient` at `--_gx/--_gy` in a pseudo-element under the
content. Its radius is the registered `@property --wk-field-light-r` (declared in every stylesheet
that animates it, so each one also works alone), so it can grow on a spring. Hover shows a small
light. A press blooms it wide on the slow spatial spring.

**Fields** (`WTextField`, `WNumberInput`, `WSelect`, `WCombobox`, and every picker built on them):
- **Rest:** the container is a thin glass layer under an inset rim (`::after` carries the rim and the state glow, replacing the bottom line).
- **Hover:** wash +10 % (dark .40) and the light.
- **Press:** `scale: var(--_swell)` on the fast effects spring. Release springs back on the fast spatial spring, which overshoots a little, as pushed glass does. The bloom spreads from the press point.
- **Focus:** an accent rim of 2 px, a 45 % inner glow, wash +18 % and a soft drop shadow.
- **Error:** a red rim at 78 %, a red-tinted wash, and a full red rim when focused. When an error appears on a field that is not being typed in, the field **wobbles** once (`wk-field--wobble`, 520 ms). The wobble animates `translate`, never `scale`, so it cannot fight a press. It replaces the shake on glass fields.
- **Disabled:** the content and support text at .38, the layer at .6 with no drop shadow.
- **Reduced motion:** no transition on the give, press scale 1, no wobble. The light only fades.
- Hover rules key off `[data-glass-hover]`, **not** `@media (hover: hover)`: pens, hybrid devices and headless browsers report no hover there (stability-audit row 71).

**Checkbox and radio** (`WCheckbox`, `WRadio`; `WRadioGroup glass` is a scope for its radios, as
`<WThemeProvider glass>`, and a radio's own prop wins):
- The box or ring is a **glass bead**: frosted (blur 6 px, saturate 170 %), a lit top hairline, a faint lower shade, and an edge at 72 % that keeps 3:1.
- **Checked:** the bead fills with tinted glass (the accent at 86 %) that casts a shadow of its own colour. The radio's white dot springs in.
- **Hover:** the bead lifts (a deeper shadow, a firmer edge). It keys off `[data-glass-hover]`, as the field does.
- **Press:** tracked with `createGlassTouch` (`swell: 0`) as `[data-glass-press]`, with `:active` as a fallback, because iOS Safari does not reliably apply `:active` to a label under a finger. A **clear convex lens** (`__bubble`, a `WGlass` with `edge=magnify`) swells over the control from the control's size (30 px × .6 = 18; 32 × .625 = 20), as the glass switch's knob does. It springs back on release. The box no longer shrinks under it, and the M3 state layer and ripple give way.
- **Error:** red edge and fill, with light-red tones on dark.
- **Disabled:** the bead at .38.
- **Reduced motion:** the lens cross-fades in place.
- **Dark:** white text. `WRadioGroup` also turns its label and helper white.

**Code, wheel, drop zone, stars:**
- `WOtpInput`: frosted glass tiles. The active tile lifts (scale 1.06 on the spatial spring) with an accent rim and glow. Each character **drops in** (.88 → 1.08 → 1). A light follows the pointer *behind* the tiles and glows through them. A press gives the row. The active tile's rim and glow are the focus indicator, so the keyboard focus ring around it gives way (forced colours draw a Highlight border instead). Error: red rims, and the row wobbles once when an error *appears* (`wk-otp--wobble`, set by `useGlassWobble`), never for an error the code mounts with.
- `WScrollField`: the wheel is a pane of glass (thin layer) and the selected band a tinted glass **lens that magnifies** (1.08) what passes under it. The band holds its own copy of the rows, clipped to it and drawn in its text colour, and the outer rows are masked there: a number changes colour and size exactly as it crosses the lens edge, and nothing jumps when the wheel settles (the input shows the value in the same place and colour). Outside the lens the rows turn away like a drum (`rotateX`, 24° per row; flat under reduced motion). While the wheel moves, the lens swells a little (1.03 × 1.06) and lifts, then settles with the value. It also responds to speed: a frame loop measures how fast the values pass (smoothed, 0–1 at about 14 values a second) and writes `--_v` straight to the wheel's style (no Vue render per frame); the lens stretches along the motion and narrows across it (`scale: 1.03 − 0.04·v, 1.06 + 0.1·v`), relaxing as the wheel slows. In every mode the wheel settles on a spring a little under critical damping (k 210, ζ 0.82) that carries the fling's speed (and a retarget's, for repeated keys or wheel notches): it lands with a slight give of about 1 % of a row, as a detent. Measured: the stretch costs no frames. The pane itself does not scale on a press (unlike the other fields): a drag starts on the press, and scaling a pane re-renders its refraction on every frame of the spring. Measured in headless Chromium, frames over 33 ms per drag fell from 3–7 to 1–2 (the plain wheel has 0); the pointer light, the drum and the lens animation each cost nothing measurable. Typing: an accent rim, and the lens clears. Error: a red rim and lens, and one wobble when the error appears (`wk-scroll-field--wobble`; not on load, not while typing). The wheel no longer clips; the rows do, because a rounded clipping ancestor would cut its own glass.
- `WFileUpload`: the zone is a pane of glass edged by a dashed light. Hover gives the light and a firmer edge. A press blooms the light and gives the pane. **A file dragged over** swells the pane, turns its edge solid in the accent with an inner glow, tints the glass and fills it with light. The buttons are glass beads (Browse tinted, the camera clear) that swell to 1.05 under a press; they brighten under the zone's tracked hover (`[data-glass-hover]` with the button's `:hover`, so pens and hybrid laptops get it and a tap leaves none), and a disabled Browse takes no hover or press. Files sit on frosted glass rows; a file with an error is rimmed red.
- `WRating`: the stars sit on a capsule of thin glass, and the default star is itself glass (`.wk-rating__icon--gem`; a custom `icon` slot keeps its shape, etched when empty and glowing when filled). The glass star is a rounded star drawn with CSS masks in three layers: an *edge* (the silhouette 0.75 px low in a soft shade, its only definition on a pale ground), a *body* and a *rim* (the inner half of a 1.7-unit outline: the outline intersected with the star). Empty, the body is clear frosted glass, a backdrop filter through the star's shape (blur 3 px, saturate, brighten) lit from the top left with a small glint; filled, it is a tinted, slightly see-through gem, light at the top and deep at the foot, where the light it gathers glows. The rim is a hairline that is bright where light enters (top left) and leaves (lower right) and clear between, never a dark outline. Nothing above the frosted body may carry a `filter` (it would empty its backdrop); the filled stars' glow is a drop shadow on the fill, which has no backdrop. A half star is gem on one side and clear glass on the other. Error rims the empty stars in red. Reduced transparency: the body is an opaque surface. Forced colours: Canvas body, CanvasText rim, Highlight when filled.
  Motion (every mode): the score flows from star to star (each star's `transition-delay` is its place in the direction of the change, 35 ms apart, capped at four), and stars newly chosen by a commit pop (scale 1 → 1.24 → 0.95 → 1, 460 ms, in step with the flow; in glass the gem flashes as it lands). A hover preview, a lower score and readonly never pop. Both are off under reduced motion. Pressing a star (tracked per star, as the checkbox) swells a clear convex lens over it, centred on the star's own box (`.wk-rating__star`). Read-only shows the capsule only.
- `WConfirmEdit`: `glass` passes to its two buttons.

**Unchanged by design.** `WSwitch`, `WSlider`, `WRangeSlider`, `WSearch`, `WMaskInput`, `WTimeInput`,
`WDatePicker` and `WDateRangePicker` already follow these rules: the switch and slider lens, and
the field family through `glass` handed down. The calendar, clock and colour picker panels stay
opaque, like other dense data surfaces.

**React.** `WCheckbox`, `WRadio` and `WRadioGroup` take `glass`, with the same DOM, checked by the
parity suite. `GlassScope` (in `hooks/useGlass.tsx`) is the counterpart of Vue's
`provideGlassScope`. `useGlassTouch` and `useGlassWobble` (in `hooks/useGlassTouch.ts`) wrap
`createGlassTouch` as Vue's do: React's glass `WTextField` has the same light, give and wobble on a
new error, and its glass checkbox and radio track the press. OTP, scroll field, file upload, rating
and confirm-edit have no React counterpart.

**Dark glass messages.** Support and error text sit over the backdrop, beside the glass, so on dark glass the theme's dark `on-surface-variant` and error red vanish. Every non-field control with a dark-glass class (checkbox, switch, slider and range slider, scroll field, file upload) turns its `.wk-support-text` white (78 %) and its error `#ffb4ab` in `support-text.css`; the dark glass slider's error fill and knob ring, and the button group's error outline, take `#ffb4ab` too. `WDateRangePicker` resolves the glass of its two fields (`--glass`, `--glass-dark`): its group message gets the fields' frosted chip (opaque under reduced transparency) and, in dark, a white label. Found with *Data/Form → Every control (glass, dark)*, which shows every form control in glass through the site-wide setting.

**Dark glass focus ring.** Every dark-glass control lightens `--wk-focus-ring-color` to primary 55 % + white (in `glass.css`), as its rims are: the theme's ring is a dark primary in the light theme, invisible over dark glass.

**User preferences** (`preferences.css`):
- **Forced colours:** shadows and tints are dropped, so the states are named in system colours. A glass field's focus is a 2 px Highlight outline and its error a dashed CanvasText outline (3 px when both). Beads are Canvas with a CanvasText edge, Highlight when checked and GrayText when disabled; their lift and tinted shadow go. OTP tiles get borders (dashed on error, 2 px Highlight on the active tile). A scroll field's error edge turns dashed at the same width, and a file dragged over the drop zone gives it a Highlight edge. The press lenses are hidden as decoration.
- **Reduced transparency:** the CSS-frosted parts (beads, tiles, file rows, buttons) lose their backdrop filter and go opaque. Checked beads and the Browse button take their solid colour; error OTP tiles keep a red hue. The wheel's lens is solid for its rest, error and typing states, light and dark.
- **More contrast:** glass beads and the drop zone get a firm `--_edge`, and OTP tiles become almost opaque.

**Stories:** *Checkbox / Glass*, *Radio / Glass*, *OTP Input / Glass*, *Rating / Glass*, *Scroll
Field / Glass* and *File Upload / Glass*, each also as *Glass (dark)*. **Tests:**
`packages/core/test/glass-touch.test.ts` and `packages/vue/test/components/glass-form.test.ts`.

## 20. Glass navigation bar, navigation rail, popover and tooltip (2026-12)

Four more components take `glass` (`true` / `'light'` / `'dark'` / `false`), Vue only for now, as the toolbar and the menu. Bars and rails are glass surfaces: their content stays plain. The popover and the tooltip are floating layers: they follow the site setting even from inside a glass surface, as menus and snackbars do.

| | Built as | Shape | Notes |
| --- | --- | --- | --- |
| `WNavigationBar` | `.wk-glass-layer--regular` first in the `nav` | A capsule floating 12 px above the bottom edge and the home indicator, at most 560 px wide and centred (as a tab bar) | An edge-to-edge slab would bend the screen edge into its rim. `hideOnScroll` moves it out past the gap and its shadow |
| `WNavigationRail` | `.wk-glass-layer--regular` first in the `nav` | A panel inset 8 px from the edges, 28 px corners (as an iPadOS sidebar); the width morph carries the glass | The rail no longer scrolls or clips, since a scrolling host carries its layer away. Its destinations scroll instead, with 6 px of room for the focus ring |
| `WPopover` | Content inside a `WGlass` (`.wk-popover__glass`); the surface is only a frame | 20 px corners | The content scrolls inside the glass. The light glass carries the theme's surface tint, as the glass menu does |
| `WTooltip` | `.wk-glass-layer--regular` first in the tip; plain text wrapped in `.wk-tooltip__label` | A capsule for one line (14 px corners), 20 px rich | Rich actions stay plain on the tip; on dark glass they take the lightened primary |

**Destinations on glass.** Idle items take `on-surface` instead of `on-surface-variant`, because the backdrop moves under them. The active one keeps the M3 pill. On dark glass the items are white (idle at 82 %) on a white pill at 22 %.

**No fade on the host.** The popover and the tooltip grow out of their trigger with a transform. On glass, their painted parts fade instead of the host: the content, the refraction layer or the fallback glass, the `::after` shadow, and the rim (`filter: opacity`). This is the snackbar's rule, so the refraction is there from the first frame.

**Dark glass popover content.** Dark glass is dark in either colour mode, and a popover holds whatever the app puts there (checkboxes, text buttons). The content tokens therefore flip to fixed white values: `on-surface` `#fff`, `on-surface-variant` at 78 %, outlines at 60 % and 24 %, and `on-primary` dark. Primary becomes primary 32 % + white. The inverse tokens would be dark in dark mode. The lightened primary is mixed on the glass (`--_primary-lit`) and read on the content, because defining a property from itself on one element is a cycle.

**Built on WPopover.** `WMenu`, `WSelect`, `WCombobox`, `WDatePicker`, `WDateRangePicker`, `WSearch`, and the popover form of `WTimePicker` and `WTimeInput` paint their own surface, so they pass `glass: false`. This prevents a glass panel inside a glass panel. A test scans every component that uses `WPopover` for the opt-out. Off glass, a popover's content keeps the surface it was declared on, as before.

**Focus ring.** The dark bar, rail and tooltip join the dark-glass focus-ring list in `glass.css`. Popover content is inside `.wk-glass--dark` already. Reduced transparency and forced colours need no new rules: the layers are `WGlass`, which those preferences already handle, and nav items already have their forced-colour states.

**Stories:** *Navigation bar / Glass*, *Navigation rail / Glass*, *Popover / Glass* and *Tooltip / Glass*, each also as *Glass (dark)*. **Tests:** `packages/vue/test/components/glass-nav-layers.test.ts`.

## 21. Per-corner glass, convex and concave controls, glass option lists (2026-12)

**Per-corner radii.** A glass shape used to have one radius. The split button's segments have a large outer and a small inner corner, so the refraction band and the rim were drawn for the wrong corners: the rim looked thick at the inner corners and thin at the outer ones. The geometry now takes four radii end to end:

- Core (`glass/displacement.ts`): `CornerRadii` (physical corners, so RTL needs nothing), `cornerRadii`, `radiusKey`, `roundedRectPath`, `clampShapeRadius`, `radiusFromCorners` and `shapeMaskUrl`. `roundedRectBorder` picks the radius of the quadrant a pixel is in. Four equal corners stay a number and keep the fast path.
- `WGlass radius="auto"` reads the host's four corners and observes them, so a corner that changes (a segment that becomes the first or last one) redraws the map. It never observes its own `style`. Vue and React behave the same (parity).
- A pressed glass button keeps its resting corners (`button.css`, `button-group.css`). The press is the settle, not a shape morph, so connected segments keep their shared edge.

**The tabs' lens jump.** With `items` written inline in a template, every parent render made a new equal array. A deep watch then remeasured the tabs and snapped the lens back while it was travelling. `WGlassTabs` now watches a content key (value, label, icon, badge, disabled) instead of the array.

**Convex and concave.** `WTabs glassCurvature` (passed to `WGlassTabs curvature`) and `WSwitch glassCurvature` take `'convex'` (the default dome, which magnifies) or `'concave'` (a dish, which shrinks what is under it).

| | Convex | Concave |
| --- | --- | --- |
| Lens | Edge-magnify dome | Material `{ preset: 'clear', curvature: 'concave', thickness: 'regular', frost: 'none' }`, `tint="none"` (`thin`, bezel 12, before §25) |
| Tabs | Rises out of the bar: the lens grows 8 px past the tab, the copy magnifies (`--_mag` 1.16), a drop shadow, and a press swells the bar (1.04) | Pressed into it: lens bezel 16, feather 0.6 (12 and `thin` before §25); the copy scales to 0.94, about 0.88 with the dish's own lens (zoom 0.94 at the regular thickness); the lifted dish has an inset shading (shade above, a light lip below) that fades in with the lift; at rest it shows the convex pill (§22); a press sinks the bar (0.98) |
| Switch | Bubble lit from above | Bubble bezel `knob × 0.44`, shaded under its upper rim; the resting knob is dimpled |

The concave lens uses a material, which takes the padded, layered bevel path. The edge-magnify `surface="concave"` samples outward past the edge (the height functions in §1) and is not used. The switch is in Vue and React with a parity case. The tabs are Vue only, as `WGlassTabs` is. `WGlassSwitch`, the deprecated twin of `<WSwitch glass>`, has no variant. **Stories:** *Tabs / Glass, concave* and *Switch / Glass, concave*.

**Concave tabs, reviewed.** The first version grew the dish 8 px on every side, as the dome does. The list pads only 4 px, so the lifted dish overlapped the bar's edge, and a minifying lens pulls whatever it overlaps inwards: the bar's edge showed as a second line inside the lens, top and bottom. The copy was also shrunk twice (CSS 0.9, then the material's own 0.961, about 0.87 together), the dish cast the dome's drop shadow, and a press swelled the bar. Now the dish settles into the bar (12 px band, so its outward reach stays inside it), keeps the pill's inset shading, and a press sinks the bar. The reduced-motion reset of the press was raised to outrank the concave rule. *Tabs / Glass, concave* labels its two bars and gives each its own selection.

**Fading a layered glass.** The concave dish is layered (a material): it refracts on an inner layer. The tabs lens faded with the lift and the switch bubble with an opacity transition, and an opacity below 1 makes the glass a backdrop root, so the inner layer refracted nothing until the fade had ended: the dish showed the tabs or the track unbent, then snapped into glass. Now the glass stays opaque and its parts fade: the refraction layer and `::after` (the shadow, `--_drop`; the concave bubble's shading lives there now) by opacity, the rim, sheen and grain by `filter: opacity()`, as the popover already does (§20). Reduced transparency and forced colours draw no refraction layer and paint on the glass itself, so there the whole glass fades again. The convex lens and bubble refract on their own element and keep fading as a whole. A disabled glass card (a material by default) had the same flaw for good, `opacity: 0.7` turned its refraction off; it now dims its parts the same way.

**Bubble sizes (`inset`, `onset`, `outset`).** How large the lifted or pressed glass is against the bar or track it moves on. Every size works with either curvature: `WTabs glassBubble` (passed to `WGlassTabs bubble`) and `WSwitch glassBubble` (Vue and React, a parity case). The core geometry is in `glass/bubble.ts`.

| | `inset` | `onset` | `outset` |
| --- | --- | --- | --- |
| Meaning | Inside the bar or track, clear of its edges | Its edges on the bar's or track's edges | Past them |
| Tabs (growth per side, lifted) | −2 px: it settles inside the tab | The bar's padding (4 px): flush with the bar | Padding + 6 px (10 px; 8 px before §22) |
| Tabs default | — (§25: outset for every curvature) | — | all four curvatures |
| Switch (thickness across the track) | The track less a gap each side (`max(2px, track × 0.0625)`) | The track | 1.125 × the knob (the bubble it always had) |
| Switch length | `min(t × 1.28, knob − 2 × gap)` | `min(track × 1.28, knob)` | 1.44 × the knob |
| Switch default | — | — | both curvatures |

- **Tabs.** An unset `bubble` is `outset` for every curvature (§25: at the concave `inset` default the dish drew 80 × 35 against the others' 110 × 62, about 40% of the bend reach). The lens is laid out at its largest size and only ever scaled down (`--_grow` = `max(0, growth)`), so an inset lens is laid out at the tab's size. A concave dish at `onset` or `outset` overlaps the bar's edge, and its minifying lens pulls that edge in as a curve: this is what a dish over an edge does.
- **Magnification.** A convex lens magnifies the tab (1.16) only when it is at least the tab's size. An inset lens is smaller than the tab, so a magnified tab would outgrow it and the rim would cut off the label's edges (measured: at 1.16 the corners of "Flights" land 29 px out on a 25 px rounded end). The rim still bends what is under it. Minifying always fits.
- **Switch.** The length is clamped to the knob's box, so an `inset` or `onset` bubble never passes the track's ends: on the round M3 track it is a circle. The white knob is hidden while pressed, so a bubble thinner than the knob (inset or onset on the thin `variant="outset"` track) replaces it rather than sitting under it. Bezel and depth scale with the bubble's thickness (`switchBubbleOptics`), so the tuned outset values (`knob × 0.44`, `× 0.375`) are unchanged and a thinner bubble keeps the same profile. Measured in the browser for every size of both variants: the thickness matches `switchBubbleThickness`, and the bubble is centred on the knob.
- **Reduced motion.** Nothing grows or stretches. The lens fades in at its lifted size (its size is a design choice, not motion), the resting pill stays the tab's size (`--_px` / `--_py`, the lens's scale otherwise), and the copy is not magnified.
- **Reduced transparency (fixes an older defect).** The opaque lifted lens covered the selected tab's label, at every size and in both curvatures. The tinted copy that clear glass shows through sits inside the bar's glass, a stacking context below the lens, so raising the copy's z-index cannot help. Under reduced transparency the lens is not drawn: the resting pill (a tint, not a translucent surface) stays and takes the lens's scale, under the magnified label. (The concave shadow was hidden here while the pill carried the same shading; since §22 the pill is plain, so the shadow shows.)
- **Stories:** *Tabs / Glass, bubble sizes* and *Switch / Glass, bubble sizes* (every size against both curvatures; the switch on both variants), plus a `glassBubble` control on the other glass stories.

**Glass option lists.** `WSelect` and `WCombobox` pass `glass: false` to `WPopover` (§20) and paint their own surface, but the list had no glass rules, so a glass field opened a flat M3 panel. A glass field's list now opens on a frosted panel (`.wk-select__popover--glass`): blur 24 px with saturate 1.6, the thick wash, 24 px corners, and rows inset 8 px with 12 px highlights. These are the glass menu's proportions, on the search panel's material. A list is dense content, so it is blurred, not refracted. Dark glass (`--glass-dark`) has white text and a lightened selected row. Reduced transparency and more contrast make the panel opaque, as they do the search panel. The calendar and clock of the date and time pickers stay opaque by design. **Stories:** *Select / Glass* and *Combobox / Glass*, each also *Glass (dark)*.

**Dark glass card and dialog content.** Only the card's title and the dialog's text turned white on dark glass. Slotted controls (a field's value and helper, an unselected chip, a switch label, text and outlined buttons) kept the theme's dark tokens, which are unreadable on dark glass in the light theme. The card and dialog now flip the content tokens the way a dark glass popover does: on the children, skipping the glass layer, with `--_primary-lit` mixed on the host. **Story:** *Card / Glass, dark content*.

**Forced colours (corrects §20).** Every elevated surface gets a forced 1 px border, and so does a `.wk-glass`. A glass card, dialog, tooltip or floating toolbar (a `.wk-glass-layer` child), and a glass popover or menu (the panel filling them), drew two lines. The glass inside a bordered host now drops its border, as chips, alerts and snackbars already did. The concave switch knob's dimple is shading on a part that opts out of forcing (`forced-color-adjust: none`), so it is removed there. Reduced transparency needed nothing new: the glass navigation pill and the concave shadows sit on opaque surfaces with enough contrast.

**Tests:** `packages/core/test/glass-corners.test.ts`, `glass-unification.test.ts` (convex and concave tabs and switch, the glass option list, dark-glass content, the forced-colour rules), `WGlassTabs.test.ts` (inline items, the concave copy shrinks; bubble sizes for both curvatures, lifted and under reduced motion; the reduced-transparency rule), `packages/core/test/glass-bubble.test.ts` (switch bubble geometry against browser measurements), React `forms.test.tsx` (`WSwitch glassCurvature`, `glassBubble`) and `glass-refraction.test.tsx` (corners).

## 22. The saddle tab bubble, a plain resting pill, larger outset (2026-12)

**Is iOS 26's lifted tab bubble convex across and concave down?** Yes, that is how it reads. Lifted and dragged, the bubble widens the tab under it, while vertically it flattens it and the bar's top and bottom edges bend *into* the glass. A dome magnifies both ways; a dish shrinks both ways and pulls edges in. The bubble does one along the bar and the other across it: a **saddle** (anticlastic) surface. This document has no published Apple numbers for it, and the reading comes from screen recordings. Before §22 WaveKit had only domes and dishes.

**How it is built.**
- **Per-axis bend in the maps (core).** `MapOptions.axes` (`[x, y]`, each within ±1) holds the rim's bend facing along x (the ends) and along y (the top and bottom). A negative value turns that side concave: there the rim samples outward instead of inward. `createDisplacementMap` and `createDispersionMaps` honour it. (The maps first scaled the two push components on their own, which pushed sideways along the rim round every corner — §23 has the fix and the numbers.)
- **The lens ramp (core).** `createLensMap({ axes })` scales the R ramp by `x` and the G ramp by `y`. One `feDisplacementMap` scale has a single sign for both channels, so a ramp turned around on one axis zooms the other way there: it magnifies along one axis and minifies across. `saddleAxes('x' | 'y')` returns `[0.75, −0.85]` or `[−0.85, 0.75]` — the convex axis is damped to `SADDLE_CONVEX`, because an inward bend re-samples what lies inside the lens and duplicates glyphs over text (§25 has the why and the sweep). The concave axis reaches outward by `CONCAVE_REACH`, as a concave material does. Default `axes` gives byte-identical maps. This is the crossing `saddle-inverse` ships with (§23). The user's `saddle` builds from `saddleAxesOutward` instead — see §23's wrap.
- **The component.** `WGlass saddle` (Vue and React, a parity case) takes `'x' | 'y'`, the convex axis. It is materials only: a material's refraction layer is already padded for a concave rim and a minifying lens, so the concave axis has backdrop to sample. A saddle gets its own cached maps (`|saddle-x` in the key). The filter's scales are the material's unchanged, because the bend lives in the maps.
- **The tabs.** `WGlassTabs curvature="saddle"` (`WTabs glassCurvature="saddle"`) lifts a clear, convex, regular-thickness material (`frost: none`, `tint: none`). Its bezel is 16 px: wide enough to read as a lens along the bar, narrow enough that its outward reach across the bar stays near the bar's edge. `saddle` is `x` on a horizontal bar and `y` on a vertical one, so the convex axis always runs along the travel. The other way round — concave along the bar, convex across it — is `saddle-inverse` (§23). The tinted copy of the tabs scales by `--_mag` along the bar and `--_mag-across` across it: a saddle takes the convex 1.16 along and the concave 0.94 across. The other curvatures set both to the same value. The default size is `outset`, and every size works.
- **Measured** (Chromium, *Tabs / Glass, bubble sizes*). A held saddle lens is 74.9 × 52 at inset, 87.4 × 64.5 at onset and 99.8 × 77 at outset. That is the same box as a convex lens, with magnification 1 / 0.94, 1.16 / 0.94 and 1.16 / 0.94 (along / across). The label reads wider and flatter, and the bar's edges bow into the lens above and below.

**A plain resting pill for every curvature.** A concave bar's resting pill was a dish sunk into the bar: an inset shade under its upper rim and a 1 px white lip under its lower one. At rest that lip read as a stray line under the selection. The resting pill is now the same soft capsule for every curvature. The dish's inset shading belongs to the lifted dish alone and fades in with the lift, as before. Under reduced transparency the concave shadow is no longer hidden, because the pill no longer repeats it.

**Outset, slightly larger.** A lifted `outset` lens grows the bar's padding + 6 px a side (10 px; it was + 4, 8 px), for every curvature. The bar is not clipped: the lens is a sibling of the bar in the frame, and the frame does not clip.

**Switch fringes (checked).** Pressed glass switch knobs show thin coloured hairlines (magenta, cyan, yellow) where a hard edge, the fill or a coloured backdrop, is seen through the rim. They show on the convex knob as well as the concave one. They are the material's `subtle` dispersion, the prism split, not a defect of the concave knob or of the bubble sizes. Softening the red and blue channels with a 0.6 px blur was tried in the browser: the fringes got wider (about 1,230 strongly coloured pixels against about 230), so it was not adopted.

**Stories:** *Tabs / Glass, saddle* (both saddles, each a horizontal and a vertical bar). `saddle` and `saddle-inverse` are also among the curvatures in *Tabs / Glass, bubble sizes* and in the `glassCurvature` control.

## 23. The inverse saddle, and corners that pass through zero (2026-12)

**The mirrored saddle.** §22's saddle is convex along the bar and concave across it. `WGlassTabs curvature="saddle-inverse"` (`WTabs glassCurvature="saddle-inverse"`) is the same surface the other way round: concave at the round ends, so the neighbouring tabs lean in toward the lens, and convex across it, so the bar's edges bow away above and below and the tab under it reads narrower and taller. It is the same clear convex material with WGlass `saddle` naming the other axis: `y` on a horizontal bar, `x` on a vertical one (the convex axis across the travel). The tinted copy scales 0.94 along the bar and 1.16 across it — at `inset` it holds 1 across, as an inset lens never magnifies. The default size stays `outset`, and every size works. At rest it is the same plain pill as every curvature.

**Corners that pass through zero.** On any saddle the four corners are where the convex and concave sides meet, and the transition must be gradual to read as one bent surface. §22's first map scaled the two axis components on their own, and through a corner that pushed the pixels sideways along the rim — on a 160 × 64, r 32, bezel 16 lens with `axes [1, −0.85]`, up to 0.29 while the bend itself was 0.38, a smear where the two bends meet. The map now weighs the bend by the rim's direction, `x·nx² + y·ny²`, and keeps the push on the normal: through each corner the bend falls from the convex side's inward push through zero to the concave side's outward reach, monotone, with the sideways part ≤ 0.01. Default `axes` (both 1) gives byte-identical maps, so convex and concave glass are untouched. A core test reads the map bilinearly along a corner arc and pins the sideways part under 0.02 and the radial one monotone through zero inside the arc; reverting to the per-component scaling fails it, as does swapping the axis weights. The fix covers both saddles — the maps are shared, only the axes differ.

**The corners folded under the lens zoom (found reviewing §23's fix on a crisp backdrop).** The maps passed the corner-arc test, yet round the saddle's ends the rim still mirrored the wallpaper in banded arcs — `saddle` read smeared at all four corners while `saddle-inverse` read clean. The maps were innocent; the composition was not. A saddle's material renders two displacements in one filter: the whole-surface lens zoom first, then the rim bevel. Along a convex side the lens pulls the sample inward at a steady `1 − 1 / zoom` px per px (zoom 1.05 ≈ 0.95 px per px along the ends) and the bevel adds its own pull, which falls ~11 px per px in its first pixel — together past 1, so the composed sample position *retreated*: the outer ~13 px of the rim walked backwards, mirroring the backdrop in bands. `systemProfile` folds the outermost pixels on purpose (the liquid edge), but composed with the zoom the fold swallowed the whole band; `saddle-inverse` hid it because its convex side crosses the bar's bare edges, where a mirror has little to reflect. The bevel maps a saddle builds now carry `contract` (`axesContract` in core): the convex side's pull is capped so the composed mapping keeps a local scale of `FOLD_MIN_SCALE` (0.25, the ray-traced path's `minScale`) instead of inverting — walked inward at 0°, 22.5°, 45°, 67.5° and 90°, the sample position strictly rises now, energised too (the cap runs per dispersion channel, so the red rim is capped with green). The cap only lowers the pull near the rim (the mid-band is byte-equal to the raw profile), the concave side is untouched, and every map without `contract` — the plain bevel's deliberate edge fold included — is byte-identical. Core tests in `glass.test.ts` walk the composed map (guard off fails them), mutation-checked.

**The wrap: the saddle bends convex along both axes (the user's spec, settled with iOS 26 Beta 5/6 screenshots).** Two passes on the corner blend still missed what the user was pointing at — their screenshots (our "Saddle, Outset" beside iOS 26 Beta 5/6, the bar's edge lines circled at the bubble's top-left and bottom-left corners) settled it. In the reference, the bar's edge lines passing under the bubble *wrap outward*: they sweep around the top, bottom and corners, hugging the rim from outside. In ours they bent toward the centre. Measured, that is the sign of the across axis, not of the corners: the outward saddle's concave across rim samples outward, so outside content — the bar's edge — is pulled in and displayed bent toward the centre (a line at source y 10 displays at y ≈ 11), while a convex across rim samples inward and pushes the lines away from the centre, out of the lens, to wrap around the rim (the same line displays at y ≈ 7.5). No corner shaping or gain can flip that sign. So `saddle` now bends **convex along both axes**: `saddleAxesOutward` returns `[0.75, 0.75]` (`SADDLE_ACROSS` = `SADDLE_CONVEX`), the across rim is byte-equal to `saddle-inverse`'s approved outward wrap, and the uniform gain makes the bend even round the whole rim — the corners need no zero crossing, which is the gradual transition the user asked for, without the flat window's dead refraction. `WGlass saddle-corner="outward"` selects it (set by `WGlassTabs curvature="saddle"`); the tinted copy keeps its scales (1.16 along, 0.94 across). Optically this is a uniformly convex lens at the damped 0.75 gain — the anticlastic reading of iOS's bubble that §22 opened with is retired for `saddle`: the surface the user specified wraps everywhere, and the fold guard covers both axes (both are convex and capped). `saddle-inverse` — approved as-is — keeps `saddleAxes` and the direct crossing byte-identical, as does every map without the option. Core tests in `glass.test.ts` pin the byte-equal wrap, the magnifying ends, the uniform rim bend and a fold-free composed walk (re-signing the across axis fails three of them), mutation-checked.

**Measured** (Chromium, *Tabs / Glass, bubble sizes*). A held inverse lens is 74.9 × 52 at inset, 87.4 × 64.5 at onset and 99.8 × 77 at outset — the saddle's box — with magnification 0.94 / 1, 0.94 / 1.16 and 0.94 / 1.16 (along / across). The label reads narrower and taller, and the bar's ends bow outward into the lens.

**Stories:** *Tabs / Glass, saddle* (both saddles, each a horizontal and a vertical bar). `saddle-inverse` is also among the curvatures in *Tabs / Glass, bubble sizes* (12 bars) and in the `glassCurvature` control.

## 24. A lens that never upscales, showcase wallpapers (2026-12)

**The moving bubble was drawn above its layout.** Reviewing the drag across every curvature and bubble size (frame-by-frame captures of a full drag with the lens rect probed each frame) found no position jumps, but a flick did: the speed stretch multiplied the lift's growth scale, and the scale along the bar peaked at 1.069 × the laid-out glass. The lens is laid out at its lifted size and scaled down from it precisely so a backdrop-filtered element is never upscaled — drawn larger, its rim blurs into a halo and its refraction map smears, which read as a glitch exactly while the bubble moved fast. `lensDragScale` (core glass) now spends the speed stretch out of the growth's layout budget along the bar: the drawn scale tops out at the laid-out size (measured 1.000 at the flick's peak, every curvature and size). Across the bar nothing was needed — the stretch only narrows there. The rest of the review found the mechanics sound: no lens jumps (the press pointer moves before the drag starts, and a release outside the tab re-aims the lens), the rejected swipe snaps back, and pointercancel restores the selection.

**Showcase wallpapers.** The glass stories ran against the striped demo board only; against photos the refraction reads far better. Six high-resolution backgrounds (2 k px tall, generated: flowing ribbons, a bloom, dunes, an aerial sea, graphite, ember) live in `.storybook/wallpapers-img/` (served at `/wallpapers`), and a `wallpaper` global in the Storybook toolbar (next to the theme) paints them onto every liquid-glass page: the preview decorator paints each story's demo board (`sb-backdrop`, themed or not), falls back to the page itself when a story has none (the WCard materials scenes are 100 vh boards of their own), re-applies on updates and whenever a board appears later (Docs pages), and reverts cleanly to `stripes` (the default). The WCard glass scenes (gallery, materials, material lab) read the same global, keeping their designed scenes on `stripes`. A sweep of all 447 stories: 80 contain glass, every one painted; pages without glass are untouched.


## 25. Tuning the saddle and the concave bubble (2026-12)

**Why the two saddles did not read the same.** The user found `saddle-inverse` convincing but `saddle` smeared, although the maps are mirrored. The asymmetry is optical. A concave side bends outward: the rim samples beyond the glass and reveals what is already there, which is always safe. A convex side bends inward: the rim re-samples content further inside the lens. On `saddle` that inward axis runs along the bar, right over the neighbouring labels, and lifted over "Recent · Shared" the rim pulled a smeared clone of the neighbouring glyph in at each end ("Recent**s**"). On `saddle-inverse` the inward axis runs across the bar, over its bare top and bottom edges, where there is nothing to duplicate — so the same optics read clean there.

**The saddle's fix: damp the inward axis (core).** `SADDLE_CONVEX = 0.75`: `saddleAxes('x')` returns `[0.75, −0.85]`, `('y')` the mirror. Swept on the tabs bubble over the sea wallpaper, a fresh page per gain (an in-page map swap does not invalidate a Chromium backdrop-filter chain): at 1.0 a ghost of the neighbouring glyph lands in the rim, 0.5 reads barely as a saddle, 0.75 keeps a clear inward bend without duplication. Both saddles share the maps, so `saddle-inverse`'s inward axis is damped the same way — over the bare edge that costs nothing, and the pair stays symmetric. The concave axis keeps its full `CONCAVE_REACH`.

**The concave bubble was a smaller, weaker lens.** Probed against the saddles on the same board: the concave lens drew 80 × 35 while every other curvature drew 110 × 62 — its own `inset` bubble default — and its map scale was 17.2 against the saddles' 41.6 (thickness `thin` and bezel 12 against `regular` and 16), about 40% of the bend reach, so the dish read faint. The tabs' `CONCAVE` material is now `regular` with bezel 16, and the default bubble is `outset` for every curvature. The concave character is unchanged: the copy still minifies (0.94, ≈ 0.88 with the dish's own lens), the lifted dish keeps its inset shading, and a press still sinks the bar. The switch keeps its own thin material — a small knob on a narrow track, where the gentle reach is right.

**Measured** (Chromium, *Tabs / Glass*, lens held over "Recent", wallpapers `tide` and `stripes`): all four curvatures draw the same 110 × 62 lens box; the saddle's rim is clean of glyph clones at 0.75; the concave dish bends the bar's edges as much as the saddles do.

**Tests:** `packages/core/test/glass-material.test.ts` pins the saddle pair through the exported `SADDLE_CONVEX` and `CONCAVE_REACH`; `WGlassTabs.test.ts` expects the concave lifted dish at the outset size (grow 10 px) and the `outset` default for all four curvatures. Both mutation-checked.

## 26. The padded filter region: the maps cover the whole backdrop layer (2026-12)

**The outward reach died at the shape edge.** The displacement maps were painted at the glass's
exact size, so wherever the rim samples *past* the shape — a concave rim's outward reach, the lens
zoom's minification, a blur's tail — the filter read the maps' neutral margin (G = R = 128): a dead
band hugging every edge and corner, exactly where the rim optics live. The maps said "no bend" for
the pixels that most need a bend.

**The fix: build the maps padded, place the feImages at the region's origin (core).**
`glassPad(width, height, bezel, blur)` computes the layer's reach — the concave rim's
`band · GLASS_MAX_OUTWARD`, the lens's `max(w, h) / 2 · (1 / GLASS_MIN_ZOOM − 1)`, the blur's
`3 σ`, plus 1 px of rounding (a 200 × 100 glass with bezel 18 and blur 3 pads 40 px). The maps are
painted at `size + 2 · pad` with the new `MapOptions.offset` (`[pad, pad]`): the shape keeps its
geometry and the neutral margin now lives *inside* the canvas, so displaced sampling always has
real map data. Both components size the filter region to the padded canvas and place **every
feImage at the region's origin with the region's size** — the lens and the three dispersion maps
all cover the region, and the lens map's scale becomes the padded extent's
(`lensScale(w + 2·pad, zoom)`), which keeps the on-glass zoom unchanged. `createEdgeMask` and
`createRimLightMap` stay unpadded: the mask and the rim light are drawn inside the shape.

**The Chromium trap the padding exposed:** a multi-image displacement chain silently displaces
*nothing* when its feImages do not cover the filter region — inset feImages (x/y at the padding)
zeroed the whole chain in a minimal repro, while the same hrefs covering the region displaced
normally (2808 differing pixels between maps, 0 against scale 0). The earlier in-page probes that
"showed nothing" were reading this, not a dead filter. Cache note: after a workspace-dep rebuild a
running Storybook keeps serving the stale dist — restart the dev server; HMR is not enough.

**Tests:** the vue and react glass suites re-aimed to padded coordinates (the feImage geometry, the
padded lens scale, the saddle probes at `+pad` offsets); the vue suite is 38 tests, the react pair
17, all green, mutation-checked.

## 27. Per-corner rim-bend signs and the glass lab (2026-12)

**`rimBends` (core + both adapters).** A bend at eight points round the rim, clockwise from the
top — `[T, TR, R, BR, B, BL, L, TL]` — each −1 … 1: + convex, − concave, 0 flat, interpolated
smoothly between neighbouring points. It *replaces* the axis blend (`axes`/`cornerOutward`): the
rim pulls like a bend-1 convex everywhere, scaled by its point's bend (concave points scale to
negative — an outward reach), and composes with `contract` (the pull stays fold-capped, §22).
Materials only: the concave reach needs the padded backdrop layer (§26). WGlass exposes it as
`rimBends`; the default stays all-convex and every map without the option is byte-identical.

**The glass lab (story `Effects / Liquid Glass / Glass lab`).** A fullscreen stage — a calm
backdrop crossed by one horizontal and one vertical rod — with a control panel: 4- or 8-point mode,
per-point Convex / Flat / Concave sign buttons with a bend-magnitude slider, material, refraction,
zoom, dispersion, bezel, radius and size. **Copy** puts the current config on the clipboard as JSON
so a tuned rim can be pasted into a component. The 4-point mode drives the corner groups
(TL/TR/BR/BL), the 8-point mode adds the four across points.

**A transformed glass is its own backdrop root.** The lab initially centred the glass with
`translate(-50%, -50%)` — and the refraction rendered nothing: a transformed element is a Chromium
*backdrop root*, so its inner `backdrop-filter` composited only the glass's own (empty) content
instead of the stage behind it. The story now positions with `calc(50% − w/2)`. The rule generalises
to every consumer: **never position (or animate the transform of) a glass root** — a transform
silently turns the refraction off. The material-morph tick (blur/scale easing) is unaffected: it
runs inside the glass, not on its root.

**Measured** (Chromium, the lab): convex → concave swaps the rim's bend live (7519 pixels shift at
a diff threshold of 1 across the glass — subtle by physics, since the rim shift is radial and the
rods run through the interior where convex ≡ concave); fresh loads of each sign render the same
scene refracted; the Copy JSON lands in the clipboard.

**Tests:** `packages/core/test/glass.test.ts` pins the rim-bend maps (convex points displace,
concave scale negative, mixed signs interpolate, `rimBends` replaces the axes blend, maps without
it stay byte-identical) — five tests, mutation-checked.

## 28. Lip and concave are different glasses (2026-12, from kube.io's four surfaces)

kube.io's article (the source this kit's ray tracer implements) defines **four** surface functions:
convex circle, convex squircle, **concave**, and **lip** — and the last two are not the same glass.
The core ships all four faithfully (`surfaceFunctions`); this section is the contract between them,
because every earlier confusion here traced back to merging them.

- **`concave`** is the pure bowl, `1 − squircle(x)`. Every rim sample pushes **outward**, past the
  glass boundary, and the interior minifies with it. One behaviour everywhere: an outward reach.
- **`lip`** is `mix(squircle, concave, smootherstep(x))`: **convex on the outside, concave in the
  middle**. Its rim refracts inward like a dome while its interior zooms *out* — kube.io's own
  switch ("the centre slider zoomed out, while the edges refract the inside").

So the two vary in the **opposite directions at the rim** (inward vs outward) and agree only in the
centre. A dish is not a lip without its rim, and a lip is not a dish without its inward edge.

**Where each belongs now.**
- *Switch* (`WSwitch` / React `WSwitch`, `glassCurvature`): `convex` (dome, default), `concave`
  (the dish, rim outward, dimpled resting knob), — restored as an explicit variation — **`lip`**:
  a thin convex material (`clear`) with the whole-surface lens overridden to `zoom 0.95`, so the
  rim magnifies inward and the centre zooms out, composed fold-safely (at the rim the bevel's
  inward pull and the lens's outward pull oppose; each half stays fold-free on its own) — and, since
  req-40, the tabs' **`saddle`** / **`saddle-inverse`** (see below). The raw `surface="lip"`
  profile stays retired from the knob (§9: it folds at knob proportions).
- *Tabs* (`WGlassTabs curvature`): `convex` (the dome lens), the concave dish — true concave,
  deliberate, user-approved (§25) — `lip` (req-40; see below), and the `saddle`/`saddle-inverse`
  lens-axis combinations, not surfaces.
- *Everywhere else* (thumbs, radio, checkbox, slider, magnifier): convex-circle / convex-squircle
  bevels; nothing concave-shaped by accident.
- *Raw surfaces* stay available on `WGlass surface=` (element-path glasses) with the fold guard:
  `concave` (pure outward) and `lip` (fold-prone at steep proportions — the guard flattens its rim,
  which reads hollow; prefer composing as the switch does).

**Tests:** `glass.test.ts` pins the distinction (the lip's outer band displaces inward where the
concave displaces outward, its interior outward, and the knob-proportion lip clamps to an
all-outward hollow ring — the measured reason it is composed, not raw); `glass-unification.test.ts`
(vue) and `forms.test.tsx` (react) pin the switch's `lip` material + `zoom 0.95` against the
concave material. *Stories:* *Switch / Glass, concave* grew a third **Lip** column (and the bubble
sizes grid a third curvature).

**Req-40: the cross-control parity pass.**
- *Tabs* gained **`lip`** (`WGlassTabs curvature`, `WTabs glassCurvature`): the switch's composition
  — a clear convex material over a minifying whole-surface lens (`zoom 0.95`) — at the saddles'
  dish-parity band (§25: bezel 16, `thickness: 'regular'`, feather 0.6), so it bends as much as they
  do; the copy under the lens minifies (as the concave's and the saddle-inverse's do), and the
  resting look stays the dome's (no sunk-pill class). Verified first that no existing tab variant was
  secretly a lip: the saddle bends uniformly convex (its lifted `--_mag-across` 0.94) and the
  saddle-inverse's corners cross from its concave-along bend to the convex-across one directly —
  neither composes an inward-refracting rim with a zoomed-out centre.
- *Switch* gained the tabs' saddles (`glassCurvature "saddle"` / `"saddle-inverse"`, vue + react):
  a thin clear convex material turned per axis with WGlass `saddle`/`saddleCorner` — `saddle` convex
  along both axes (the rim wraps outward round the whole edge, iOS 26's lifted bubble),
  `saddle-inverse` convex across the travel and concave along it; a vertical switch turns the convex
  axis with its travel. Pressed-bubble only: the resting knob keeps the convex look (no dimple).
- *WSearch*'s focus ring re-aligned to the field family (field.css): the same inset rim + glow
  system instead of a bare `outline` — focused, a 2px primary rim with a 45 % primary glow (dark:
  the rim lightened toward white, the glow at 50 %), the layer drop deepening while focused, the
  spring transition; the disabled layer settled at 0.6. WSearch keeps `useGlass` (no field wobble) —
  the alignment is CSS-only, deliberate.
- *Stories:* **WGlass / Styles guide** — every bezel profile the kit renders (convex circle, convex
  squircle, concave, lip, saddle, saddle-inverse) live over one striped scene, each labelled with
  what its rays do at rim and centre and where it ships. *Switch / Glass, concave* grew Saddle and
  Saddle-inverse columns (the bubble-sizes grid, five curvatures).

## 29. Glass that resizes keeps its maps fresh (2026-12, the transition shadow)

A glass whose **box changes while it is on screen** — a filter chip growing its check mark (the
leading box animates `inline-size` on a spatial spring), a navigation rail expanding or collapsing,
a FAB extending — grew a **transient shadow**: dark crescents at the corners and a band just inside
the moving rim, strongest over crisp edges, gone the moment the box stopped. It took a slowed
transition and frame-by-frame diffs to see it, and four isolation passes to name it: it survived a
flat backdrop, plain `blur()` instead of the SVG filter, and both chips' shadows being removed; it
vanished the moment the shadow was hidden on the resizing chip alone. Two causes, both proportional
to how long the maps lag the box:

- **The region ended at the box on the element path** (`edge="magnify"` filters the element
  itself): a `backdrop-filter` snapshot is transparent black beyond the clipped box, and the blur
  mixes that edge into the rim — on a *static* glass nothing of it survives the shape's own edge,
  but mid-resize the blur's reach overhangs the snapshot while the maps still describe the old box.
- **A pure 60 ms debounce starves on a resize *stream*.** A CSS size transition fires a resize
  event per frame; every event reset the debounce, so the maps were rebuilt only *after* the
  transition ended — for its whole duration the stale maps displaced the new-sized backdrop: the
  rim refracted by the old geometry, and where the grown box outran the map's rim the sampling read
  the region's transparent margin (dark), corner-first (the arcs bend fastest).

**The fix (both adapters, identical):**
- The element path's filter region reaches past the box by the blur's 3 σ (`pad`, as the layered
  paths always had), and its feImages start at `−pad`, so the maps keep covering the shifted
  region; the layered paths' region is unchanged (their backdrop layer is already padded).
- The rebuild scheduler is a **throttle-and-settle**: the first change builds at once; later
  changes within 50 ms wait for the interval's end and the last one settles. During a stream it
  now rebuilds every ≤50 ms (cached by size, so repeated sizes cost nothing) instead of starving,
  and the final frame still lands exactly.

Verified live with a 1.2 s slowed chip transition and the navigation rail's expand/collapse: the
crescents are gone from the first throttle tick onward; the residue is a 1 px rim sliver for at
most one 50 ms interval mid-transition (a tick is pending), invisible at real speed.

**Follow-up (the throttle's residue, reported against the navigation rail in light mode):** on a
high-contrast backdrop the discrete map swaps themselves read as a stutter — each tick swapped the
refraction geometry in one frame, and during the spring's fast phase one interval grew the box by
up to ~46 px (measured on the rail), so the rim visibly jumped at every tick; dark glass hid it
behind its wash, light glass over crisp stripes showed it plainly. The rebuilds now **crossfade**:
each build keeps the previous displacement map and rim-light map, and for one rebuild interval
(50 ms) the filter blends the previous map — stretched onto the current region, so both describe
the current box — into the new one (`feComposite arithmetic`, the old map's weight starting at 1
and yielding over the interval), while a second `.wk-glass__rim` span fades the old rim light out
under the new. A rebuild therefore *enters* at the state that was on screen: the rim follows the
box continuously, lagging it by at most one interval like a low-pass filter, instead of snapping.
The fade self-completes (a timer forces the plain chain back even when nothing re-renders), and at
rest the chain is byte-identical to the unfaded one. Verified on the rail (slowed and real speed):
every swap enters with the old map at ~99 %, the blend clears at rest, and the rim spans stack
during the transition only. Tests pin the blend's direction (the old map rules at the swap), the
fade's cleanup, and the stretched previous map, in both adapters. Tests: the
element-path region pins (`glass.test.ts`, `glass-refraction.test.tsx`) now assert the padded
region and the shifted feImages; the resize test drives a *stream* of five resize events and
requires the maps to follow it — the case the debounce silently failed.

## 30. The glass navigation rail sheds Material (2026-12, iOS 26)

The user's report: on an ember wallpaper the rail read as an **opaque grey slab** opening and
closing, in light mode plainly and in dark subtly — and its contents were still Material: an M3
pill indicator that pops (`scaleX` from the icon side), labels that **slide** as the width springs,
a plain FAB, plain header buttons. The direction: keep the refraction engine (§1–§29) but dress the
rail the way iOS 26 dresses a sidebar — **everything inside it is glass too**, and nothing Material
remains.

**The surface goes `clear`.** Regular's 56 % wash over a dark ember reads as grey paint; clear
(20 %, recalibrated below) lets the wallpaper glow through while blur 3 keeps text legible. The bar
matches. This is the same material iOS 26 uses for a sidebar over media.

**Destinations become see-through glass pills.** The active destination is no longer an M3
`scaleX`-popped pill: it is a **capsule of the secondary-container colour at 62 % opacity** that
*fades* in (`transform: none`, opacity transition) — iOS fades emphasis, it does not pop it. Hover
and press wash the capsule with **white at 14 % / 22 %** (a glass tint, not an overlay swap). Dark
glass keeps its own overrides (a lighter white wash, the content flipped). Idle labels sit at the
content colour over the clear glass; on glass the label **fade rides the width spring** — the old
keyframed label slide (a Material side-effect) is `animation: none`, so opening the rail is one
spatial width motion with labels crossfading in place.

**Controls on the rail take their own glass.** The header button and the FAB are glass components
(`:glass` in the stories), as iOS 26's sidebar carries its own glass bar buttons and FAB. The
**no-glass-on-glass contract narrows to panels**: popovers, menus, alerts, fields and dialogs stay
plain inside a glass surface (a panel would flatten against the panel behind it), but a *control*
mounted on a glass nav surface is its own independent glass — the surface's layer does not
down-prop into it. Tests pin the new contract (the default stays plain; explicit `glass` wins).

**The wash tokens were the milky look.** With cards, chips and the rail all on clear material, the
clear wash (34 %) + thick (62 %) painted every panel milky-pink over the ember. Re-derived against
the wallpapers: **clear 34 → 20 %**, **thick 62 → 54 %**, dark clear 0.38 → **0.3**, dark thick
0.54 → **0.48** (`glassWash`/`glassDark` in `scales.ts`, generated into `tokens.css`). Regular,
thin and dense are unchanged. This is a *global* recalibration — every clear/thick glass (cards,
chips, dialogs, the rail) got more transparent at once, which is what iOS 26's "clear" is: barely
there, the backdrop carries the colour.

**Form controls follow.** A solid primary fill reads as Material at any blur, so the switch's ON
track is now **primary at 72 %** in glass mode (the outset variant included, which had its own
solid-primary rule), the slider's and range's fill **primary at 78 %** (disabled 32 % on-surface,
error 78 % error), leaving the unfilled track at its 16–18 % see-through neutral — the backdrop
shines through the filled part, the way a glass toggle reads on a photo. The glass dialog's scrim
steps from 40 % to **28 %** (`:has(.wk-dialog__panel--glass)`): the panel's own blur separates,
the scrim only dims.

Verified live on the ember wallpaper: the rail glows through in light and dark, the active capsule
is see-through, opening/closing shows the width spring with labels fading in place (screencast
contact sheets, no console errors), cards read as glass over media instead of pink slabs, and
switch/slider fills are translucent at every state (probed computed styles, then zoomed
screenshots). Tests: the nav layers' clear material and the control-glass contract
(`glass-nav-layers.test.ts`), the wash pins in `glass.test.ts` (token names, unchanged), the full
suite 4402 green, vue-tsc/tsc clean.

## 31. The rest of the glass, rebuilt from the FAB and the tabs (2026-12)

The user's calibration: the glass **FAB and the glass tabs are the standard** — "in terms of
reflection, quality, softness and motion, quite beautiful, accurate and principled" — and cards,
the drawer, the rail, the switch, the slider and the range must be brought up to them; "just
turning things into bubbles is not enough"; the bubble's glass may need to be wider or thinner.
What made the FAB and tabs right, applied everywhere:

- **A real material, tuned per element, not a default bubble.** The FAB's layer carries a per-size
  bezel/thickness and a tint *wash* on the glass; the tabs' lens is a per-curvature material
  (§22, §25, §28). The switch's resting knob is now a **bright dome** — a contact shadow, a soft
  cast, a top specular hairline and a faint underside shading — and both tracks are **glass
  channels**: recessed (a dark inner cap and a light lip, `inset` shadows), the slider's
  `backdrop-filter: blur(2px) saturate(1.15)` so the wallpaper smears behind the channel itself.
  The slider's **value bubble is glass too** (a frosted capsule, blur 14, rimmed with light, a
  soft shadow — iOS 26's value popover), not the inverse-surface tooltip.
- **Motion belongs to the material.** The tabs' lens *travels*: the navigation components now
  share it (`useNavLens`, new): one absolutely positioned capsule springs between destinations
  (the default spatial spring, so it arrives with the rail's width spring) on glass bar, rail and
  drawer — the per-item pill is off entirely (the M3 pop is gone from the DOM, not hidden), and
  the Material **ripple is disabled at the source** (WNavItem `glass`; the press is the white
  wash). The switch's knob **squashes and stretches** through its travel (a one-shot keyframe on
  the spatial spring's duration, vertical variant included, reduced-motion cleared; the class is
  driven by the value *change*, so programmatic writes stretch too — a React first-render guard
  keeps the parity suite byte-identical), and the pressed bubble **pulls along the travel** while
  dragged (`scale: 1.1 0.94`, vertical `0.94 1.1`) — a drop of liquid, not a flat ellipse.
- **Press is a settle on the same spring.** `attachTilt` gained `pressScale`: the scale dips while
  a pointer is down, on the tilt's own spring, so an *interactive tilted card* finally gives way
  (its inline transform defeated the CSS press rule; measured mid-press 0.9904 and easing back).
  A press that begins on a nested control does not settle the surface.
- **The drawer joins the glass surfaces.** `WNavigationDrawer glass` (light/dark): a clear panel
  as the rail (standard drawers position relative; **modal panels keep `position: fixed`** — the
  glass rule is scoped `--standard`, an unscoped equal-specificity rule collapsed the overlay),
  dark glass flips the content white, the scrim steps to 22 %, the travelling capsule springs
  between rows, `Glass` / `Glass (dark)` / `Glass standard` stories.

Verified live on ember (zoomed screenshots + real CDP pointer): the switch's dome and channel at
rest, its bubble while pressed and its stretch mid-toggle (measured `scale(1.197, 0.847)`); the
slider dragging with the frosted value bubble; the range with two lenses; the drawer light/dark
standard and modal (open, select, lens travel 10 → 146 px eased through a mid state); the card
press settle. Tests: the stretch class (vue), tilt `pressScale` (core), the drawer's glass DOM and
lens (vue), CSS pins for the channels, the glass value bubble and the `--standard` scoping
(glass-unification). Suite 4424 green, vue-tsc/tsc clean.

## 32. Gentleness: the navigation lens and glass that resizes while it morphs (2026-12)

The user held the tabs up as the standard and found the navigation glass wanting: the travelling
bubble was "not well-executed" and wrongly sized, the motion "overly jumpy and springy — it should
be gentle and smooth", and the rail "does not open or close smoothly; it exhibits jerky, jumping
behavior". Both complaints traced to the same architecture, and fixing the architecture fixed both.

**The lens.** The navigation capsule was measured to the active item's indicator box and moved on
CSS `linear()` spring transitions — retargeted on every measurement. Its size *was* the indicator:
a full-bleed slab on the expanded rail and drawer, touching the panel's glass rim, flat (no rim,
no refraction, no glass). It is now the tabs' lens properly:

- **One axis springs, the rest is fluid.** `useNavLens` (rewritten) drives only the travel axis —
  `x` on a bar, `y` on a rail/drawer — with a JavaScript `SpringSimulation` (`uikit(0.4, 0.85)`, the
  tabs' MOVE spring), painted straight to `style.transform` per frame. No CSS transition on
  `transform` (a retargeted `linear()` reads as jumps); `will-change: transform` keeps it cheap.
  The cross axis and the **size are fluid CSS**: the rail lens is `inset-inline: 26px /
  block-size: 32px` collapsed and `inset-inline: 14px / block-size: 56px` expanded, the drawer's
  `inset-inline: 20px / 56px`, with `inline-size: auto` — the width follows the insets and rides
  the panel's own width spring, perfectly in sync, zero JS per frame. Morphs target the panel's
  spring (`uikit(0.322, 0.8)`); only selection travels on TRAVEL. A resize stream re-measures
  constantly, but the travel axis does not move, so nothing retargets (the bug that jerked).
- **The capsule is real glass now**: a WGlass layer inside the span (bezel `auto`, thickness 14,
  blur 0, specular 0.55), tint as the layer's wash (`--_wash`: secondary-container 62 %, dark
  `rgb(255 255 255 / 0.22)`), no drop of its own. The span's paint stays as the pre-glass fallback.
- An expand/collapse streams ResizeObserver events through the WGlass layers *and* the lens's own
  WGlass; a selection during the morph re-measures but the y target does not change, so the spring
  is untouched.

**Resize-stream quality.** Each mid-morph rebuild ran rim light (40–56 ms at 2×) + edge mask
(16–17 ms) + displacement map (~15 ms) + canvas encodes — main-thread blocks of 50–112 ms at
~90 ms cadence: the staircase. WGlass now builds *reduced* while a panel's box changes
(`STREAM_AREA` 20000 px², Vue and React):

- The **displacement map is built at half size** (¼ the pixels; the feImage stretches it,
  `preserveAspectRatio="none"`, and `Maps.stretch` multiplies the consumed scale — the refraction
  reads the same) with the geometry scaled to match (`scaleShapeRadius`).
- The **rim light and the edge mask are kept** (not rebuilt) mid-stream — both paint with
  `background-size`/`mask-size: 100% 100%`, so they stretch with the box and the rim stays right
  where the geometry says it is. They only skip while the *box* changes: a prop change (a feather,
  a corner) at an unchanged size always rebuilds.
- The **cadence relaxes to 90 ms** mid-stream (STREAM_THROTTLE), and a size change on a panel
  starts reduced immediately (its full build otherwise lands right in the frame the size changed).
- **A settle build restores full quality** 400 ms after the box goes quiet (crisp rim, crisp mask,
  full-size map), reusing the existing throttle.

Live-verified on the ember wallpaper (dpr 2, headless): expand/collapse show **zero long tasks**
(were 4–5 blocks of 50–95 ms per morph), and the lens rides the width exactly — mid-flight
`inline-size 202.4 @ inset 13.8` against a rail of 242. The drawer and bar lenses travel on the
same spring; the slider's knob is at rest **clear glass** (white 52 % wash + rim hairlines, dark
24 %) — iOS 26's slider — while drag still swells it and shows the frosted value bubble (bumped
to 44 % for legibility on dark backdrops). Tests: WGlass stream/rebuild pins (vue), lens material
+ motion pins (glass-nav-layers §32). Suite green, typechecks clean.

## 33. The rail morph, made continuous (2026-12, req 46)

The user's follow-up on the rail: the menu button "does not move smoothly" through the expand/collapse,
the bubble "cannot be moved by touch", the glass panel "exhibits a noticeable jump or glitch", the
`border-radius` adjusts "stiff and delayed", elements jitter — and a "faint background layer moves
differently" from the liquid-glass motion. A per-frame probe of the expanding rail found every one:

- **The expanded rail's `padding-inline: 12px` swap was an instant 12 px shift** of everything
  inside (items, capsule, header) the frame the toggle flipped. The padding now rides the same
  spring as the width.
- **The header/footer's `align-items` switch** repositioned the menu button instantly (52 → 44 px
  measured). They now stretch always and place their content with a **transitioned inline inset**
  (28 px on the collapsed 96 px rail centres a 40 px control; 8 px expanded). Percent values
  (`calc(50% - 20px)`) balloon mid-morph — they interpolate against the *growing* width — so the
  collapsed value stays in px.
- **The destinations' 80 px box + the rail's `align-items` swap** re-laid every row instantly; the
  row now stretches always and the **pill's inline/block size ease on the panel spring**
  (`min(var(--_ind-w), 100%)`), so its growth reads as the morph instead of a step.
- **The below-icon label's unmount** was an instant height drop mid-morph (the rows stepped again).
  Where the engine interpolates `auto` (Chrome 129+, `interpolate-size: allow-keywords`), the label
  folds on the panel's spring (block-size 0, the 4 px gap folded into the margin); other engines
  keep the instant swap.
- **The "faint background layer" was the kept rim light**: a stale rim map stretches with the box
  (`background-size: 100% 100%`) and its glow read as a band that moved differently — proven by
  hiding `.wk-glass__rim` mid-morph (the band vanished). Mid-stream a panel now **rebuilds its rim
  at 1×** (≈ 14 ms instead of 72 ms at 2×): the geometry tracks the box, and the settle build
  restores the crisp 2× line. The mask keeps its stretch (its 0.6 → 1.5 px feather drift is
  imperceptible, and rebuilding it every tick doubled the build cost).
- **The bubble drags now** (as the glass tabs' lens does): a press on the *active* destination
  (only there — the rest of the list scrolls; `touch-action: pinch-zoom` keeps WCAG 1.4.4) becomes
  a drag past an 8 px slop; the capsule follows the pointer along the travel axis (clamped to the
  list, blended release velocity), release selects the destination nearest the capsule, and the
  click the release would fire is suppressed (`suppressNextClick`). WNavigationRail/Bar/Drawer map
  the released index to their items (the drawer's sections included).

Live-verified (ember, dpr 2): the per-frame probe now shows monotonic glides — menu x 52 → 49.7 →
44.9 → 43 (was an instant 52 → 44), no step in item/indicator width, and a real CDP drag from Home
through Inbox to Explore ends on "Selected: explore" with the story's model updated. Mid-morph
corner/edge zooms show the rim hugging the moving edge, no band.

## 34. The capsule encloses the content, and the content lives under the glass (2026-12, req 47)

The user's read of the rail/bar: the bubble is "not centered relative to the icon and text", the
text sits *on top of* the bubble (the wallpaper refracts behind the glass, the menu's own icons and
text do not), and the below-icon → inline label change is abrupt — try widening the rail first and
the content after a delay, and reversing that on close.

- **Enclosure.** The capsule covered only the indicator (the icon pill): the below-icon label hung
  below it, outside the glass, and *above* it in z-order — the "not centred" read. The capsule now
  spans the indicator's top to the label's bottom (`useNavLens` measures the icon + label stack;
  fluid capsules get it as `--_lens-h`, the bar in its reactive style). Collapsed rail 56 × 52,
  bar 64 × 52 — centred on the stack, the label inside the capsule exactly as iOS 26's is.
- **The content lives under the glass.** The destinations dropped their `z-index: 1` (the lens's
  `z-index: 2` now rides above): the icon and the text refract at the capsule's rim exactly as the
  wallpaper does — the selected content is carried *inside* the glass, not printed over it. The
  wash steps down to 30 % and the span's own fallback paint steps aside when the glass mounts
  (`wk-nav-lens--glassed`): the two paints stacked into a milky capsule (proven by elimination —
  hiding wash, rim, backdrop layer, then the whole WGlass still left the milk; only the span's
  62 % explained it). The bend hugs the rim (bezel 5, thickness 12, specular 0.35), so the label's
  refraction band reads at the capsule's edge, not across its face.
- **The pill is margin-centred.** The rail's indicator was placed by the parent's `align-items`
  switch (centre → leading at the layout swap = an instant reposition); it now sits at
  `margin-inline-start: calc((100% - min(var(--_ind-w), 100%)) / 2)` and interpolates to 0 inline.
- **The two-phase choreography** (the user's spec): `WNavigationRail` splits `expanded` into
  `--wide` (the panel: width, padding, header/footer inset) and `--expanded` (the content: inline
  labels, full-width pills). Expanding runs the width first and widens the content after 260 ms;
  collapsing narrows the content first and drops the width after 220 ms. Reduced motion skips the
  delays; an interrupted phase resolves immediately. The inline label cross-fades in at the content
  phase (`wk-nav-label` transition), so the layout swap reads as a move, not a cut.

Live-verified on ember (dpr 2): collapsed lens 56 × 52 centred (icon + label inside, label bending
at the bottom rim), expanded 200 × 56 with the icon and label under the glass, bar 64 × 52, dark
glass white content refracting under the capsule; the phase probe shows `wide → (delay) → expanded`
and `expanded-off → (delay) → wide-off`; a CDP drag still ends on "Selected: explore".

## 35. The glass choreography is isolated from the Material rail (2026-12, req 48)

The user's report: the rail's buttons are not perfectly centred; the bubble should be slightly
larger; and — the directive — the motion work had changed the *default Material* style, which is
unacceptable: **all liquid-glass code (styles, motion, everything) must be completely isolated so
it cannot touch any other state.** "Even with `glass=false`, glass-mode code still affects/breaks
the default rail — investigate thoroughly and fix."

- **The leak audit.** Diffing the base stylesheets against the req-44 baseline (`47840e1`) found
  six glass-only changes that had leaked into the shared rules: the header/footer stretch +
  28 px inset (a left-aligned collapse *and* an 8 px off-centre FAB on the default rail), the
  destinations' `align-self: stretch` (the 80 px box lost), a 3-property indicator transition,
  an unscoped `@supports` label-fold, the content rules moved from `--expanded` to `--wide` (a
  class the default rail now carries for two phases), and the two-phase delays + label cross-fade
  running in the adapter unconditionally.
- **Isolation.** The base `navigation-rail.css` and `nav-item.css` are restored byte-for-byte to
  the req-44 baseline (width-only transition, the `--expanded` block, centred header/footer, the
  80 px destinations, no base indicator transition); every glass behaviour lives under a
  `--glass` class. The adapter gates the phase machine on glass (`!glassTint || reduced ||
  wide === v` applies both classes at once, a `watch(glassTint)` resets on toggle), and the inline
  label transition runs as `glass ? 'wk-nav-label' : 'wk-nav-none'` (no styles = an instant swap).
  A static-pin test asserts the default rules verbatim and that each glass rule is scoped; a
  behaviour test toggles a non-glass rail and asserts both classes flip with no glass class.
- **The centring.** The approved req-47 header glide (28 → 8 px on its own transition) is kept,
  and the 56 px compose FAB is made exact by a **container-driven margin**
  (`calc((100% - 208px) / 17.5)`, −8 px collapsed → 0 expanded): a % margin resolves against the
  header's content box, which itself rides the same spring, so the correction moves continuously
  with no transition of its own. A per-child `translate` transition was tried first and stole the
  FAB's own grid/padding expand morph (it froze at 56 px wide); a translate keyed to `--expanded`
  let the flex position jump ~72 px before gliding back. Collapsed the header's content box is
  68 px wide, so the margin is exactly −8 px.
- **The bigger bubble.** `LENS_PAD` 2 → 3 in `useNavLens` (the measured capsule grows 6 px on
  every side of the icon + label stack; the stylesheet fallback follows at 38 px) and the fluid
  lens insets open to match: rail `calc(50% - 31px)` collapsed / `11px` expanded, drawer `17px`.

Live-verified on ember (dpr 2): default rail menu/FAB/rail centres all 48.0 (was 44/48) with the
80 px destinations and an instant class flip; glass rail collapsed centres 72.0 / 72.0 / 72.0,
expanded leading edge 44.0 with the FAB's width morph alive (56 → 135.3 across the glide, the
menu's x monotonic 52 → 44); capsule 62 × 58 collapsed / 206 × 58 expanded (bar 70 × 58, drawer
326 × 62 — pill edges under the 5 px bezel as approved); re-collapse returns to exact centre.
Suite 4431 green, typechecks clean.

## 36. The navigation trio borrows the glass tabs' states (2026-12, req 49)

The user's directive: the bar, the rail and the drawer all have issues "primarily related to hover,
focus, and active states"; the glass tabs are the standard ("apply the styles, motion effects, and
props used in the Tab component to these three components — examine the Tab component carefully").

- **The state gap.** Live probes against the tabs: their hover and press dim the tab's *content*
  (opacity 0.72 hover, 0.56 press, a 100 ms standard fade; the selected tab is excluded — its press
  is the lens), their focus ring is inset on the tab's own capsule
  (`outline-offset: calc(-1 * width)`), and their disabled tab reads as dimmed, cursor default. The
  nav trio instead painted a white state layer *inside* the indicator (a boxy translucent patch over
  the wallpaper on glass), floated the focus ring outside the indicator box, and kept the Material
  "forbidden" cursor on disabled.
- **The treatments ported.** On all three glass surfaces: hover/press dim the destination's
  indicator + label (0.72/0.56, excluded for the selected destination), the focus ring is inset on
  the item's own capsule (`border-radius: full` on the item; the indicator-level Material ring is
  suppressed), and disabled takes the tabs' cursor. The bar also takes the tabs' **press flex** (the
  frame swells to scale 1.04 under a touch press — `pointerdown` non-mouse only, as the tabs' mouse
  press stays a plain click; reduced motion keeps it still). Verified: press 0.56, hover 0.72, the
  ring inset on a rounded capsule, the bar's matrix 1.04 under a CDP touch and `none` on release.
- **The props ported.** `draggable` (the tabs' lens prop, default `true`): `useNavLens` gained a
  getter, `false` adds `--no-drag`, which frees the active destination's `touch-action` (the list
  scrolls from anywhere) and refuses the drag — taps still select. `bubble` and `curvature` are the
  tabs' own lens profiles and stay there: the capsule's sizing is the approved fluid model (§35) and
  its refraction is the approved under-glass look (§34).
- **A stale-measure flaw found and fixed.** Selecting *during* the bar's press flex measured the
  scaled box: the capsule settled 12.7 px right of its indicator and 2.6 px too wide
  (72.6 vs 70). `useNavLens` now divides measured sizes and offsets by the list's transform matrix
  (a uniform scale scales every size and difference by the same factor — the layout values are
  recovered exactly; the rail/drawer never scale), and the drag's release target is measured against
  the list's *live* box, not the pre-flex one captured at `pointerdown`.

Live-verified on ember (dpr 2): tap-to-select mid-flex settles the capsule exactly on its indicator
(x370/w70 for ind x373/w64), a gap tap changes nothing, drag-on selects, drag-off (draggable=false)
keeps the tap and drops the gesture; suite 4433 green, typechecks clean.

## 37. The navigation trio, deleted and rewritten as one glass engine (2026-12, req 50)

The user's directive: "Delete these three components completely and rewrite" the Navigation Bar,
Drawer and Rail; "do not use Material Design effects at all"; "the main pattern in the component is
liquid glass"; use GlassBubble, GlassCurvature, IconLayout, Orientation and Items; "use all the
Focus, Active, Hover modes used in the tab component correctly and accurately"; "use all the motions
in the tab component exactly in the right place"; "there are two liquid glasses in the tab
component, one fixed and one floating — use exactly the same layers to connect these 3 components";
and "carefully check the curvature of the corners, colors, slots, other props".

- **Deleted.** `nav-item.css`, `navigation-bar.css`, `navigation-drawer.css`,
  `navigation-rail.css`, the `WNavItem` component and `useNavLens` are gone. Nothing of the
  Material trio survives: no indicator slabs, no state layers, no ripple surfaces, no elevation.
  *(Corrected in §43: this deletion overreached — the trio must be DUAL-MODE, and the Material
  mode returned as its default. The engine below is untouched; the Material chrome came home in
  `navigation.css` beside it.)*
- **One engine, three shapes.** `WNavCore.vue` renders `variant: 'bar' | 'rail' | 'drawer'` — the
  same list, the same two glasses, the same states. The wrappers own only what is genuinely
  per-shape: the bar's hide-on-scroll and fixed positioning, the rail's two-phase morph
  (`--wide` then `--expanded`, 260/220 ms, §34's ordering kept), the drawer's teleport, modal-stack,
  scroll lock, focus trap and swipe-to-dismiss. `WNavigationScaffold` composes them.
- **The two liquid glasses, exactly as the tabs (§14).** The FIXED glass is a `WGlass` panel
  (bezel 16, thickness 24, `tint`) holding the destinations. The FLOATING glass is the lens — a
  curvature-shaped `WGlass` capsule as the panel's *sibling* in the frame (not inside the list), so
  destinations stay beneath it and refract at the rim like §34's under-glass content. At rest the
  lens is a soft pill; selecting lifts it into clear glass, springs it across (uikit(0.4, 0.85)),
  and drops it (uikit(0.36, 0.6)) — the tabs' spring set verbatim: MOVE .4/.85, CHASE .15/1,
  SETTLE .5/1, LIFT .25/1, DROP .36/.6.
- **Curvature and bubble are the tabs' vocabulary.** `curvature: 'convex' | 'concave' | 'lip' |
  'saddle' | 'saddle-inverse'` maps to the tabs' exact lens materials: convex is the magnifying dome
  (`edge="magnify"`, `surface="convex-circle"`, dispersion 0.3), concave is the layered dish
  (`preset clear/concave/regular/frost none`), lip is the switch profile with the zoom-out centre
  (LIP_ZOOM 0.95), the saddles pass `saddle-corner="outward" | "direct"`. `bubble: 'inset' | 'onset'
  | 'outset'` sizes the lens (inset grows at rest, outset overhangs 6 px) — the tabs' own prop
  defaults.
- **The tabs' states, in the tabs' places.** Hover and press dim the destination's content (0.72 /
  0.56 on a 100 ms standard fade, the selected destination excluded), focus is an inset ring on the
  destination's own capsule (one roving tab stop, arrows, Home/End, disabled skipped), disabled
  reads as dimmed with the tabs' cursor. The press flex is the tabs': the frame swells to 1.04 under
  a touch press (concave presses in at 0.98), measurements divide out the list's transform matrix
  (§36's stale-measure fix, kept in the engine).
- **The tabs' motions, in the tabs' places.** Lens travel springs on `transform` per frame (no CSS
  transform transitions); the pill fades out as the lens lifts (`--_lift`); drag follows the pointer
  1:1, clamped to the list, releases onto the nearest destination, suppresses the click;
  `draggable` (default on) frees the active destination's `touch-action` when off; the bar's
  hide-on-scroll rides the spatial spring; the drawer slides on the spatial spring in and the fast
  spring out with the scrim on a short4 fade; everything has a reduced-motion pin.
- **Props and slots.** `items: NavItem[]` (value, label, icon, activeIcon, badge, badgeLabel, href,
  to, disabled) and `sections: NavSection[]` (a divider + headline before each group, one model
  across all); `tint: 'light' | 'dark' | 'none'`; `iconLayout: 'stacked' | 'inline'` (bar/rail
  default stacked, drawer inline); `align`, `radius`. Slots: `before-list` (header), `after-list`
  (footer), `item` (per destination, `{ item, active }`), `section-*`, default. WBadge dots/counts
  render on every destination (icon-less ones included — the badge wrapper is unconditional, the
  icon span inside it is not).
- **Model hygiene (found by the kit-wide echo test).** The engine's first version auto-selected the
  first enabled destination by *assigning the model* — which echoed `update:modelValue` out of an
  unbound drawer whenever the parent flipped `open` programmatically. The selection now lives in an
  internal `selected` ref (synced from the model, silent at-rest default) and only a user selection
  writes the model. A bound `null` still shows the at-rest default without emitting.
- **CSS.** One file, `glass-nav.css` (glass-only — req 48's isolation is total by construction):
  `[data-ready]` gate, the pill/`color-mix` states, the fixed bar's safe-area inset
  (`z-index: var(--wk-z-sticky)`), the rail's 88→224 px morph, the drawer's scrim (0.22), drag
  offset and RTL ±100 % flip (the lens anchor stays physical, allowlisted with the tabs' own entry),
  canonical z tokens throughout.

Live probes on ember (wallpaper): bar/rail/drawer glass stories render the two-glass frame, hover
0.72 / press 0.56 / inset focus ring, CDP touch flex 1.04, drag selects and drag-off keeps taps,
drawer Esc/backdrop/drag/select all close with their own reason. Suite **4399 green** (158 files;
the old nav suites were rewritten as 24 glass-layer pins + 10 shared-semantics tests), typechecks
clean, CSS 423.77 kB (60.99 kB gzip), byte-identical between the Vue and React bundles.

## 38. The fixed panel is one shape, and the morph stops rebuilding per frame (2026-12, req 51)

The user's verdict on the rewritten trio: the bar "somewhat satisfying", the drawer and the rail
"bad", the fixed element at the bottom has "far too many sharp corners", and it "stutters and lags
when the rail resizes" — with a screenshot of the expanded rail.

- **The sharp corners were two shapes painted at once.** The engine asked WGlass for capsule maps
  (`radius` 999, its default) while the rail's and the drawer's CSS clip the panel at
  `--wk-radius-xl` (28 px) — the refraction rendered a capsule dome inside a rounded-rect panel and
  both edges showed: the dome's arc AND the panel's straight rims with small tight corners (exactly
  the screenshot's geometry, confirmed by an edge scan: the bright rim lines run straight past the
  arc and turn in with ~12 px corners). The tabs always matched their radii (`barRadius` 31/24 with
  the same `--wk-radius-xl` CSS); the nav engine forgot to. The bar paints its own capsule (no CSS
  radius) and keeps the explicit 999; the rail and the drawer now pass `radius="auto"` so their
  maps read the element's computed corners and the panel is ONE shape on every surface. (An
  intermediate capsule-panel idea was probed and dropped: with a 999 DOM the expanded header's
  controls poke outside the top dome, and the drawer would grow round corners in the middle of a
  sidebar edge.)
- **The stutter was the glass layers rebuilding per frame — twice over.** Long tasks of 54–108 ms
  rode every expand/collapse. Ablations (no ResizeObserver / glass internals hidden / spring
  killed) all eliminated them, so the work sat in the resize stream, and a per-element timing split
  put it in the WGlass layers' RO callbacks (~30 ms each), not the engine's own remeasure (~12 ms
  across the whole morph; the pill stayed exact, dx = 0). Two thieves:
  1. **Small glasses got no reduced path.** `half = streaming && big` gated the half-size map and
     the relaxed cadence to panels (> 20000 px²); the rail's extending FAB (a small glass) rebuilt
     its three dispersion maps + encodes at full quality on every streamed tick (~13 ms each). Now
     the reduced path is about *streaming*, not panels: any glass mid-stream builds its map at half
     size and its rim at 1×, and the settle build restores quality.
  2. **The SVG filter region tracked the live box.** `mapDims` (live size + pad) bound the region
     and every feImage, so each streamed RO event re-rendered the SVG subtree with a *new region*
     — forcing a full re-raster of the filtered backdrop every frame (167 SVG attribute mutations
     during one expand, `feImage:width` 25×/`filter:width` 14×, all frame-aligned). The region now
     binds to `builtRegion` — the dims the maps were actually built for, updated at the builds'
     throttled cadence (the same lag the maps already have) — so the subtree is untouched between
     builds and the refraction stretches with the box exactly as the maps do. After the fix the
     mutations cluster at the build ticks only.
  3. (Also probed and ruled out: Vue re-render cost per se — pinning the region is what removes
     the re-raster; the earlier "panel rebuild" attribution in §32's audit row was the same
     mechanism seen through the old region behavior.)
- **Verified.** Rail expanded/collapsed, drawer standard and bar on ember: one shape per panel (the
  bottom corner close-up shows a single continuous rim), header/footer content inside the panel,
  pill exactly on its destination (dx 0), suite 4401 green (the region-cadence test re-aimed, plus
  two new pins: the trio's map/DOM radius agreement; a small glass streaming reduced with the
  settle restore), typechecks clean, CSS byte-identical at 423.77 kB (60.99 gzip).

## 39. One bubble, one shadow, a drawer that floats, a rail that doesn't jump (2026-12, req 52)

The user's report: dragging the liquid-glass bubble in the rail and the drawer shows "a bubble-like
shadow in the completely wrong place"; removing the bubble summons "scrollbars in certain sections";
the drawer's height is wrong; the rail's menu button "is stuck to the top edge"; and the rail still
"jumps and jitters" while it opens and closes.

- **The shadow was the lens's twin in the wrong coordinate space.** The `.wk-glass-nav__shadow` is
  the panel's *sibling* (the lens's feathered mask would clip its own shadow), but it was positioned
  with the LIST coordinates (`--_lx/--_lt`) — displaced by everything the panel renders above the
  list (the rail's header, the drawer's title; measured: 116 px off). It now paints with the FRAME
  coordinates (`--_fx/--_fy`), exactly where the lens is drawn (live: dx 0, dy 0 mid-drag).
- **The scrollbars were the decorations living inside the scroll box.** The pill and the magnifying
  copy are children of `.wk-glass-nav__list`, which is the scroller — when the bubble lifted, their
  stretch (1.04) and magnify scale (1.16) overflowed it (measured: x +18, y +6..33; a rail with a
  badge also overflowed while a lift's growth pushed the copy past the box). The list now only
  positions and clips (`overflow: clip`); a new `.wk-glass-nav__scroll` inside it holds the real
  destinations and is the only scroll container. The paint writes the scroll offset (`--_ox/--_oy`):
  the pill and the copy subtract it (content coordinates), the lens and the shadow subtract it in
  the paint itself, `localX` adds it (drag coordinates are content coordinates), and an `@scroll`
  handler repaints. The rail's and drawer's content chains are flex columns now
  (`__bar > .wk-glass__content` flex 1, `__list` flex 1, `__scroll` block-size 100 %), so a long
  rail/drawer actually scrolls (before, the list could never scroll — the chain was broken — and
  the decorations' overflow was the only scrollable content). Storybook-only: `.sb-wk-root--full`
  became a flow root — a fullscreen story's margins collapsed out of it and grew the canvas by a
  constant 16 px (the "document scrollbar" on every probe).
- **The drawer floats.** The modal sheet spanned the viewport edge to edge (panel y 0, height =
  viewport): it now takes a 14 px breath top and bottom (safe-area aware, `margin-block` with
  `align-self: stretch`, `block-size: auto`) and reads as one glass object, like the rail's capsule.
  The drag still works (the wrapper clips: `overflow: clip` on `--modal`, `--standard` and the rail).
- **The menu button got its breath and lost its teleport.** The rail's header had no top padding,
  so the menu button touched the panel's top rim; it now carries 12 px of block padding (the footer
  12 px at the bottom). And the align swap (`center` ↔ `flex-start` at the phase flip) teleported it
  ~50 px in one frame: children are start-aligned at EVERY width and the header glides them there
  with its own `padding-inline-start` — a calc that centres a 48 px control at the collapsed width
  (88 − 48)/2 — easing to the expanded 8 px inset on the panel spring.
- **The remaining jitter was the fold.** The pill, lens and face clips track their destinations
  exactly (per-frame probe: zero pill lag), but the content fold was discrete: stacked rows (54 px)
  flipped to inline rows (48 px) in one frame at the 260/220 ms phase boundary — everything below
  the selection jumped 15.5 px at once. The row height now eases on the spatial spring and the
  re-arranged face content fades in over it (two animation names, so each flip restarts the fade;
  reduced motion pins both off). Probe after: the fold glides 148 → 166.2 px across ~200 ms with no
  step larger than the eased slope.
- **Tests.** Suite 4404 green: the bar's 62 px pin re-aimed at the scroller, the rail's CSS pins
  re-aimed (clipped list + scroll box, header glide calc, fold easing + reduced-motion pins), plus
  three new pins — the shadow's frame coordinates (and the pill's/copy's scroll subtraction), the
  decorations-outside-the-scroll-box DOM structure, and the floating drawer + clip rules. The drag
  stub list reads `--_fy` for the lens and 0 for the shadow: both live in frame coordinates now.

Live-verified on ember: shadow glued to the lens mid-drag; no scrollable overflow on the collapsed,
expanded or lifted rail or on the drawer (the only overflow is the clipped decorations box, which
cannot scroll); drawer panel 14 px/14 px floating with swipe-dismiss intact; the rail's menu button
12 px below the rim and gliding (no 50 px teleport); the fold easing with no discrete jump.

## 40. The morph's stale geometry: the engine now rides the animating rows (2026-12, req 53)

The user's instruction: take pictures at the key moments — rail opening and closing, selecting a
destination, dragging the glass — find the problems and fix them carefully.

Frame captures at 14 moments (collapsed rest, open +100/+240/+400/+900 ms, select +120/+380 ms and
settled, drag mid and released, close +100/+280/+430 ms and settled) with simultaneous DOM
measurements of pill vs destination, lens vs destination and shadow vs lens found one root cause
behind every remaining artefact, plus one mismatch:

- **The engine's geometry went permanently stale after the fold.** §39 eased the row heights
  (54 → 48 px) — but the ResizeObserver watched only the LIST, whose own box never changes during a
  fold, so nothing re-measured while (and after) the rows animated. Every artefact in the captures
  followed: after expanding, the pill and lens stayed **5 px taller than the rows forever**
  (`dh: 5` at rest); after selecting a lower destination, the bubble settled **15 px below the
  selected row** and stayed there; the even-odd face holes cut **ghost capsules over empty space**
  (and dimmed real rows they wrongly covered); the clip hole desynced at the phase flip. The engine
  now observes **every destination** as well (an `observed` set, re-armed whenever the items
  re-render), its callbacks `remeasure(false)` — retargeting the spring instead of jumping — so the
  pill, the bubble, the clip and the holes ride the animating rows and settle on them exactly.
  Post-fix captures: **0/0/0/0 at every settled moment**, select and drag land exactly, the fold
  flip shows no desync at +240 ms.
- **The pill and the lens disagreed mid-lift** (`dw: 3 px` at select +120 ms): the pill scaled by
  its own `--_px/--_py` (growth over the full size) while the lens scaled by `--_sx/--_sy` (the
  `lensDragScale` budget, which also shares the stretch). One mechanism now: the pill scales by
  `--_sx/--_sy` too; the pill vars are gone. Mid-flight pill vs lens: identical boxes.
- The travelling glass over an inter-row region reads empty at one instant (the magnifying copy
  samples what is under the lens; the passing row's copy enters as the lens reaches it) — the glass
  tabs' own travel behaviour, kept.

## 41. The transparency dial and the darkened edge (2026-12, req 54 — the kit made definitive)

iOS 27 replaced the binary Reduce-Transparency escape hatch with a graduated **system slider**
(ultra-clear → fully tinted, [sources/11](./sources/11-apple-liquid-glass.md)). The kit already had
every ingredient — the material system's `clarity` axis (`clear` 20% / `regular` 56% / `dense` 78%
wash tokens), the `tint`, and the `prefers-reduced-transparency` opaque fallback (§2 of
preferences.css) — but nothing connected them site-wide. Two additions close the loop:

**The transparency dial.** A provider accepts `glassClarity` (`clear | regular | dense`) and writes
`[data-glass-clarity]` on its root — the `[data-density]` pattern: one attribute on any ancestor.
The mechanism is **custom-property indirection**, not selector strength (a first cut used guarded
override rules and would have retinted the menu's and popover's legibility washes, whose
specificity sits below the dial's): the attribute rules define
`--wk-glass-ambient-wash-light/-dark` for their subtree, and the base washes read them with their
defaults as the fallback — `--_wash: var(--wk-glass-ambient-wash-light, rgb(255 255 255 / 0.08))`.
Consequences, by construction rather than by guard lists:

- **Ambient glass only.** A surface without its own wash decision (a bare `WGlass`) resolves the
  inherited var → the dial's clarity. Every explicit wash — a material's clarity, a layer level, a
  state tint (a filled glass button, a selected chip, a menu's legibility surface) — sets `--_wash`
  directly above the base rule and wins regardless of the dial. `prefers-reduced-transparency`
  still forces everything opaque (`!important` in preferences.css), so the dial cannot fight the
  user.
- **Nesting blocks.** A nested provider redefines the vars on its own root; `regular` restates the
  base washes; unset inherits (Vue omits the attribute when the provider set nothing). That is why
  the dial carries all three levels instead of two.

**The darkened edge.** iOS 27 tunes diffusion as a rim *pair* — a brighter specular highlight AND
a darkened band at the very edge that seats the glass on light backgrounds. The kit had the first
half only (the rim map; fallback hairlines). The second half is a token-driven 1 px dark ring,
`.wk-glass::before` with `inset 0 0 1px rgb(0 0 0 / var(--wk-glass-edge-shade))` (default 0.14,
theme.ts `glassEdge`): it paints above the wash and the refracted backdrop, **under** the sheen,
the rim light and the content — part of the glass, not of what is on it. One rule covers both
engines (the fallback and the refraction filter) and every layered glass, because it hangs off the
surface itself rather than a decorative child an engine may omit. `glassEdge.shade: 0` opts a kit
out; forced-colors drops it with every shadow (borders take over).

Both changes are CSS-first: no component touched, no glass DOM changed (the `::before` adds no
nodes), 40/86 glass components inherit them. Pinned in `test/contracts/glass-clarity.test.ts`
(provider wiring, cascade + blocking, the six dial rules and their guard, the edge token, the
reduced-transparency end state).

## 42. Who takes the dial — the per-component survey (2026-12, req 54)

Walking every glass host against §41's mechanism (explicit `--_wash` setters vs surfaces that fall
through to the ambient vars):

**Dial-responsive (ambient)** — a bare `WGlass` panel, glass text/outlined/tonal buttons, plain
assist/filter chips, glass alerts, glass cards *without* a material, `WGlassToolbar` (chrome):
these resolve `--wk-glass-ambient-wash-*`, so a provider's `glassClarity` retints them.

**Dial-proof (a wash decision)** — anything whose CSS sets `--_wash` directly: the field family
(tuned legibility composition, glass-field §19), filled/toggle-selected glass buttons, coloured and
selected chips, the coloured FAB, error snackbars, the search bar's hover wash, file-upload zones,
menus and popovers (legibility surfaces); plus every **material** user — `WCard`, `WGlassTabs`, the
navigation trio (`WNavCore`), `WSwitch`, any `WGlass` with a `material` — because a material is a
decision, exactly like iOS treats an app-chosen material.

**Scope decisions** (deliberate, revisit on demand): fields stay dial-proof — their wash is a
tuned composition, not a default; if an app needs dial-driven fields, the composition can take the
ambient var as an input. The navigation trio likewise keeps its pinned look under a dial (req 50's
reference values), consistent with "a material is a decision".

**The darkened edge** covers every `.wk-glass` with one rule — including `.wk-glass-toolbar` (the
class sits on the WGlass root) and both engines. Glass inside glass (a pill inside a bar) paints
two rings only where edges coincide; nested glass is inset by its host's padding, so each sheet
keeps its own edge — physically right, visually invisible at 0.14.

## 43. The dual mode restored — the trio has a default again (2026-12, req 54 — the correction to req 50)

The user's report: the trio "have even damaged the default modes" — "even when Glass: False is, we
can see the effect of the code related to the liquid glass in an approximate and incomplete way",
from "the lack of separation of some JS, TS, CSS code". The diagnosis confirmed it: req 50's
deletion was read as "glass-only", but the kit's own contract (WTooltip, WPopover, WThemeProvider's
system-wide switch) is **dual-mode** — a component resolves `glass` (prop → provider) and renders
exactly one mode. WNavCore rendered the engine unconditionally; the wrappers had no `glass` prop;
the Material chrome was deleted, so there was nothing to fall back to.

**The shape of the fix** (nothing of §37's engine changed):

- WNavCore gains `glass?: GlassPreference` and is **dual-root**: a resolved tint → the engine
  (frame, fixed WGlass panel, floating lens, springs, drag); `null` → a plain `.wk-nav-items`
  root — the M3 destination (`.wk-nav-item`: the pill that grows from the centre, the state layer,
  the focus ring on the indicator, the kit's ripple attached per indicator and re-attached when
  the destinations change), sections with dividers, the same selection/keyboard/link machinery.
- `navigation.css` restores the Material chrome (the bar's 80px surface strip, the rail's 96 ↔ 240
  with expansion applying BOTH phases at once — the two-phase morph is glass-only — and the
  drawer's sheet, its modal machinery values shared by both modes). It is imported BEFORE
  glass-nav.css, whose every wrapper rule is re-scoped behind `--glass`: one kit's code can no
  longer reach the other's mode. The glass drawer drives drag/slide with `translate`, the Material
  one with `transform`, so the two cannot compose a double offset; the glass drawer keeps its own
  reduced-motion snap.
- The wrappers gain `glass` (resolved identically with the core — the chrome and the engine can
  never disagree) and `glass: undefined` in `withDefaults` (Vue casts absent Boolean-typed props
  to `false`, which would pin the component to plain); `tint` became a pure glass-only knob.
- Found on the way: the drawer wrapper re-derived select-vs-reselect from the model the core had
  already synced (every select arrived as a reselect); the glass scrim compounded the Material
  base's `opacity: 0.32` onto its dimmer wash; the forced-colours layer had lost the Material
  pill's opt-out with the deletion.

**The hunt that followed** (§6 of kits-and-contracts.md): `glass-isolation.test.ts` mounts all 42
glass-capable components bare and with `glass:false` under a glass provider — zero glass DOM or
CI fails; the CSS survey found the dialog scrim's unconditional blur (glass vocabulary that had
leaked into the plain dialog) and moved it under the glass gate; the JS gate audit and the
Boolean-casting sweep closed the remaining avenues. The glass slider's hover lift closed the last
states deferral.

**Re-validated after the restore** (live Chromium, headless): the §40 engine still rides the
animating rows — the expanded rail's lens and pill settle exactly on their destinations (dx 0,
dy 0), the pill's resting height equals the row's 48 px, and selecting right after a morph lands
at dx 0/dy 0; the §38 fix holds — one expand emits 44 SVG attribute mutations (clustered at the
map-build ticks, against 167 before the region pin; the numbers are frame-cadence-independent —
headless rAF throttling makes continuous-frame probes meaningless, so motion is judged by
geometry). The whole gallery then re-ran clean: 458 stories with zero console errors and the
axe triage recorded in kits-and-contracts.md §6 (landmarks fixed; the remaining contrast
findings are the disabled state's muted ink, accepted under WCAG 1.4.3).

## 44. The frost that left the build — the minifier collapsed the two backdrop-filters (2026-12)

**Found by the live-computed-style isolation sweep** (see kits-and-contracts.md §6): the harness
mounted all 42 glass-capable components in real Chromium and read computed styles. The OTP slot
under a glass provider showed the translucent wash (`color-mix(… 52%, transparent)`) but computed
`backdrop-filter: none` — the frost was gone, though the same rule block set it.

**Mechanism.** vite's default CSS minifier is lightningcss, and lightningcss treats
`-webkit-backdrop-filter` and `backdrop-filter` as one logical property, keeping **only the last
declaration in source order** (verified on a two-rule fixture: standard-then-vendor ships
vendor-only; vendor-then-standard ships standard-only). Every frosted family that declares the
standard property first — `.wk-glass` itself, both lens systems, the field/radio/checkbox rings,
the OTP slots, the select/search popovers, the sliders, the dialog scrim — therefore shipped
**`-webkit-`-only**: 24 vendor-only rules in the shipped stylesheet. Chrome and Safari alias the
vendor form, so nothing visibly broke there; engines without the alias lose the fallback frost
(Firefox; the headless Chromium used for the live probes also resolves computed
`backdrop-filter: none` for vendor-only declarations). The storybook dev server (unminified)
never showed the problem — it only existed in `dist/`.

**Fix.** Both adapters pin `build.cssMinify: 'esbuild'` (esbuild keeps both declarations — the
collapse was reproduced on lightningcss alone, and plain esbuild minify leaves the pair intact).
`glass.css`'s refraction reset (`.wk-glass--refraction`) had the same flaw **in source** — it
cleared only the vendor form, so alias-less engines would double-frost (fallback blur under the
SVG engine); it now resets both. The shipped-CSS contract is pinned by
`packages/vue/test/contracts/dist-css.test.ts`: no rule may declare `-webkit-backdrop-filter`
without the standard property beside it, `.wk-glass` must carry the standard blur, and the
refraction reset must clear both. Vue and React CSS remain byte-identical (444.4 kB).

**Verified live.** The OTP slot now computes `blur(8px) saturate(1.7)` from the standard property;
the refraction lens computes `none` (the reset working); the isolation sweep is unchanged. The
same session also closed reduced motion for the JS springs with a behavioural probe: emulating
`prefers-reduced-motion`, the glass tab bar's lens travels in normal mode (6 distinct positions
over ~360 ms) and **jumps in one step** under reduced motion — `useReducedMotion` gates every
spring start (`moveLensTo` jumps), zeroes the stretch and lift, and WNavCore's header documents
the contract ("reduced motion: taps jump, nothing scales").

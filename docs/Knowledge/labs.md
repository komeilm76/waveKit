# Labs — the experimental wing

Labs is where new behaviours are trialed **before** they may enter the stable components. A lab
is a real, runnable component + stories + smoke tests + this notebook — not a sketch. Nothing in
`src/labs` is exported from the barrel, appears in component-meta.json/llms.txt, or is covered by
the stable CSS contracts (`wk-labs-*` prefixes are reserved for it). The repo's hygiene tests
(story-arg contracts, jsdom smoke renders, typecheck) **do** apply to labs — labs code is
expected to be clean, just not committed to an API.

**Rules.** 1) A lab starts from named sources with provenance recorded here. 2) Every behaviour
is verified live (headless Chromium probes) and the results table lands in this file. 3) Issues
found in the lab session are triaged here — fixed in the lab, or recorded as promotion work.
4) Promotion into a stable component requires: the live results table + triaged issues + an a11y
parity checklist against the stable component + a naming review (the stable vocabulary, e.g.
`glassCurvature`/`glassBubble`, not the source's names) + the state-styles audit (hover/pressed
correspondence) passing on the renamed classes.

---

## Lab 1 — the liquid-glass switch studies (`src/labs/labs-switch`)

**Sources.**
- **Glisse** `Switch` (github.com/0kzh/glisse, `src/switch.tsx`, MIT) — the reference for the
  *draggable lens thumb*. Read from source: thumb idles at scale 0.65 with a white face; press
  lifts it (→ 0.9, the face fades to 0.15) so the thumb becomes a clear lens over the track; the
  thumb follows the finger with a rubber band past the ends (overshoot ÷ 22); the fill colour
  flips at the drag's MIDPOINT (before release); release commits by majority (value > 0.5); a tap
  toggles only within ±24 px of the track; a quick vertical swipe is a scroll intent (the gesture
  cancels, the click is suppressed); springs position ≈ 1000/80, lift ≈ 2000/80; a first-press
  pre-warm ("rehearsal") lifts a hidden copy so the first real press is not janky.
- **ui-layouts** `GlassSwitch` (ui-layouts.com/r/liquid-glass-controls.json) — the reference for
  the *compact thumb that expands into glass* and the *green enabled track*: 128 × 68 control,
  52 px thumb at 0.7 that expands (scale 1, spring 490/30) while pressed or during the 0.28 s
  travel window after the value flips; track fill `#30ba72` when enabled; reduced motion does
  neither.

**The lab component.** `WLabsSwitch` (`mode: 'lens' | 'expand'`) implements both studies on the
KIT's engine: the thumb-lens is the stable switch's pressed-bubble WGlass material
(`surface="convex-circle" edge="magnify"`), the springs are the kit's `SpringSimulation` painted
straight to styles, the gesture is Glisse's verbatim (scaled-pointer math, slop, majority rule,
±24 px tap zone, vertical-swipe cancel, click suppression). ui-layouts' WebGL Snell-law shader
and Glisse's SVG-filter optic lens are deliberately NOT ported — the lab question is whether the
kit engine carries the *behaviours* without that machinery.

**Live results (headless Chromium, 2026-12-06).**

| Probe | lens mode | expand mode |
| --- | --- | --- |
| rest | scale 0.65, face 1, lens 0, fill 0 | grow 0.7, fill 0 |
| pressed | scale 0.9, face 0.15, lens 1 | grow 1 (`data-expanded`), fill 0 |
| drag 40 % | tx 40 (follows the finger) | — |
| drag 70 % | tx 70, **fill 1 — flipped before release** | — |
| drag +200 px past the end | tx 104.5 = exactly 1 + 1/22 (the rubber band) | — |
| release (majority) | tx 100, scale 0.65, face 1, `aria-checked=true` | — |
| release mid-flight | — | grow 1, fill 0.87 fading in, tx 51.7, `data-traveling` |
| settled ON | — | grow 0.7, fill 1 (`rgb(48,186,114)` — the green), tx 60 |
| tap | toggles | toggles |
| reduced motion | (springs jump) | grow pinned 0.7 under emulation; `traveling` stays false under `reducedMotion:'always'` |

jsdom suite: 7 tests (a11y wiring, majority rule, under-halfway release, vertical-swipe cancel,
disabled, expand press/expand+green, reduced-motion contract) — all green; the stories smoke-render
in jsdom through the repo's story auditor, which also correctly demanded the model prop name
(`modelValue`, not `checked`) in the lab's own stories.

**Revision 2 — the look corrected (user review: "not similar with Glisse — Glisse is exactly
iOS 26/27").** The first build was behaviour-faithful but visually wrong: a 40px thumb on a flat
opaque 132×32 track. Glisse's `src/styles.css` was then read as the spec and reimplemented
verbatim: 62×26 displayed (drawn 160×67 at 26/67), 38×14 translucent track pill
(rgb(235 235 245/0.3) light / rgb(59 59 66/0.3) dark), thumb drawn 146×92 shown at 0.65
(≈ 37×23, overhanging the track) lifting to 0.9 (≈ 51×32 — taller than the switch), the lift
drives the thumb's own frosting (`--_lift`: blur 2px → 0.5px, brightness 1.15 → 1, saturate 1.5)
plus Glisse's inset-shadow stack and the `0 6px 24px` drop, iOS greens #30d158/#34c759,
`touch-action: pan-y`, hit area extended (−9px/−8px), disabled 0.35. The kit's WGlass lens rides
in the thumb at the `switchBubbleOptics('outset', 32, 14)` bezel. Live re-verified: rest/lifted
materials computed exactly (blur 2→0.5, face 1→0.15, --_lift 0→1), travel 22.47px (57.9×26/67),
rubber band 1+1/22, and the screenshots now read as the reference (white capsule knob at rest;
the lifted lens shows the green fill THROUGH the glass, bent at the rim). Found and fixed during
the revision: the face/lens radius inherited nothing outside expand mode (the knob rendered
square in the first v2 screenshot — a bug the DOM probes missed and only the pixel check caught).

**Revision 3 — native iOS 27 geometry + real refraction (user review: "not enough width, and
the drag glass has no iOS 27 reflex — just flat glass").** Two root causes were found and fixed,
plus the geometry re-based on the NATIVE UISwitch (three converging sources: the
liquid_glass_widgets CHANGELOG's calibrated 63×28 default, the Blotch #140 iOS 27 Simulator
measurements 63×28 / 37×24 / pressed lens 58×38 growing 1.6×, appetiteui's Figma system file's
64×28 variables — Glisse's 62×26 shell draws its TRACK far smaller than the native glass
capsule, which was the missing width):
1. **Flat glass, cause #1 — the backdrop-root blunder.** Rev 2 copied Glisse's
   `backdrop-filter` onto the thumb itself. A filtered ancestor is a BACKDROP ROOT: the WGlass
   lens inside it could only see the thumb's own empty content, never the track or the fill.
   The native mechanism avoids this and is now the lab's too: the lens is always there UNDER
   the solid thumb (laid out at its full 58×38, inset −7px/−10.5px, scaled from 37/58 up to 1
   as the lift rises), and pressing fades the thumb INTO the lens (face 1 → 0; the thumb keeps
   its 37×24 capsule and carries NO filter of its own). The lens layer's WGlass now fills its
   box (`position: absolute; inset: 0` — without it the engine's RO reads 0×0 and never builds
   the maps; flat glass, cause #2, the same reason the convex bubble's surface/edge numbers
   never triggered real refraction in rev 2/3: **layered displacement maps only build when a
   `material` is set** — the lens now carries `{ preset: 'clear', curvature: 'convex',
   thickness: 'thin', frost: 'none' }`, the kit's own "backdrop shows through, lensed and
   faintly split at the rim" material, at the `switchBubbleOptics('outset', 38, 28)` bezel 17).
2. **Verified live**: `wk-glass--refraction wk-glass--layered` mount on press; the edge frame
   screenshot shows the fill's edge bent through the rim and the red/blue dispersion split
   where the glass crosses the track boundary — the iOS 27 reflex. Travel = 22 px
   (63 − 37 − 2×2), the colour flips at the drag midpoint, the rubber band keeps Glisse's
   stiffness, reduced motion/transparency contracts unchanged.

**Revision 4 — the measured iOS 27 values (user review: "search the web and use exactly the
style of the iOS 27 switch").** Every remaining invented constant was replaced by
simulator-measured ones, cross-checked across three independent implementations that each
measured the native UISwitch on the iOS 27 runtime:
- **OFF track** = iOS **tertiaryLabel**: `rgb(60 60 67 / 0.3)` light / `rgb(235 235 245 / 0.3)`
  dark (ITMO DS-IOS-02's XCTest: "the off track resolves to exactly that colour"; composites to
  #C5C5C7 / #5A5A5E over the settings background) — rev 3's grey family was wrong.
- **Thumb shadows** = the simulator-calibrated pair (liquid_glass_widgets #452): **`0 3px 8px`
  @ 15% + `0 3px 1px` @ 6%** on a solid opaque white capsule — Glisse's inset stack is gone.
- **Lens** = **1.6× the thumb → 59.2×38.4** (Blotch #140's measured 1.6×; flutter-settings-ui's
  59.33×39.67), overflowing the 28px track.
- **Optics** = paraxial: refractive index ≈ 1.04, blur 0 (liquid_glass_widgets' calibrated drag
  lens `refractiveIndex: 1.04, blur: 0.0`) — the kit's 'clear' material computes
  `1 + 0.05 × 0.65 ≈ 1.033` zoom, the same neighbourhood; frost stays 'none' (0.5px base).
- **Bevel** = Apple's rim is a fraction of the short side (ui-layouts: 0.16 × 38 ≈ 6; Glisse's
  dome: 6) — rev 3 used the stable switch's `switchBubbleOptics` bezel 17, which on a 38px-tall
  lens smeared a huge dark band (overdriven rim, caught in the pixel check); now **7px +
  feather 0.6**, matching the tabs' dome.
- **Disabled** = the native **0.5** dimming (CupertinoSwitch / flutter-settings-ui), not 0.35.
- Verified live: rest shadows exactly the calibrated pair, lens 1.6× mounted layered, the edge
  frame reads as the native mid-drag (slim bright rim, the fill's edge bent through the glass,
  the track boundary refracting dark at the rim).

**Revision 5 — the state shadow that leaked through the glass (user review: "after starting
the drag I can see a shadow on the liquid glass — the shadow for the state of the switch before
the drag").** The calibrated thumb shadows sat on the thumb BOX, which persists through the
drag (only the face fades) — through the translucent lens the resting state's shadow showed as
a dark band under the glass for the whole gesture. Fix: the shadows moved to the FACE, which
fades into the lens with the lift, so the state's shadow hands off with the thumb exactly as
iOS's does; the lens keeps only its own soft WGlass drop. Verified live: mid-lift the face (and
its shadow) is at ~0.007 opacity and the mid-drag frame shows no state shadow under the glass;
at rest the white thumb reads identically (the face is opaque and carries the pair).

**Issues found in the lab session (triage).**
1. `data-expanded` stays SET under reduced motion while the CSS pins the compact scale — state
   truth vs. paint mismatch. Harmless (the pin holds), but a promotion must gate the attribute on
   `!reduced`.
2. RESOLVED in revision 3: the lens is the kit's layered 'clear' material (bezel 17) and the
   refraction is visible — the bent fill edge and the dispersion split at the rim. A promotion
   should still expose a strength knob (bend/dispersion) for tuning against the native lens.
3. Two different fill semantics collided on purpose: Glisse colours the fill by VALUE (flips at
   the midpoint), ui-layouts by ENABLED state (green when on). A promotion must pick one (or make
   it a prop); the stable switch's ON track is value-coloured — value semantics likely wins, the
   green becomes a demo/seed choice.
4. Keyboard: Space/Enter toggles (native click), but lens mode has no pressed-lift on keyboard
   and no rehearsal pre-warm. Glisse's rehearsal exists to hide first-press filter-build jank;
   the kit's WGlass build throttle (50 ms) may already cover it — verify before porting.
5. The labs drag is LTR-only; the stable switch mirrors via `getComputedStyle(el).direction`.
   Promotion work, not a lab concern (the sources have no RTL).

**Promotion checklist (into `WSwitch`, only after sign-off).** Prop naming in the stable
vocabulary (candidate: `glassThumb: 'dome' | 'lens' | 'compact'`, reusing the existing
`glassCurvature` machinery for the pressed bubble); reconcile with the stable switch's existing
drag logic (it commits at release-by-position — add the midpoint flip, rubber band, majority rule
and swipe-cancel as gesture deltas, not a fork); a11y parity (aria-disabled, readonly, loading,
indeterminate, icons slot, haptics, RTL mirroring, vertical orientation — none of which the labs
component has); reduced-motion unification with the stable paths; rename `wk-labs-switch__*` →
`wk-switch__*` under the state-styles audit; the meta/llms regeneration; and a fresh dark +
forced-colors + axe pass on the promoted classes.

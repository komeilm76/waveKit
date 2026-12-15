# 11 · Apple — Liquid Glass (iOS 26 → iOS 27)

- **Sources:** HIG "Liquid Glass"; WWDC 2025 (introduction) and WWDC 2026 "Platforms State of the Union" (developer.apple.com/videos/play/wwdc2026/102); iOS 27 release notes as reported (Wikipedia's Liquid Glass article, techtimes WWDC26 coverage, iOS 27 developer notes), re-read 2026-12.
- **Type:** Platform design language (the primary spec the Liquid Glass kit implements).

## The material (iOS 26)

| Property | What Apple does | WaveKit answer |
|---|---|---|
| Optics | Lensing (bending/focusing background content), **not** blur-diffusion; highlights track device motion (CoreMotion) | SVG displacement maps from the bezel height field ([06-kube](./06-kube-liquid-glass.md)); specular rim light |
| APIs | SwiftUI `.glassEffect()` + `GlassEffectContainer` (blends overlapping shapes, consistent lighting, morphing); UIKit `UIGlassEffect` in `UIVisualEffectView` | The shared `WGlass` engine + one layer per component; the glass nav trio's fixed-panel/floating-lens split mirrors the container's compositing model |
| Shape | Tools and toolbars float as **bubbles** that appear/disappear by context (Music's tab bar shrinks on scroll) | The nav bar's hide-on-scroll, the rail's bubble lens, FAB as a floating bubble |
| Legibility | Adaptive light/dark appearance for content on the material | `tint: light | dark | none` + white-primed faces on dark glass |

## iOS 27 (WWDC 2026) — the refinement year

| Change | Consequence for the kit |
|---|---|
| Glass **diffuses complex content** more effectively (readability tuning) | Frost presets are tuned against busy wallpapers, not flat ones — test glass over photos (the ember wallpaper probes) |
| **Darkened edge + brighter specular** for depth/separation | Confirms the kit's rim model: a darker edge band plus a brighter 1–2 px hairline (bezel light) — keep both, tune together |
| **System transparency slider**: ultra-clear → fully-tinted (a spectrum, not the old binary Reduce Transparency) | The kit's appearance axis must be a **spectrum**: presets (`clear`, `frost`) + `tint`/wash + `prefers-reduced-transparency` fallback. A user-facing graduated control is a kit-level setting, not per-component hacks |
| **No opt-out**: the Info.plist escape hatch is removed; recompiling adopts the design | Kits that ship a Material kit keep both looks — the separation is architectural (two kits), not a flag bolted onto one |
| **Sidebars expand to the edges** on Mac/iPad; scroll-under floating bars get a uniform toolbar for legibility | The drawer/rail should model edge-expansion and scroll-under chrome (the bar's hide-on-scroll; a scroll-under tint) |
| Icons render sharper, multi-layer glass icons (Icon Composer layers, selective refraction) | Icon slots stay raw SVG; glass components must not blur their own content's rim (the lens's 1:1 drawn-size rule) |
| Resizable apps (large iPad displays, iPhone Mirroring): layout must respond to live size changes | Glass components must survive continuous resizes — the reduced mid-stream rebuild path + settle build (§38) is the direct answer |

## What iOS 27 validates in the existing implementation
1. Convex-favoured profiles (only the Switch dish departs) — our default `curvature: 'convex'`.
2. Two-glass structure (fixed surface + floating lens) — the tabs/nav model.
3. A graduated transparency axis — our `frost`/`tint` presets; expose it as one setting.
4. Reduced-motion / reduced-transparency / increased-contrast adaptation — already pinned per component.

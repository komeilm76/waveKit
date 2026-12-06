# 05 · Material Design 3 (Expressive)

- **URL:** https://m3.material.io
- **Type:** Design system specification (Google)
- **Studied:** 2026-12 — focus on the *Expressive* update and the motion system

## Main ideas
| Topic | Detail |
|---|---|
| **Dynamic colour** | Palettes are generated from a seed or source colour. Roles (`primary`, `on-primary`, `primary-container`, `surface-container-*`…) map to tones. |
| **Typography** | Google Sans Flex (variable font); display, headline, title, body and label scales |
| **Shape** | A 35-shape library with **shape morphing** (a shape animates into another on interaction) |
| **New components** | Toolbars, split button, shape-shifting button groups, **wavy progress indicators** |
| **Window size classes** | compact below 600, medium 600–839, expanded 840–1199, large 1200–1599, xlarge 1600 and up |

## Motion system: springs (most important for WaveKit)
M3 Expressive replaced duration and easing with **springs**, defined by:
- **Stiffness**: how fast.
- **Damping ratio**: 1 means no bounce; below 1 bounces.
- **Initial velocity**: inherited from gestures.

There are two **schemes**:
- **Expressive**: bouncy; for hero moments and most UI.
- **Standard**: calmer; for utilitarian products.

Tokens follow the pattern `md.sys.motion.spring.{fast|default|slow}.{spatial|effects}`.

| Speed | Use |
|---|---|
| fast | Small components (switch thumb, checkbox, button press) |
| default | Partial-screen changes (menus, sheets, cards) |
| slow | Full-screen transitions |

| Type | Animates | Overshoot |
|---|---|---|
| **spatial** | position, size, rotation, corner radius | allowed (bounce) |
| **effects** | colour, opacity | **never** (critically damped) |

Values vary by device class. There is **no official web library**, so this is a gap WaveKit fills.

### WaveKit's adopted values (ζ = damping ratio, k = stiffness)
| Token | Expressive | Standard |
|---|---|---|
| fast-spatial | ζ 0.6, k 800 | ζ 0.9, k 1400 |
| default-spatial | ζ 0.8, k 380 | ζ 0.9, k 700 |
| slow-spatial | ζ 0.8, k 200 | ζ 0.9, k 300 |
| fast-effects | ζ 1, k 3800 | same |
| default-effects | ζ 1, k 1600 | same |
| slow-effects | ζ 1, k 800 | same |

Resulting settle times for spatial springs: Expressive 483, 487 and 654 ms; Standard 271, 362 and 496 ms (fast, default, slow).

## Key takeaway
M3 Expressive gives us the **vocabulary** (springs, shape morph, roles, size classes). WaveKit is the **first web implementation** that compiles these springs to CSS `linear()`, with no JavaScript per frame.

# 02 · Ant Design

- **URL:** https://ant.design
- **Type:** React enterprise design system (+ Ant Design Pro, charts, mobile)
- **Studied:** 2026-12

## What it is
An enterprise-grade React design system from Ant Group. **v6** at the time of study, marketed as **"AI friendly"**. In 2026-05 they shipped **Pro V6 and a CLI** aimed at code agents. It uses CSS-in-JS with a token system.

## Design values
Ant Design states four values, and they are worth adopting as a design-review checklist:
1. **Certainty**: consistent and predictable; reduce the user's cognitive load.
2. **Meaningfulness**: every element serves the user's goal.
3. **Growth**: the product grows with its users; discoverability.
4. **Naturalness**: interactions feel natural and match the user's mental model.

## Strengths
| Area | Detail | WaveKit lesson |
|---|---|---|
| Algorithmic theming | Seed tokens → derived map tokens → component tokens; a theme editor; presets (Glass, Cartoon, shadcn-like…) | Our seeds → OKLCH palettes → roles pipeline follows the same idea; add **presets** plus a visual theme editor (roadmap) |
| Enterprise components | DatePicker, Tour, Splitter, Masonry, QRCode, rich Table/Form | Long-term roadmap items, ranked by demand |
| AI/agent friendliness | Machine-readable docs, CLI | Ship typed APIs, an `llms.txt` and a CLI/MCP later. Storybook 11 already exposes component manifests. |
| Ports | Community ports to Vue and Angular | Demand exists, but ports lag behind. WaveKit should be **first-party multi-framework**. |

## Weaknesses
| Weakness | WaveKit answer |
|---|---|
| Dense, desktop-first layouts; touch is secondary | Touch-first targets (48 px), adaptive components (dialog → sheet) |
| React-first; ports are unofficial | First-party adapters on a shared core |
| CSS-in-JS runtime | CSS variables |
| Motion is functional, not delightful | Spring motion system |

## Key takeaway
Copy the **token pipeline, the presets and the agent-friendliness**. Beat it on **touch, motion and official multi-framework support**.

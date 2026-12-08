# @wavekit/react

React 19 adapter for [WaveKit](../../README.md): motion-first, touch-native, accessible components.

- **Same DOM as `@wavekit/vue`.** A parity suite renders every component in both frameworks and compares the normalised DOM.
- **Same CSS, byte-for-byte**, from `@wavekit/core`: spring motion compiled to CSS `linear()`, OKLCH theming, liquid glass.
- **SSR-safe** (Next.js, Remix). Portals mount after hydration, and media queries use `useSyncExternalStore`.
- **StrictMode-safe** transitions.

```bash
npm i @wavekit/react
```

```tsx
import { useState } from 'react'
import { WThemeProvider, WSwitch, WSlider } from '@wavekit/react'
import '@wavekit/react/styles.css'

export function Settings() {
  const [volume, setVolume] = useState(40)
  return (
    <WThemeProvider preset="wave" theme="auto">
      <WSwitch label="Wi-Fi" defaultChecked />
      <WSlider label="Volume" value={volume} onValueChange={setVolume} />
    </WThemeProvider>
  )
}
```

## Components (21)
WThemeProvider, WButton, WSpinner, WAspectRatio, WSwitch, WCheckbox, WRadio, WRadioGroup, WTextField,
WSlider, WTabs, WTooltip, WDialog, WCard, WGlass, WTransition, WDivider, WBadge, WAvatar, WProgress, WChip.

Hooks: `useWaveKit`, `useMediaQuery`, `useReducedMotion`, `useColorMode`, `useWindowSizeClass`,
`usePointerModality`, `useRipple`, `useTilt`, `useThemeScope`.

Building blocks: `CssTransition` / `SwitchTransition` (Vue's transition class protocol), `Portal`, `cx`.

## Vue → React API mapping
| Vue | React |
|---|---|
| `v-model` | `value` + `onValueChange` (`checked`, `selected`, `open` …) and `default*` for uncontrolled use |
| default slot | `children` |
| named slot | prop with the same name (`leading`, `actions`, `media` …); scoped slots are functions |
| `panel-<value>` slots | `panels={{ value: node }}` or `children={(item) => …}` |
| events (`@close`) | callbacks (`onClose(reason)`) |
| fallthrough attrs | spread onto the same element; `className`/`style` are merged and handlers chained |

More detail is in [React adapter & parity](../../docs/Knowledge/react-adapter-and-parity.md).

## Development
```bash
npx vitest run --project react     # behaviour, StrictMode and SSR tests
npx vitest run --project parity    # Vue ≡ React DOM
npm run storybook -w @wavekit/react   # http://localhost:6007
```

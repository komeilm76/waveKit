/**
 * The component contracts every adapter must satisfy. Each case is rendered by Vue and by React and
 * the normalised DOM must be identical, so both adapters share one stylesheet and one a11y contract.
 * Add a case here and every adapter is checked.
 */
import * as R from '../../packages/react/src/index.ts'
import * as V from '../../packages/vue/src/index.ts'
import type { Contract, El, Pair } from './harness.ts'

const icon: El = ['svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, [['path', { d: 'M12 2 2 22h20Z' }]]]
const Radio: Pair = { vue: V.WRadio, react: R.WRadio }
const click = (sel: string) => (root: HTMLElement) => (document.body.querySelector(sel) ?? root.querySelector(sel))!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
const key = (sel: string, k: string) => (root: HTMLElement) => root.querySelector(sel)!.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }))
/** Vue's attribute fallthrough ↔ React's `...rest`: both must land on the same element. */
const passthrough = { class: 'mine', 'data-testid': 'x', 'aria-describedby': 'hint', style: { marginTop: '4px' } }
const tabs = [
  { value: 'a', label: 'Alpha' },
  { value: 'b', label: 'Beta', badge: 3 },
  { value: 'c', label: 'Gamma', disabled: true },
  { value: 'd', label: 'Delta' },
]

export const contracts: Contract[] = [
  {
    name: 'WButton',
    vue: V.WButton,
    react: R.WButton,
    cases: [
      { name: 'default', slots: { default: 'Save' } },
      { name: 'variants and sizes', props: { variant: 'tonal', color: 'tertiary', size: 'lg', shape: 'square', block: true }, slots: { default: 'Go' } },
      { name: 'icon only', props: { icon: true, 'aria-label': 'Add' }, slots: { leading: icon } },
      { name: 'leading and trailing', slots: { leading: icon, default: 'Next', trailing: icon } },
      { name: 'disabled', props: { disabled: true }, slots: { default: 'Nope' } },
      { name: 'loading', props: { loading: true, loadingLabel: 'Saving' }, slots: { default: 'Save' } },
      { name: 'link', props: { href: '/docs', variant: 'text' }, slots: { default: 'Docs' } },
      { name: 'disabled link', props: { href: '/docs', disabled: true }, slots: { default: 'Docs' } },
      { name: 'custom element', props: { as: 'div' }, slots: { default: 'Div' } },
      { name: 'submit with attrs', props: { type: 'submit', 'data-testid': 'go', class: 'mine' }, slots: { default: 'Send' } },
      { name: 'filled glass (tinted)', props: { glass: true }, slots: { default: 'Done' } },
      { name: 'outlined, dark glass, large', props: { variant: 'outlined', glass: 'dark', size: 'lg' }, slots: { default: 'Share' } },
      { name: 'text button with its own glass', props: { variant: 'text', glass: true }, slots: { default: 'More' } },
    ],
  },
  {
    name: 'WSpinner',
    vue: V.WSpinner,
    react: R.WSpinner,
    cases: [{ name: 'decorative' }, { name: 'labelled', props: { label: 'Loading results', size: '3rem', thickness: 4 } }],
  },
  {
    name: 'WAspectRatio',
    vue: V.WAspectRatio,
    react: R.WAspectRatio,
    cases: [
      { name: 'default', slots: { default: ['img', { src: 'a.jpg', alt: 'A' }] } },
      { name: 'ratio string', props: { ratio: '4:3', fit: 'contain', as: 'figure' } },
      { name: 'ratio number', props: { ratio: 1.5 } },
    ],
  },
  {
    name: 'WSwitch',
    vue: V.WSwitch,
    react: R.WSwitch,
    model: { vue: 'modelValue', react: 'checked' },
    cases: [
      { name: 'fallthrough attrs', props: { label: 'A', ...passthrough } },
      { name: 'off', props: { label: 'Wi-Fi' } },
      { name: 'on with icons', model: true, props: { label: 'Wi-Fi', icons: true, size: 'sm', labelPosition: 'start' } },
      { name: 'disabled with name', model: true, props: { label: 'Locked', disabled: true, name: 'lock', id: 'sw' } },
      { name: 'toggles on click', props: { label: 'Wi-Fi', icons: true }, act: click('[role="switch"]') },
      { name: 'glass bubble', model: true, props: { label: 'Wi-Fi', glass: true } },
      { name: 'dark glass, small', props: { label: 'Wi-Fi', glass: 'dark', size: 'sm' } },
    ],
  },
  {
    name: 'WCheckbox',
    vue: V.WCheckbox,
    react: R.WCheckbox,
    model: { vue: 'modelValue', react: 'checked' },
    cases: [
      { name: 'unchecked', props: { label: 'Accept' } },
      { name: 'checked', model: true, props: { label: 'Accept', name: 'tos', required: true } },
      { name: 'indeterminate', props: { label: 'All', indeterminate: true } },
      { name: 'error and disabled', props: { label: 'Broken', error: true, disabled: true } },
      { name: 'group array', model: ['a', 'b'], props: { label: 'B', value: 'b' } },
      { name: 'attrs reach the input', props: { label: 'X', 'aria-describedby': 'hint', class: 'outer' } },
      { name: 'checks on click', props: { label: 'Accept' }, act: click('input') },
    ],
  },
  {
    name: 'WRadio',
    vue: V.WRadio,
    react: R.WRadio,
    model: { vue: 'modelValue', react: 'checked' },
    cases: [
      { name: 'standalone unchecked', props: { value: 'a', label: 'A', name: 'n' } },
      { name: 'standalone checked with description', model: 'a', props: { value: 'a', label: 'A', description: 'First letter' } },
      { name: 'disabled', props: { value: 1, label: 'One', disabled: true } },
    ],
  },
  {
    name: 'WRadioGroup',
    vue: V.WRadioGroup,
    react: R.WRadioGroup,
    model: { vue: 'modelValue', react: 'value' },
    cases: [
      { name: 'fallthrough attrs', props: { label: 'A', ...passthrough }, slots: { default: [Radio, { value: 'x', label: 'X' }] } },
      {
        name: 'group with selection',
        model: 'b',
        props: { label: 'Size', name: 'size', helper: 'Pick one', orientation: 'horizontal' },
        slots: { default: ['div', {}, [[Radio, { value: 'a', label: 'Small' }], [Radio, { value: 'b', label: 'Large' }]]] },
      },
      { name: 'error, disabled and required', props: { label: 'Plan', error: true, disabled: true, required: true, name: 'p' }, slots: { default: [Radio, { value: 'x', label: 'X' }] } },
    ],
  },
  {
    name: 'WTextField',
    vue: V.WTextField,
    react: R.WTextField,
    model: { vue: 'modelValue', react: 'value' },
    cases: [
      { name: 'empty filled', props: { label: 'Name' } },
      { name: 'outlined with value, helper and counter', model: 'Ada', props: { label: 'Name', variant: 'outlined', helper: 'Your full name', counter: true }, vue: { maxlength: 20 }, react: { maxLength: 20 } },
      { name: 'error message', model: 'x', props: { label: 'Email', error: 'Enter a valid email', required: true, type: 'email' } },
      { name: 'password with reveal', model: 'secret', props: { label: 'Password', type: 'password' } },
      { name: 'reveal toggles', model: 'secret', props: { label: 'Password', type: 'password' }, act: click('[aria-pressed]') },
      { name: 'clearable with affixes', model: '42', props: { label: 'Price', clearable: true, prefix: '$', suffix: 'USD' } },
      { name: 'multiline', model: 'Hello', props: { label: 'Bio', multiline: true, rows: 4 } },
      { name: 'date type keeps the label floated over the native mask', props: { label: 'Birthday', type: 'date' } },
      { name: 'glass', model: 'Ada', props: { label: 'Name', glass: true, helper: 'Your full name' } },
      { name: 'outlined + dark glass drops the outline', props: { label: 'Search', variant: 'outlined', glass: 'dark' } },
      { name: 'leading and trailing', props: { label: 'Search', placeholder: 'Type…', id: 'q', name: 'q' }, vue: { autocomplete: 'off' }, react: { autoComplete: 'off' }, slots: { leading: icon, trailing: icon } },
      { name: 'disabled readonly', model: 'locked', props: { label: 'ID', disabled: true }, vue: { readonly: true }, react: { readOnly: true } },
    ],
  },
  {
    name: 'WSlider',
    vue: V.WSlider,
    react: R.WSlider,
    model: { vue: 'modelValue', react: 'value' },
    cases: [
      { name: 'fallthrough attrs', props: { label: 'A', ...passthrough } },
      { name: 'labelled', model: 30, props: { label: 'Volume' } },
      { name: 'stepped with ticks and name', model: 0.5, props: { min: 0, max: 1, step: 0.1, ticks: true, name: 'v', bubble: false } },
      { name: 'formatted value text', model: 20, props: { label: 'Temp', format: (v: number) => `${v} °C` } },
      { name: 'disabled', model: 10, props: { disabled: true } },
      { name: 'keyboard End', props: { label: 'Volume' }, act: key('[role="slider"]', 'End') },
      { name: 'glass lens', model: 40, props: { label: 'Volume', glass: true } },
      { name: 'dark glass', model: 40, props: { label: 'Volume', glass: 'dark' } },
    ],
  },
  {
    name: 'WTabs',
    vue: V.WTabs,
    react: R.WTabs,
    model: { vue: 'modelValue', react: 'value' },
    cases: [
      { name: 'fallthrough attrs', props: { items: tabs, ...passthrough } },
      { name: 'first enabled selected by default', props: { items: tabs, label: 'Sections' } },
      { name: 'controlled with panel', model: 'b', props: { items: tabs, variant: 'secondary', align: 'stretch' }, vueSlots: { 'panel-b': 'Beta panel' }, react: { panels: { b: 'Beta panel' } } },
      { name: 'arrow key moves selection', props: { items: tabs }, act: key('[role="tab"]', 'ArrowRight') },
      { name: 'End skips disabled from the end', props: { items: tabs }, act: key('[role="tab"]', 'End') },
    ],
  },
  {
    name: 'WCard',
    vue: V.WCard,
    react: R.WCard,
    cases: [
      { name: 'fallthrough attrs', props: { interactive: true, ...passthrough }, slots: { default: 'A' } },
      { name: 'static with all regions', slots: { media: ['img', { src: 'p.jpg', alt: '' }], header: 'Title', default: 'Body', actions: ['button', {}, ['Act']] } },
      { name: 'interactive outlined', props: { interactive: true, variant: 'outlined', padding: 'lg' }, slots: { default: 'Tap me' } },
      { name: 'link with tilt', props: { href: '/x', tilt: true, mediaRatio: '1:1' }, slots: { media: ['img', { src: 'p.jpg', alt: '' }] } },
      { name: 'glass without glare', props: { variant: 'glass', tilt: true, glare: false, as: 'article' }, slots: { default: 'Glass' } },
      { name: 'outlined + dark glass prop', props: { variant: 'outlined', glass: 'dark' }, slots: { default: 'Glass' } },
      { name: 'glass material preset', props: { glass: true, glassMaterial: 'frosted' }, slots: { default: 'Frosted' } },
      { name: 'glass material settings', props: { glass: 'dark', interactive: true, glassMaterial: { preset: 'crystal', curvature: 'concave', finish: 'satin' } }, slots: { default: 'Concave' } },
      { name: 'clickable with actions uses an overlay', props: { interactive: true }, slots: { header: 'Title', default: 'Body', actions: ['button', {}, ['Act']] } },
      { name: 'link with actions: overlay link named by the body', props: { href: '/x' }, slots: { default: 'Body', actions: ['button', {}, ['Act']] } },
      { name: 'disabled interactive', props: { interactive: true, disabled: true, tilt: true }, slots: { default: 'Off' } },
      { name: 'disabled link', props: { href: '/x', disabled: true }, slots: { default: 'Off' } },
      { name: 'disabled overlay button', props: { interactive: true, disabled: true, variant: 'outlined' }, slots: { header: 'T', actions: ['button', {}, ['Act']] } },
      { name: 'disabled overlay link', props: { href: '/x', disabled: true }, slots: { header: 'T', actions: ['button', {}, ['Act']] } },
      { name: 'disabled static', props: { disabled: true, variant: 'filled' }, slots: { default: 'Off' } },
    ],
  },
  {
    name: 'WGlass',
    vue: V.WGlass,
    react: R.WGlass,
    cases: [
      { name: 'fallthrough attrs', props: passthrough, slots: { default: 'A' } },
      { name: 'default', slots: { default: 'Content' } },
      { name: 'custom geometry', props: { radius: 40, blur: 6, specular: 0.8, tint: 'dark', as: 'section', fallback: true }, slots: { default: 'Dark' } },
      { name: 'phrasing layer, auto radius', props: { as: 'span', radius: 'auto' }, slots: { default: 'Layer' } },
      { name: 'edge controls', props: { minScale: 0.5, dispersion: 0.3, feather: 2, tint: 'none' }, slots: { default: 'Edge' } },
      { name: 'material preset', props: { material: 'satin' }, slots: { default: 'Satin' } },
      { name: 'material settings, energized', props: { material: { finish: 'matte', curvature: 'flat', thickness: 'thick', clarity: 'dense' }, energized: true }, slots: { default: 'Matte' } },
    ],
  },
  {
    name: 'WDivider',
    vue: V.WDivider,
    react: R.WDivider,
    cases: [
      { name: 'fallthrough attrs', props: { label: 'or', ...passthrough } },
      { name: 'rule' },
      { name: 'labelled', props: { label: 'or', inset: 'middle' } },
      { name: 'slot label', slots: { default: 'or' } },
      { name: 'vertical', props: { vertical: true } },
      { name: 'decorative vertical', props: { vertical: true, decorative: true, inset: 'start' } },
    ],
  },
  {
    name: 'WBadge',
    vue: V.WBadge,
    react: R.WBadge,
    cases: [
      { name: 'fallthrough attrs', props: { content: 2, ...passthrough } },
      { name: 'count', props: { content: 5 }, slots: { default: icon } },
      { name: 'capped with label', props: { content: 120, label: '120 unread', color: 'primary' }, slots: { default: icon } },
      { name: 'dot', props: { dot: true }, slots: { default: icon } },
      { name: 'zero hidden', props: { content: 0 } },
      { name: 'zero shown inline', props: { content: 0, showZero: true, inline: true }, slots: { default: 'Inbox' } },
      { name: 'string content hidden', props: { content: 'new', hidden: true } },
    ],
  },
  {
    name: 'WAvatar',
    vue: V.WAvatar,
    react: R.WAvatar,
    cases: [
      { name: 'fallthrough attrs', props: { name: 'Ada', ...passthrough } },
      { name: 'initials', props: { name: 'Ada Lovelace' } },
      { name: 'image with status', props: { src: 'a.jpg', name: 'Ada', status: 'online', size: 'lg', shape: 'rounded' } },
      { name: 'icon fallback, numeric size', props: { size: 72 } },
      { name: 'neutral with alt', props: { name: 'Grace Hopper', alt: 'Admiral', neutral: true, shape: 'square' } },
      { name: 'custom fallback', props: { name: 'X' }, slots: { default: icon } },
    ],
  },
  {
    name: 'WProgress',
    vue: V.WProgress,
    react: R.WProgress,
    cases: [
      { name: 'fallthrough attrs (linear)', props: { value: 10, ...passthrough } },
      { name: 'fallthrough attrs (circular)', props: { type: 'circular', value: 10, ...passthrough } },
      { name: 'linear determinate', props: { value: 40, label: 'Upload' } },
      { name: 'linear indeterminate', props: { label: 'Loading' } },
      { name: 'linear wavy no stop', props: { value: 70, wavy: true, hideStop: true, thickness: 6 } },
      { name: 'circular determinate', props: { type: 'circular', value: 25, size: 56 } },
      { name: 'circular wavy indeterminate', props: { type: 'circular', wavy: true, indeterminate: true } },
    ],
  },
  {
    name: 'WChip',
    vue: V.WChip,
    react: R.WChip,
    model: { vue: 'selected', react: 'selected' },
    cases: [
      { name: 'fallthrough attrs', props: { label: 'A', ...passthrough } },
      { name: 'assist with leading', props: { label: 'Add to calendar' }, slots: { leading: icon } },
      { name: 'filter selected', model: true, props: { variant: 'filter', label: 'Vegan' } },
      { name: 'filter toggles', props: { variant: 'filter', label: 'Vegan' }, act: click('.wk-chip__action') },
      { name: 'input with remove', props: { variant: 'input', label: 'ada@example.com' } },
      { name: 'suggestion link elevated', props: { variant: 'suggestion', label: 'Docs', href: '/docs', elevated: true } },
      { name: 'disabled link', props: { label: 'Off', href: '/x', disabled: true } },
      { name: 'trailing', props: { label: 'Sort' }, slots: { trailing: icon } },
    ],
  },
  {
    name: 'WThemeProvider',
    vue: V.WThemeProvider,
    react: R.WThemeProvider,
    cases: [
      { name: 'auto', slots: { default: 'App' } },
      { name: 'dark standard reduced', props: { theme: 'dark', motion: 'standard', reducedMotion: 'always' }, slots: { default: 'App' } },
      { name: 'preset with overrides', props: { preset: 'sunset', roundness: 0.5, theme: 'light', app: false, as: 'section' }, slots: { default: 'Promo' } },
      { name: 'seeds and fonts', props: { seeds: { primary: '#0e7490' }, fonts: { sans: 'Inter, sans-serif' }, dir: 'rtl' }, slots: { default: 'Hi' } },
    ],
  },
  {
    name: 'WTooltip',
    vue: V.WTooltip,
    react: R.WTooltip,
    cases: [
      { name: 'trigger is described by the tip', props: { text: 'Copy link' }, slots: { default: ['button', { type: 'button' }, ['Copy']] } },
      { name: 'hidden tip', props: { text: 'Copy link', placement: 'bottom' }, slots: { default: ['button', {}, ['Copy']] }, root: '[role="tooltip"]' },
    ],
  },
  {
    name: 'WDialog',
    vue: V.WDialog,
    react: R.WDialog,
    model: { vue: 'open', react: 'open' },
    cases: [
      { name: 'closed renders nothing', model: false, props: { title: 'Hi' } },
      { name: 'open sheet (phone)', model: true, props: { title: 'Delete file?', description: 'This cannot be undone.' }, slots: { default: 'Body', actions: ['button', {}, ['OK']] }, root: '.wk-dialog' },
      { name: 'open centred, glass, no close', model: true, props: { title: 'Hello', sheet: 'never', glass: true, hideClose: true, size: 'lg', 'aria-label': 'Greeting' }, root: '.wk-dialog' },
      { name: 'open, dark glass', model: true, props: { title: 'Hello', sheet: 'never', glass: 'dark', hideClose: true }, root: '.wk-dialog' },
    ],
  },
]

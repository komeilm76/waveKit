# Vue API review: props, slots, emits and exposed members (December 2026)

A pass over every Vue component's public surface: props, slots, emits, `defineExpose` and the attributes
that fall through. The goal was consistency. A field should behave the same whether it is a text field,
a radio group or a file upload, and the same event should mean the same thing on every overlay.

**Method.** `component-meta.json` (`npm run meta` in `packages/vue`) was the inventory. Scripts checked
it for declared-but-unused props, emits without types and missing `defineSlots`. Two throw-away probes
then mounted every component:
- An **attribute probe** passed `class`, `style`, `id`, `data-*` and `aria-describedby`, and recorded
  where each one landed.
- A **form probe** bound every field the way `useForm` does (`name`, `error`, `onBlur`). It checked
  focus, the number of `blur` events, whether the error was shown, whether `error` leaked into the DOM
  as an attribute, and whether the value was submitted.

The probes were then turned into `packages/vue/test/components/api-review.test.ts`, which has 49 tests.

## What was wrong

| Area | Finding | Fix |
| --- | --- | --- |
| **describedby** | WTextField, WRadio, WCombobox, WDatePicker, WTimePicker and WRangeSlider *replaced* a user's `aria-describedby` with their own supporting-text id. | New `utils/ids.ts` `joinIds()` merges the user's ids with the component's (de-duplicated, `undefined` when empty). |
| **Attribute routing** | WCombobox ignored a user `id` (its label kept pointing at the generated id). WDateRangePicker sent attrs nowhere useful. WScrollField and WGlassSlider sent `class`/`style` to the inner input. | The user `id` goes on the input and the label's `for` follows it. Every wrapper now uses `class`/`style` → root and the rest → the control. |
| **`error` on non-text fields** | WCheckbox only accepted a boolean (a string from `useForm` caused a prop warning). WSwitch, WGlassSwitch, WSlider, WRangeSlider, WGlassSlider, WScrollField, WChipGroup, WButtonGroup and WFileUpload had no `error` prop, so it leaked as `error="…"` into the DOM. WRadioGroup took `error` but never showed the message. | All of them take `error?: string \| boolean` (convention below), with new `support-text.css` and error colours in each component's CSS. |
| **`blur` from composites** | WRadioGroup, WChipGroup, WButtonGroup, WRangeSlider, WFileUpload and WDateRangePicker emitted no `blur`, or one per inner control. `useForm` validates on blur, so these fields never showed errors before submit. | New `utils/focus.ts` `focusLeaves(e, ...containers)`. A composite emits **one** `blur`, when focus leaves the whole control. WDateRangePicker also emits it when an outside click dismisses the teleported calendar. |
| **Native submission** | WSelect submitted nothing when empty. WChipGroup, WButtonGroup, WGlassSwitch, WScrollField and WFileUpload ignored `name`. | Single WSelect always renders its hidden input. Groups render one hidden input per selected value. Switches submit `on`. WFileUpload syncs a named `<input type=file>` from the model through `DataTransfer`, which is a no-op where `DataTransfer` doesn't exist. |
| **`useForm` focus** | Submit focused the first `[aria-invalid="true"]`. On a group that is the non-focusable root, so nothing got focus. | `focusInvalid()` falls through to the checked radio, the roving `tabindex="0"` item or the first focusable descendant. WFileUpload marks itself with `data-wk-invalid`, because no element in it can validly carry `aria-invalid`. |
| **Missing `readonly`** | WDatePicker had `readonly`; WTimePicker and WSelect did not. | Both have it now. The field stays focusable and submitted, but the panel or list never opens and typeahead doesn't select. WSelect sets `aria-readonly`. |
| **WTimePicker range** | No `min`/`max`, although WDatePicker has them. | `min`/`max` as `HH:mm`, within one day. A typed time outside the range shows `labels.outOfRange` and is not committed. The panel opens inside the range and disables OK outside it, with a `role=status` message. Loose input like `9:00` is accepted. |
| **Close reasons** | Four vocabularies for the same events. WPopover used `'escape'`, the dialog `'esc'`. The sheets used `'scrim'`/`'swipe'`, the dialog `'backdrop'`/`'drag'`. WNavigationDrawer's union was inline and unexported. | **One vocabulary**, below. `NavigationDrawerCloseReason` is now exported. Core's `DismissReason` (shared with React) still says `'escape'`, so WPopover maps it. |
| **Transition events** | WDialog and WPopover emit `opened`/`closed`; WSideSheet and WNavigationDrawer did not. | Both emit them in modal mode, on `after-enter`/`after-leave`. |
| **Controlled tooltip** | WTooltip could not be shown programmatically (for an onboarding hint or a "Copied!" message). | `v-model:open`. Hover, focus and long-press still update it. The placement watcher is immediate and waits for the teleport, so `open` can start `true`. |
| **Exposed members** | WTextField, WSelect, WCombobox and WSearch exposed `focus()`; the other fields exposed nothing. | `focus()` on WDatePicker, WDateRangePicker, WTimePicker, WCheckbox and WScrollField. The pickers also expose `open()` and `close()`. |
| **Slots** | WAspectRatio, WThemeProvider and WTransition had no `defineSlots`, so slot props were untyped and the meta had no slots. | Added. WThemeProvider's default slot is typed `{ mode: ColorMode; reducedMotion: boolean }`. |
| **Model types** | `defineModel<T>()` types `update:modelValue` as `T \| undefined`, although WButton (`selected`), WTabs and WScrollField never emit `undefined`. | `defineModel<T>({ default: undefined as unknown as T })`. The runtime default stays `undefined` (unbound), and the emitted type is `T`. |
| **Size parity** | WRangeSlider lacked WSlider's `size` scale. | `size` xs–xl. The CSS was already variable-driven. |
| **SSR** | WFileUpload read `matchMedia('(any-pointer: coarse)')` in setup, so the camera button caused a hydration mismatch on touch devices. | Decided in `onMounted`. |

**Checked and left alone:**
- WRadio `change` is typed `RadioValue`, not `RadioValue | null`. It only fires on selection.
- WSearch `noResultsText`, WScrollField `size` and WTabs `iconLayout` have no defaults on purpose. `undefined` means opt-in, derived from the digit count, or derived from the variant.
- WNavigationRail `expanded` is app-owned (the header slot holds the toggle), so it needs no `update:expanded`.
- WSplitButton's variants match M3 (elevated, filled, tonal, outlined).
- WCombobox's `null as never` default is needed by its generic model.
- WRangeSlider `centered` and `orientation` don't apply to a range.

## Conventions (apply to every new field)

- **`error?: string | boolean`.** A boolean sets the state only (`aria-invalid`, error colours). A string
  also renders `<p class="wk-support-text wk-support-text--error" id=…>` (or the field's own supporting
  text), and its id is merged into the control's `aria-describedby` with `joinIds`.
  - Controls whose root is a `<label>` (WCheckbox, WSwitch, WGlassSwitch) render the message inside the
    label with `aria-hidden`, so it isn't read twice: once as the label text and once as the description.
  - Chip and button groups have no supporting-text area in M3. They show the state only; put the message
    next to the group.
- **One `blur` per control**, emitted when `focusLeaves(e, root)` is true. Moving between a group's
  items, between the two range thumbs or between the two date inputs is not a blur.
- **`name` submits natively.** Use one hidden input per selected value, `on` for checked switches, and
  an empty value when a single select has no selection.
- **Attributes:** `class`/`style` → root; everything else → the focusable control. User describedby is
  merged, never replaced. When a prop and an attribute overlap, the prop wins.
- **Close reasons:** `'esc' | 'backdrop' | 'drag' | 'close-button' | 'action'` (WDialog, WSideSheet)
  plus `'select'` (WNavigationDrawer). WPopover and WMenu use
  `'outside' | 'esc' | 'focus-out' | 'toggle' | 'select' | 'programmatic'`. Overlays with a transition
  emit `opened` and `closed`.
- **Expose `focus()`** on every field; pickers also expose `open()` and `close()`. Composites use
  `useExposedFocus()` (`utils/focus.ts`): the checked radio, the roving `tabindex=0` item, or the first
  focusable element. `field-matrix.test.ts` enforces this and the rules above for 23 fields.
- **Floating surfaces** (WPopover, WMenu, WSelect…) emit `opened`/`closed` and take `teleport`. Closing
  with Escape or a choice gives focus back to what opened them.
- Every component with a slot declares it with `defineSlots`, including scoped props.

## Breaking changes

- (Later review) Escape on WDatePicker opened from its calendar button now returns focus to that button,
  not the field. See [Component review: menus and fields](./component-review-menus-and-fields.md).
- `close` reasons: WPopover/WMenu `'escape'` → `'esc'`. WSideSheet/WNavigationDrawer `'scrim'` →
  `'backdrop'` and `'swipe'` → `'drag'`. Core's `DismissReason` and the snackbar's `'swipe'` are unchanged.
- WRadioGroup is `inheritAttrs: false`, with attrs bound explicitly on the root. That is the same element,
  so there is no visible change.

## Verification

- `api-review.test.ts`: 49 tests covering every row above. Two of them caught real bugs before the
  commit: WRangeSlider dropped a user describedby on its thumbs, and WTimePicker ignored `min="9:00"`
  because `fromISOTime` is strict.
- Parity suite unchanged and green. Error states and the new props only add attributes when used.
- New stories: *Data/Form → EveryControl* (every field bound to `useForm`), *Time Picker →
  BusinessHours / ReadOnly*, *Select → ReadOnly*, *Tooltip → Controlled*. The SignUp story dropped its
  hand-made checkbox error paragraph.
- Totals: 2211 tests in 94 files; typecheck and build clean; CSS 227.34 kB (33.34 kB gzip).

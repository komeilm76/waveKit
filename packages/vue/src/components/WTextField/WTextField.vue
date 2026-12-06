<script setup lang="ts">
/**
 * WTextField — text input with floating label (filled or outlined), helper / error text,
 * counter, prefix/suffix, clear button, password reveal and multi-line mode.
 *
 * UX & a11y details:
 * - Real `<label for>` + `aria-describedby` for helper/error, `aria-invalid` on error.
 * - Error text lives in a polite live region; the field gives one gentle shake when an error
 *   appears (removed under reduced motion).
 * - Input font-size is ≥ 16 px so iOS Safari never zooms the page on focus.
 * - Outlined variant uses a notched outline so the floating label never overlaps the border.
 * - Multi-line grows with content (`field-sizing: content`, graceful fallback).
 */
import { computed, nextTick, ref, useAttrs, useId, watch } from 'vue'

defineOptions({ name: 'WTextField', inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    label?: string
    variant?: 'filled' | 'outlined'
    type?: string
    placeholder?: string
    helper?: string
    /** `true` for an error state, or a message string. */
    error?: string | boolean
    disabled?: boolean
    readonly?: boolean
    required?: boolean
    clearable?: boolean
    maxlength?: number
    counter?: boolean
    prefix?: string
    suffix?: string
    multiline?: boolean
    rows?: number
    id?: string
    name?: string
    autocomplete?: string
  }>(),
  {
    variant: 'filled',
    type: 'text',
    rows: 3,
    label: undefined,
    placeholder: undefined,
    helper: undefined,
    error: undefined,
    maxlength: undefined,
    prefix: undefined,
    suffix: undefined,
    id: undefined,
    name: undefined,
    autocomplete: undefined,
  },
)
const model = defineModel<string>({ default: '' })
const emit = defineEmits<{ clear: []; focus: [e: FocusEvent]; blur: [e: FocusEvent] }>()
defineSlots<{ leading?: () => unknown; trailing?: () => unknown }>()

const attrs = useAttrs()
const autoId = useId()
const inputId = computed(() => props.id ?? `wk-field-${autoId}`)
const supportId = computed(() => `${inputId.value}-support`)
const control = ref<HTMLInputElement | HTMLTextAreaElement | null>(null)
const focused = ref(false)
const revealed = ref(false)
const shaking = ref(false)

const hasError = computed(() => Boolean(props.error))
const errorText = computed(() => (typeof props.error === 'string' ? props.error : ''))
const supportText = computed(() => errorText.value || props.helper || '')
const filled = computed(() => model.value !== '' && model.value != null)
const floated = computed(() => focused.value || filled.value || Boolean(props.placeholder) || Boolean(props.prefix))
const isPassword = computed(() => props.type === 'password')
const inputType = computed(() => (isPassword.value && revealed.value ? 'text' : props.type))
const rootAttrs = computed(() => ({ class: attrs.class, style: attrs.style }))
const inputAttrs = computed(() => {
  const { class: _c, style: _s, ...rest } = attrs
  return rest
})

watch(hasError, (now, before) => {
  if (now && !before) {
    shaking.value = false
    void nextTick(() => (shaking.value = true))
  }
})

function onInput(e: Event) {
  model.value = (e.target as HTMLInputElement).value
}
function clear() {
  model.value = ''
  emit('clear')
  control.value?.focus()
}
function onFocus(e: FocusEvent) {
  focused.value = true
  emit('focus', e)
}
function onBlur(e: FocusEvent) {
  focused.value = false
  emit('blur', e)
}
defineExpose({ focus: () => control.value?.focus(), blur: () => control.value?.blur(), el: control })
</script>

<template>
  <div
    v-bind="rootAttrs"
    :class="[
      'wk-field',
      `wk-field--${variant}`,
      {
        'wk-field--focused': focused,
        'wk-field--floated': floated,
        'wk-field--error': hasError,
        'wk-field--disabled': disabled,
        'wk-field--multiline': multiline,
        'wk-field--has-label': !!label,
        'wk-animate wk-animate--shake-x': shaking,
      },
    ]"
    @animationend="shaking = false"
  >
    <div class="wk-field__container" @click="control?.focus()">
      <span v-if="$slots.leading" class="wk-field__icon wk-field__icon--leading"><slot name="leading" /></span>
      <div class="wk-field__body">
        <label v-if="label" class="wk-field__label" :for="inputId">
          {{ label }}<span v-if="required" class="wk-field__required" aria-hidden="true">*</span>
        </label>
        <div class="wk-field__row">
          <span v-if="prefix" class="wk-field__affix" aria-hidden="true">{{ prefix }}</span>
          <textarea
            v-if="multiline"
            :id="inputId"
            ref="control"
            v-bind="inputAttrs"
            class="wk-field__input"
            :value="model"
            :rows="rows"
            :placeholder="placeholder"
            :disabled="disabled"
            :readonly="readonly"
            :required="required"
            :maxlength="maxlength"
            :name="name"
            :autocomplete="autocomplete"
            :aria-invalid="hasError ? 'true' : undefined"
            :aria-describedby="supportText || counter ? supportId : undefined"
            @input="onInput"
            @focus="onFocus"
            @blur="onBlur"
          />
          <input
            v-else
            :id="inputId"
            ref="control"
            v-bind="inputAttrs"
            class="wk-field__input"
            :type="inputType"
            :value="model"
            :placeholder="placeholder"
            :disabled="disabled"
            :readonly="readonly"
            :required="required"
            :maxlength="maxlength"
            :name="name"
            :autocomplete="autocomplete"
            :aria-invalid="hasError ? 'true' : undefined"
            :aria-describedby="supportText || counter ? supportId : undefined"
            @input="onInput"
            @focus="onFocus"
            @blur="onBlur"
          />
          <span v-if="suffix" class="wk-field__affix" aria-hidden="true">{{ suffix }}</span>
        </div>
      </div>
      <button
        v-if="clearable && filled && !disabled && !readonly"
        type="button"
        class="wk-field__action"
        aria-label="Clear"
        @click.stop="clear"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6.4 19 5 17.6l5.6-5.6L5 6.4 6.4 5l5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6Z" /></svg>
      </button>
      <button
        v-if="isPassword"
        type="button"
        class="wk-field__action"
        :aria-label="revealed ? 'Hide password' : 'Show password'"
        :aria-pressed="revealed ? 'true' : 'false'"
        @click.stop="revealed = !revealed"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path v-if="revealed" d="M12 16q1.88 0 3.19-1.31Q16.5 13.38 16.5 11.5t-1.31-3.19Q13.88 7 12 7T8.81 8.31Q7.5 9.63 7.5 11.5t1.31 3.19Q10.13 16 12 16Zm0-1.8q-1.13 0-1.91-.79-.79-.78-.79-1.91t.79-1.91q.78-.79 1.91-.79t1.91.79q.79.78.79 1.91t-.79 1.91q-.78.79-1.91.79Zm0 4.8q-3.65 0-6.65-2.04T1 11.5q1.35-3.42 4.35-5.46T12 4q3.65 0 6.65 2.04T23 11.5q-1.35 3.42-4.35 5.46T12 19Z" />
          <path v-else d="m19.8 22.6-4.2-4.15q-.88.28-1.76.41-.89.14-1.84.14-3.78 0-6.73-2.09Q2.33 14.83 1 11.5q.53-1.33 1.33-2.47.8-1.15 1.82-2.08L1.4 4.2l1.4-1.4 18.4 18.4ZM12 16q.28 0 .53-.03.25-.02.52-.07l-5.4-5.4q-.05.27-.07.52-.03.25-.03.48 0 1.88 1.31 3.19Q10.13 16 12 16Zm7.3.45-3.18-3.15q.18-.42.28-.86.1-.44.1-.94 0-1.88-1.31-3.19Q13.88 7 12 7q-.5 0-.94.1-.44.1-.86.3L7.65 4.85q1.03-.43 2.1-.64Q10.83 4 12 4q3.78 0 6.73 2.09Q21.68 8.18 23 11.5q-.58 1.48-1.51 2.75-.94 1.28-2.19 2.2Z" />
        </svg>
      </button>
      <span v-if="$slots.trailing" class="wk-field__icon wk-field__icon--trailing"><slot name="trailing" /></span>
      <fieldset v-if="variant === 'outlined'" class="wk-field__outline" aria-hidden="true">
        <legend class="wk-field__notch"><span v-if="label">{{ label }}{{ required ? ' *' : '' }}</span></legend>
      </fieldset>
    </div>
    <div v-if="supportText || counter" :id="supportId" class="wk-field__support">
      <span class="wk-field__support-text" aria-live="polite">{{ supportText }}</span>
      <span v-if="counter" class="wk-field__counter">{{ model.length }}<template v-if="maxlength"> / {{ maxlength }}</template></span>
    </div>
  </div>
</template>

<style>
@layer wavekit.components {
  .wk-field {
    --_accent: var(--wk-color-primary);
    --_label-color: var(--wk-color-on-surface-variant);
    --_h: 56px;
    display: inline-flex;
    flex-direction: column;
    inline-size: 100%;
    max-inline-size: 100%;
    min-inline-size: 0;
    font-family: var(--wk-font-sans);
    color: var(--wk-color-on-surface);
  }
  .wk-field--focused { --_label-color: var(--_accent); }
  .wk-field--error { --_accent: var(--wk-color-error); --_label-color: var(--wk-color-error); }

  .wk-field__container {
    position: relative;
    display: flex;
    align-items: center;
    min-block-size: var(--_h);
    padding-inline: 16px;
    gap: 12px;
    cursor: text;
    transition: background-color var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects);
  }
  .wk-field__body { position: relative; flex: 1; min-inline-size: 0; align-self: stretch; display: flex; flex-direction: column; justify-content: center; }
  .wk-field__row { display: flex; align-items: baseline; gap: 2px; }
  .wk-field__input {
    flex: 1;
    min-inline-size: 0;
    inline-size: 100%;
    padding: 0;
    margin: 0;
    border: 0;
    outline: none;
    background: transparent;
    color: inherit;
    font: inherit;
    font-size: max(16px, var(--wk-type-body-lg-size)); /* ≥16px: prevents iOS focus zoom */
    line-height: var(--wk-type-body-lg-line-height);
    caret-color: var(--_accent);
  }
  .wk-field__input::placeholder { color: var(--wk-color-on-surface-variant); opacity: 0.7; }
  textarea.wk-field__input { resize: vertical; field-sizing: content; min-block-size: calc(var(--wk-type-body-lg-line-height) * 2); max-block-size: 40vh; }
  .wk-field--multiline .wk-field__container { align-items: flex-start; padding-block: 24px 8px; }
  .wk-field__affix { color: var(--wk-color-on-surface-variant); font-size: var(--wk-type-body-lg-size); }

  .wk-field__label {
    position: absolute;
    inset-inline-start: 0;
    inset-block-start: 50%;
    max-inline-size: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--_label-color);
    font-size: var(--wk-type-body-lg-size);
    line-height: 1;
    pointer-events: none;
    transform-origin: left center;
    transform: translateY(-50%);
    transition:
      transform var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial),
      color var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects);
  }
  .wk-field__label:dir(rtl) { transform-origin: right center; }
  .wk-field--multiline .wk-field__label { inset-block-start: 12px; transform: none; }
  .wk-field__required { color: var(--wk-color-error); margin-inline-start: 2px; }

  /* Filled */
  .wk-field--filled .wk-field__container {
    background-color: var(--wk-color-surface-container-highest);
    border-radius: var(--wk-radius-xs) var(--wk-radius-xs) 0 0;
  }
  .wk-field--filled .wk-field__container::after {
    content: '';
    position: absolute;
    inset-inline: 0;
    inset-block-end: 0;
    block-size: 1px;
    background-color: var(--wk-color-on-surface-variant);
    box-shadow: 0 1px 0 0 var(--_accent);
    transform-origin: center;
    transition: block-size var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial), background-color var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects);
  }
  .wk-field--filled.wk-field--focused .wk-field__container::after,
  .wk-field--filled.wk-field--error .wk-field__container::after { block-size: 2px; background-color: var(--_accent); }
  @media (hover: hover) {
    .wk-field--filled:not(.wk-field--disabled) .wk-field__container:hover { background-color: color-mix(in oklab, var(--wk-color-surface-container-highest), var(--wk-color-on-surface) 8%); }
    .wk-field--outlined:not(.wk-field--disabled):not(.wk-field--focused) .wk-field__container:hover .wk-field__outline { border-color: var(--wk-color-on-surface); }
  }
  .wk-field--filled.wk-field--has-label .wk-field__row { padding-block-start: 16px; }
  .wk-field--filled.wk-field--floated .wk-field__label { transform: translateY(-118%) scale(0.75); }
  .wk-field--filled.wk-field--multiline .wk-field__row { padding-block-start: 0; }
  .wk-field--filled.wk-field--multiline.wk-field--floated .wk-field__label { transform: translateY(-6px) scale(0.75); }

  /* Outlined (notched) */
  .wk-field__outline {
    position: absolute;
    inset: -5px 0 0;
    margin: 0;
    padding: 0 12px;
    border: 1px solid var(--wk-color-outline);
    border-radius: var(--wk-radius-xs);
    pointer-events: none;
    min-inline-size: 0;
    transition: border-color var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects), border-width var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects);
  }
  .wk-field--focused .wk-field__outline,
  .wk-field--error .wk-field__outline { border-color: var(--_accent); border-width: 2px; padding-inline: 11px; }
  .wk-field__notch {
    float: unset;
    inline-size: auto;
    max-inline-size: 0.01px;
    block-size: 11px;
    padding: 0;
    overflow: hidden;
    visibility: hidden;
    white-space: nowrap;
    font-size: calc(var(--wk-type-body-lg-size) * 0.75);
    transition: max-inline-size var(--wk-duration-short2) var(--wk-ease-standard);
  }
  .wk-field__notch > span { display: inline-block; padding-inline: 4px; }
  .wk-field--outlined.wk-field--floated .wk-field__notch { max-inline-size: 100%; transition-duration: var(--wk-duration-short4); }
  .wk-field--outlined.wk-field--floated .wk-field__label { transform: translateY(calc(-50% - var(--_h) / 2)) scale(0.75); }
  .wk-field--outlined.wk-field--multiline.wk-field--floated .wk-field__label { transform: translateY(-32px) scale(0.75); }
  .wk-field--outlined.wk-field--multiline .wk-field__container { padding-block: 16px; }
  .wk-field--outlined.wk-field--multiline .wk-field__label { inset-block-start: 4px; }

  .wk-field__icon, .wk-field__action {
    display: inline-grid;
    place-items: center;
    flex: none;
    inline-size: 24px;
    block-size: 24px;
    color: var(--wk-color-on-surface-variant);
  }
  .wk-field__icon > :is(svg, img) { inline-size: 24px; block-size: 24px; }
  .wk-field__action {
    position: relative;
    inline-size: 40px;
    block-size: 40px;
    margin-inline: -8px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: transparent;
    cursor: pointer;
    outline: none;
  }
  .wk-field__action svg { inline-size: 22px; block-size: 22px; fill: currentColor; }
  .wk-field__action::before { content: ''; position: absolute; inset: 0; border-radius: inherit; background: currentColor; opacity: 0; transition: opacity var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects); }
  @media (hover: hover) { .wk-field__action:hover::before { opacity: var(--wk-state-hover); } }
  .wk-field__action:focus-visible { outline: var(--wk-focus-ring-width) solid var(--wk-focus-ring-color); }
  .wk-field__action:active::before { opacity: var(--wk-state-pressed); }
  .wk-field--error .wk-field__icon--trailing { color: var(--wk-color-error); }

  .wk-field__support {
    display: flex;
    justify-content: space-between;
    gap: 16px;
    padding: 4px 16px 0;
    font-size: var(--wk-type-body-sm-size);
    line-height: var(--wk-type-body-sm-line-height);
    color: var(--wk-color-on-surface-variant);
  }
  .wk-field--error .wk-field__support-text { color: var(--wk-color-error); }
  .wk-field__counter { margin-inline-start: auto; font-variant-numeric: tabular-nums; }

  .wk-field--disabled { opacity: 0.38; pointer-events: none; }
}
</style>

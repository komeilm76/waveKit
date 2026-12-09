import { shouldShowError, shouldValidateOnInput, validateValue, type Rule, type ValidateOn } from '@wavekit/core'
import { computed, inject, isProxy, nextTick, provide, reactive, ref, toRaw, type ComputedRef, type InjectionKey, type Ref } from 'vue'

/**
 * Form state with WaveKit's error-timing policy (see docs/Knowledge/data-and-forms.md):
 *
 *  1. Don't shout while the user is still typing: errors appear after a field is **blurred**
 *     (or on submit), never on the first keystroke.
 *  2. Once an error is visible, re-validate **on every input**, so the user sees it clear
 *     the moment the value is fixed (no blur needed to find out).
 *  3. On submit, validate everything, show all errors and **focus the first invalid field**.
 *  4. Async rules (e.g. "username taken") are race-safe: only the latest run counts.
 *
 * ```ts
 * const form = useForm({
 *   initialValues: { email: '', password: '' },
 *   rules: { email: [rules.required(), rules.email()], password: [rules.minLength(8)] },
 *   onSubmit: async (values) => api.signUp(values),
 * })
 * // <form @submit="form.handleSubmit"> <WTextField v-bind="form.field('email')" label="Email" />
 * ```
 */
export interface UseFormOptions<V extends Record<string, unknown>> {
  initialValues: V
  rules?: { [K in keyof V]?: ReadonlyArray<Rule<V[K], V>> }
  /** When a field first validates: after blur (default), on every input, or on submit only. */
  validateOn?: ValidateOn
  onSubmit?: (values: V) => unknown | Promise<unknown>
}

export interface FieldBinding<T = unknown> {
  name: string
  modelValue: T
  'onUpdate:modelValue': (value: T) => void
  onBlur: () => void
  error: string | undefined
}

export interface FormApi<V extends Record<string, unknown>> {
  values: V
  /** Visible errors (respecting the timing policy). */
  errors: ComputedRef<Partial<Record<keyof V, string>>>
  touched: Partial<Record<keyof V, boolean>>
  submitted: Ref<boolean>
  isSubmitting: Ref<boolean>
  isValidating: ComputedRef<boolean>
  isDirty: ComputedRef<boolean>
  /** Bindings for WaveKit fields (`v-bind="form.field('email')"`). */
  field: <K extends keyof V & string>(name: K) => FieldBinding<V[K]>
  setValue: <K extends keyof V>(name: K, value: V[K]) => void
  validateField: (name: keyof V & string) => Promise<string | null>
  /** Validate all fields; resolves true when valid. */
  validate: () => Promise<boolean>
  /** Submit handler for `<form @submit>`; prevents default, validates, focuses the first error. */
  handleSubmit: (event?: Event) => Promise<boolean>
  /** Errors from the server (e.g. "email already registered"); shown immediately. */
  setErrors: (errors: Partial<Record<keyof V, string>>) => void
  reset: (values?: Partial<V>) => void
}

const FORM: InjectionKey<FormApi<Record<string, unknown>>> = Symbol('wk-form')

/** Deep-unwrap Vue proxies: structuredClone throws DataCloneError on a reactive Proxy. */
function unwrap<T>(v: T): T {
  const raw = isProxy(v) ? toRaw(v) : v
  if (Array.isArray(raw)) return raw.map(unwrap) as T
  if (raw && typeof raw === 'object' && Object.getPrototypeOf(raw) === Object.prototype) {
    return Object.fromEntries(Object.entries(raw).map(([k, x]) => [k, unwrap(x)])) as T
  }
  return raw
}
// Files, Dates, Maps… survive structuredClone; the JSON fallback is for very old runtimes only.
const clone = <T>(v: T): T => (typeof structuredClone === 'function' ? structuredClone(unwrap(v)) : (JSON.parse(JSON.stringify(v)) as T))
const same = (a: unknown, b: unknown) => (a instanceof Date && b instanceof Date ? a.getTime() === b.getTime() : JSON.stringify(a) === JSON.stringify(b))

export function useForm<V extends Record<string, unknown>>(options: UseFormOptions<V>): FormApi<V> {
  const mode = options.validateOn ?? 'blur'
  let initial = clone(options.initialValues)
  const values = reactive(clone(initial)) as V
  const raw = reactive({}) as Partial<Record<keyof V, string | null>>
  const touched = reactive({}) as Partial<Record<keyof V, boolean>>
  const pending = reactive({}) as Partial<Record<keyof V, boolean>>
  const submitted = ref(false)
  const isSubmitting = ref(false)
  const runs: Partial<Record<keyof V, number>> = {}

  const errors = computed(() => {
    const out: Partial<Record<keyof V, string>> = {}
    for (const key of Object.keys(raw) as Array<keyof V>) {
      const msg = raw[key]
      if (msg && shouldShowError({ touched: !!touched[key], submitted: submitted.value })) out[key] = msg
    }
    return out
  })

  async function validateField(name: keyof V & string): Promise<string | null> {
    const list = (options.rules?.[name] ?? []) as ReadonlyArray<Rule<unknown, V>>
    const run = (runs[name] = (runs[name] ?? 0) + 1)
    pending[name] = true
    const msg = await validateValue(values[name], list, values as V)
    if (runs[name] !== run) return raw[name] ?? null // a newer run superseded this one
    pending[name] = false
    raw[name] = msg
    return msg
  }
  async function validate() {
    const keys = new Set([...Object.keys(options.rules ?? {}), ...Object.keys(raw)])
    const results = await Promise.all([...keys].map((k) => validateField(k as keyof V & string)))
    return results.every((r) => !r)
  }
  function setValue<K extends keyof V>(name: K, value: V[K]) {
    values[name] = value
    const key = name as keyof V & string
    if (shouldValidateOnInput(mode, { touched: !!touched[name], submitted: submitted.value, hasError: !!raw[name] })) void validateField(key)
    else if (raw[name] && !options.rules?.[name]) raw[name] = null // server error: clear once edited
  }
  function blur(name: keyof V & string) {
    if (mode === 'submit' && !submitted.value) return
    touched[name] = true
    void validateField(name)
  }
  function field<K extends keyof V & string>(name: K): FieldBinding<V[K]> {
    return {
      name,
      modelValue: values[name],
      'onUpdate:modelValue': (v: V[K]) => setValue(name, v),
      onBlur: () => blur(name),
      error: errors.value[name],
    }
  }
  /**
   * Focus the first invalid field. Groups (WRadioGroup, WChipGroup, WButtonGroup) mark their
   * non-focusable root, and WFileUpload uses `data-wk-invalid`, so fall through to the first
   * focusable control inside — preferring the roving tab stop / checked radio.
   */
  function focusInvalid(formEl: HTMLFormElement | null) {
    const el = formEl?.querySelector<HTMLElement>('[aria-invalid="true"], [data-wk-invalid]')
    if (!el) return
    const focusable = ':is(input:not([type="hidden"]), button, select, textarea, [tabindex]):not(:disabled):not([tabindex="-1"])'
    const target = el.matches(focusable)
      ? el
      : (el.querySelector<HTMLElement>('input:checked:not(:disabled), [tabindex="0"]') ?? el.querySelector<HTMLElement>(focusable))
    target?.focus()
  }
  async function handleSubmit(event?: Event) {
    event?.preventDefault()
    const formEl = event?.currentTarget instanceof HTMLFormElement ? event.currentTarget : null
    submitted.value = true
    const ok = await validate()
    if (!ok) {
      await nextTick()
      focusInvalid(formEl)
      return false
    }
    if (!options.onSubmit) return true
    isSubmitting.value = true
    try {
      await options.onSubmit(clone(values) as V)
      return true
    } finally {
      isSubmitting.value = false
    }
  }
  function setErrors(errs: Partial<Record<keyof V, string>>) {
    for (const key of Object.keys(errs) as Array<keyof V>) {
      raw[key] = errs[key] ?? null
      touched[key] = true
    }
  }
  function reset(next?: Partial<V>) {
    if (next) initial = { ...initial, ...clone(next) }
    Object.assign(values, clone(initial))
    for (const k of Object.keys(raw)) delete raw[k as keyof V]
    for (const k of Object.keys(touched)) delete touched[k as keyof V]
    for (const k of Object.keys(runs)) runs[k as keyof V] = (runs[k as keyof V] ?? 0) + 1
    submitted.value = false
  }

  const api: FormApi<V> = {
    values,
    errors,
    touched,
    submitted,
    isSubmitting,
    isValidating: computed(() => Object.values(pending).some(Boolean)),
    isDirty: computed(() => Object.keys(initial).some((k) => !same(values[k as keyof V], initial[k as keyof V]))),
    field,
    setValue,
    validateField,
    validate,
    handleSubmit,
    setErrors,
    reset,
  }
  return api
}

/** Make a form available to descendants (WForm does this for you). */
export function provideForm(form: FormApi<Record<string, unknown>>) {
  provide(FORM, form)
}

/** Bind a custom input to the surrounding form (`<WForm :form>` / `provideForm`). */
export function useField<T = unknown>(name: string) {
  const form = inject(FORM, null)
  if (!form) throw new Error(`[WaveKit] useField('${name}') must be used inside <WForm> or after provideForm().`)
  return {
    value: computed<T>({ get: () => form.values[name] as T, set: (v) => form.setValue(name, v) }),
    error: computed(() => form.errors.value[name]),
    blur: () => form.field(name).onBlur(),
    binding: computed(() => form.field(name) as FieldBinding<T>),
  }
}

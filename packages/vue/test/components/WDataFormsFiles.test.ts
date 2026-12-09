import { rules } from '@wavekit/core'
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WDataTable from '../../src/components/WDataTable/WDataTable.vue'
import type { DataTableColumn } from '../../src/components/WDataTable/types.ts'
import WFileUpload from '../../src/components/WFileUpload/WFileUpload.vue'
import WForm from '../../src/components/WForm/WForm.vue'
import WTextField from '../../src/components/WTextField/WTextField.vue'
import { useField, useForm } from '../../src/composables/useForm.ts'
import { allowVueWarnings, setMedia, setViewport } from '../helpers.ts'

const mounted: VueWrapper[] = []
// generic SFC: mount untyped (the props are checked by the component itself)
const mountAny = mount as unknown as (c: unknown, o: Record<string, unknown>) => VueWrapper
const flush = async () => {
  await nextTick()
  await nextTick()
  await new Promise((r) => setTimeout(r, 0))
  await nextTick()
}
beforeEach(() => setViewport(1280))
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  document.body.innerHTML = ''
})

interface Row {
  id: number
  name: string
  city: string
  age: number | null
}
const rows: Row[] = [
  { id: 1, name: 'Item 10', city: 'Zürich', age: 30 },
  { id: 2, name: 'Item 2', city: 'Berlin', age: 25 },
  { id: 3, name: 'Item 1', city: 'Århus', age: null },
  { id: 4, name: 'Item 3', city: 'Berlin', age: 41 },
  { id: 5, name: 'Item 20', city: 'Tehran', age: 25 },
]
const columns: DataTableColumn<Row>[] = [
  { key: 'name', title: 'Name', sortable: true, primary: true },
  { key: 'city', title: 'City', sortable: true },
  { key: 'age', title: 'Age', sortable: true, align: 'end', format: (v) => (v == null ? '—' : `${v} y`) },
]

describe('WDataTable', () => {
  function table(props: Record<string, unknown> = {}) {
    const selected = ref<Array<string | number>>([])
    const sort = ref<Array<{ key: string; dir: 'asc' | 'desc' }>>([])
    const page = ref(1)
    const search = ref('')
    const w = mount(
      defineComponent({
        setup: () => () =>
          h(WDataTable as never, {
            columns,
            rows,
            caption: 'People',
            selected: selected.value,
            'onUpdate:selected': (v: Array<string | number>) => (selected.value = v),
            sort: sort.value,
            'onUpdate:sort': (v: typeof sort.value) => (sort.value = v),
            page: page.value,
            'onUpdate:page': (v: number) => (page.value = v),
            search: search.value,
            'onUpdate:search': (v: string) => (search.value = v),
            ...props,
          }),
      }),
      { attachTo: document.body },
    )
    mounted.push(w)
    const names = () => w.findAll('tbody tr td:first-child, tbody tr td.wk-data-table__select + td').map((c) => c.text())
    const col = (i: number) => w.findAll('tbody tr').map((r) => r.findAll('td').filter((td) => !td.classes('wk-data-table__select'))[i]?.text())
    return { w, selected, sort, page, search, names, col }
  }

  it('renders a captioned semantic table with column headers', () => {
    const { w } = table()
    expect(w.find('caption').text()).toBe('People')
    expect(w.findAll('th[scope="col"]')).toHaveLength(3)
    expect(w.find('.wk-data-table__scroll').attributes('role')).toBe('region')
    expect(w.findAll('tbody tr')).toHaveLength(5)
    expect(w.text()).toContain('—')
    expect(w.text()).toContain('30 y')
  })

  it('sorts naturally asc → desc → off with aria-sort, empty values last', async () => {
    const { w, col, sort } = table()
    const nameBtn = () => w.findAll('.wk-data-table__sort')[0]!
    await nameBtn().trigger('click')
    expect(col(0)).toEqual(['Item 1', 'Item 2', 'Item 3', 'Item 10', 'Item 20'])
    expect(w.findAll('th')[0]!.attributes('aria-sort')).toBe('ascending')
    await nameBtn().trigger('click')
    expect(col(0)[0]).toBe('Item 20')
    expect(w.findAll('th')[0]!.attributes('aria-sort')).toBe('descending')
    await nameBtn().trigger('click')
    expect(sort.value).toEqual([])
    expect(w.findAll('th')[0]!.attributes('aria-sort')).toBe('none')
    // empty last in both directions
    const ageBtn = w.findAll('.wk-data-table__sort')[2]!
    await ageBtn.trigger('click')
    expect(col(2).at(-1)).toBe('—')
    await ageBtn.trigger('click')
    expect(col(2).at(-1)).toBe('—')
    expect(w.find('[role="status"]').text()).toContain('Sorted by Age, descending')
  })

  it('shift+click adds secondary sort keys with priority badges', async () => {
    const { w, col, sort } = table()
    await w.findAll('.wk-data-table__sort')[1]!.trigger('click')
    await w.findAll('.wk-data-table__sort')[0]!.trigger('click', { shiftKey: true })
    expect(sort.value).toEqual([
      { key: 'city', dir: 'asc' },
      { key: 'name', dir: 'asc' },
    ])
    expect(col(1)).toEqual(['Århus', 'Berlin', 'Berlin', 'Tehran', 'Zürich'])
    expect(col(0).slice(1, 3)).toEqual(['Item 2', 'Item 3'])
    expect(w.findAll('.wk-data-table__sort-index').map((b) => b.text())).toEqual(['2', '1'])
    expect(w.findAll('th')[0]!.attributes('aria-sort')).toBe('other')
  })

  it('searches accent-insensitively and resets to page 1', async () => {
    const { w, page, col } = table({ searchable: true, pageSize: 2 })
    await w.find('[aria-label="Page 2"]').trigger('click')
    expect(page.value).toBe(2)
    const input = w.find('.wk-data-table__search input')
    await input.setValue('zurich')
    await flush()
    expect(col(0)).toEqual(['Item 10'])
    expect(page.value).toBe(1)
    expect(w.find('[role="status"]').text()).toBe('1 result')
    await input.setValue('nowhere')
    await flush()
    expect(w.find('.wk-data-table__empty').text()).toBe('No results')
  })

  it('paginates with a range label', async () => {
    const { w, col } = table({ pageSize: 2 })
    expect(w.find('.wk-data-table__range').text()).toBe('1–2 of 5')
    await w.find('[aria-label="Page 3"]').trigger('click')
    expect(col(0)).toEqual(['Item 20'])
    expect(w.find('.wk-data-table__range').text()).toBe('5–5 of 5')
  })

  it('selection: row checkboxes, tri-state select-all, shift-range', async () => {
    const { w, selected } = table({ selectable: true, pageSize: 0 })
    const boxes = () => w.findAll<HTMLInputElement>('tbody input[type="checkbox"]')
    const all = () => w.find<HTMLInputElement>('thead input[type="checkbox"]')
    await boxes()[0]!.setValue(true)
    expect(selected.value).toEqual([1])
    expect(all().element.indeterminate).toBe(true)
    expect(w.findAll('tbody tr')[0]!.attributes('aria-selected')).toBe('true')
    await boxes()[3]!.trigger('pointerdown', { shiftKey: true })
    await boxes()[3]!.setValue(true)
    expect(selected.value.sort()).toEqual([1, 2, 3, 4])
    await all().setValue(true)
    expect(selected.value.sort()).toEqual([1, 2, 3, 4, 5])
    await all().setValue(false)
    expect(selected.value).toEqual([])
  })

  it('custom cell slots and row-click', async () => {
    const onRow = vi.fn()
    const w = mountAny(WDataTable, {
      props: { columns, rows, caption: 'People', pageSize: 0, onRowClick: onRow },
      slots: { 'cell-city': ({ value }: { value: string }) => h('b', { class: 'city' }, value.toUpperCase()) },
      attachTo: document.body,
    })
    mounted.push(w)
    expect(w.find('.city').text()).toBe('ZÜRICH')
    await w.findAll('tbody tr')[1]!.trigger('click')
    expect(onRow.mock.calls[0]![0]).toMatchObject({ id: 2 })
  })

  it('loading shows skeleton rows and aria-busy', () => {
    const { w } = table({ loading: true })
    expect(w.find('table').attributes('aria-busy')).toBe('true')
    expect(w.findAll('.wk-skeleton').length).toBeGreaterThan(0)
  })

  it('manual (server) mode passes rows through and uses total', async () => {
    const { w, col, sort } = table({ manual: true, total: 42, pageSize: 5 })
    await w.findAll('.wk-data-table__sort')[0]!.trigger('click')
    expect(sort.value).toEqual([{ key: 'name', dir: 'asc' }])
    expect(col(0)[0]).toBe('Item 10') // not re-sorted locally
    expect(w.find('.wk-data-table__range').text()).toBe('1–5 of 42')
  })

  it('virtual mode renders a window of rows with aria-rowcount/rowindex', async () => {
    const many = Array.from({ length: 1000 }, (_, i) => ({ id: i, name: `Row ${i}`, city: 'X', age: i }))
    const w = mountAny(WDataTable, { props: { columns, rows: many, caption: 'Big', virtual: true, height: '400px', rowHeight: 40, cardMode: 'never' }, attachTo: document.body })
    mounted.push(w)
    await flush()
    expect(w.find('table').attributes('aria-rowcount')).toBe('1001')
    const rendered = w.findAll('tbody tr.wk-data-table__row')
    expect(rendered.length).toBeGreaterThan(0)
    expect(rendered.length).toBeLessThan(100)
    expect(rendered[0]!.attributes('aria-rowindex')).toBe('2')
    expect(w.find('.wk-data-table__footer').exists()).toBe(false)
  })

  it('becomes a card list with a sort control on phones', async () => {
    setViewport(400)
    const { w, sort } = table({ selectable: true })
    await nextTick()
    expect(w.find('table').exists()).toBe(false)
    const cards = w.findAll('.wk-data-table__card')
    expect(cards).toHaveLength(5)
    expect(cards[0]!.find('.wk-data-table__card-title').text()).toBe('Item 10')
    expect(cards[0]!.find('dt').text()).toBe('City')
    const select = w.find('.wk-data-table__card-sort select')
    await select.setValue('city')
    expect(sort.value).toEqual([{ key: 'city', dir: 'asc' }])
    await w.find('.wk-data-table__card-dir').trigger('click')
    expect(sort.value).toEqual([{ key: 'city', dir: 'desc' }])
    expect(w.findAll('.wk-data-table__card-title')[0]!.text()).toBe('Item 10') // Zürich first desc
    await w.find('.wk-data-table__card input[type="checkbox"]').setValue(true)
    expect(w.find('.wk-data-table__card--selected').exists()).toBe(true)
    await select.setValue('')
    expect(sort.value).toEqual([])
  })
})

describe('WFileUpload', () => {
  const file = (name: string, size: number, type: string) => {
    const f = new File(['x'], name, { type })
    Object.defineProperty(f, 'size', { value: size })
    return f
  }
  function upload(props: Record<string, unknown> = {}) {
    const files = ref<File[]>([])
    const events: Record<string, unknown[]> = { add: [], reject: [], remove: [] }
    const w = mount(
      defineComponent({
        setup: () => () =>
          h(WFileUpload, {
            modelValue: files.value,
            'onUpdate:modelValue': (v: File[]) => (files.value = v),
            onAdd: (v: unknown) => events.add!.push(v),
            onReject: (v: unknown) => events.reject!.push(v),
            onRemove: (v: unknown) => events.remove!.push(v),
            ...props,
          }),
      }),
      { attachTo: document.body },
    )
    mounted.push(w)
    const zone = () => w.find('.wk-file-upload__zone')
    const drop = (list: File[]) => {
      const ev = new Event('drop', { bubbles: true, cancelable: true }) as DragEvent
      Object.defineProperty(ev, 'dataTransfer', { value: { files: list, types: ['Files'] } })
      zone().element.dispatchEvent(ev)
    }
    return { w, files, events, zone, drop }
  }

  it('validates dropped files and explains rejections per file', async () => {
    const { w, files, events, drop } = upload({ accept: 'image/*,.pdf', maxSize: 1000, maxFiles: 2 })
    drop([file('a.png', 10, 'image/png'), file('b.exe', 10, 'application/x-msdownload'), file('c.pdf', 5000, 'application/pdf'), file('d.jpg', 10, 'image/jpeg'), file('e.jpg', 10, 'image/jpeg')])
    await nextTick()
    expect(files.value.map((f) => f.name)).toEqual(['a.png', 'd.jpg'])
    const msgs = w.findAll('.wk-file-upload__message').map((m) => m.text())
    expect(msgs).toEqual(["b.exe: this file type isn't allowed", 'c.pdf: larger than 1 kB', 'e.jpg: you can add at most 2 files'])
    expect(events.reject).toHaveLength(1)
    expect(w.find('[role="status"]').exists()).toBe(true)
    expect(w.text()).toContain('image/*, .pdf · up to 1 kB')
  })

  it('drag highlight survives child enter/leave and clears on drop', async () => {
    const { zone, drop } = upload()
    const drag = (type: string) => {
      const ev = new Event(type, { bubbles: true, cancelable: true }) as DragEvent
      Object.defineProperty(ev, 'dataTransfer', { value: { types: ['Files'], dropEffect: 'none' } })
      zone().element.dispatchEvent(ev)
      return ev
    }
    drag('dragenter')
    drag('dragenter') // child
    drag('dragleave') // leaving child
    await nextTick()
    expect(zone().classes()).toContain('wk-file-upload__zone--over')
    expect(drag('dragover').defaultPrevented).toBe(true)
    drop([])
    await nextTick()
    expect(zone().classes()).not.toContain('wk-file-upload__zone--over')
  })

  it('browse input, single mode replaces, remove emits and lists sizes', async () => {
    const { w, files, events } = upload({ multiple: false })
    const input = w.find<HTMLInputElement>('input[type="file"]')
    Object.defineProperty(input.element, 'files', { value: [file('one.txt', 1500, 'text/plain')], configurable: true })
    await input.trigger('change')
    Object.defineProperty(input.element, 'files', { value: [file('two.txt', 2_500_000, 'text/plain')], configurable: true })
    await input.trigger('change')
    expect(files.value.map((f) => f.name)).toEqual(['two.txt'])
    expect(w.find('.wk-file-upload__size').text()).toBe('2.5 MB')
    expect(w.find('.wk-file-upload__thumb--ext').text()).toBe('TXT')
    await w.find('[aria-label="Remove two.txt"]').trigger('click')
    expect(files.value).toEqual([])
    expect(events.remove).toHaveLength(1)
  })

  it('accepts pasted files', async () => {
    const { w, files } = upload()
    const ev = new Event('paste', { bubbles: true, cancelable: true }) as ClipboardEvent
    Object.defineProperty(ev, 'clipboardData', { value: { files: [file('shot.png', 10, 'image/png')] } })
    w.find('.wk-file-upload').element.dispatchEvent(ev)
    await nextTick()
    expect(files.value.map((f) => f.name)).toEqual(['shot.png'])
    expect(ev.defaultPrevented).toBe(true)
  })

  it('shows progress, per-file errors and image thumbnails (revoked on remove)', async () => {
    const create = vi.fn(() => 'blob:x')
    const revoke = vi.fn()
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke })
    const img = file('pic.png', 10, 'image/png')
    const bad = file('fail.txt', 10, 'text/plain')
    const { w, files } = upload({ progress: (f: File) => (f === img ? 40 : null), fileError: (f: File) => (f === bad ? 'Upload failed' : null) })
    files.value = [img, bad]
    await nextTick()
    expect(w.find('img.wk-file-upload__thumb').attributes('src')).toBe('blob:x')
    expect(w.findAll('[role="progressbar"]')).toHaveLength(1)
    expect(w.find('.wk-file-upload__item--error').text()).toContain('Upload failed')
    files.value = [bad]
    await nextTick()
    expect(revoke).toHaveBeenCalledWith('blob:x')
  })

  it('offers the camera on touch devices when images are accepted', async () => {
    setMedia('(any-pointer: coarse)', true)
    const { w } = upload({ accept: 'image/*' })
    // Decided after mount (not in setup) so SSR markup and the first client render agree.
    await nextTick()
    expect(w.find('input[capture="environment"]').exists()).toBe(true)
    expect(w.text()).toContain('Take photo')
    setMedia('(any-pointer: coarse)', false)
    const desktop = upload({ accept: 'image/*' })
    await nextTick()
    expect(desktop.w.text()).not.toContain('Take photo')
  })

  it('disabled ignores drops', async () => {
    const { files, drop } = upload({ disabled: true })
    drop([file('a.png', 1, 'image/png')])
    await nextTick()
    expect(files.value).toEqual([])
  })
})

describe('useForm / WForm', () => {
  function signup(opts: { summary?: boolean; onSubmit?: (v: unknown) => unknown; validateOn?: 'blur' | 'input' | 'submit' } = {}) {
    let form!: ReturnType<typeof useForm<{ name: string; email: string; user: string }>>
    const taken = vi.fn((v: unknown) => new Promise<true | string>((r) => setTimeout(() => r(v === 'taken' ? 'Taken' : true), 5)))
    const submitted: boolean[] = []
    const w = mount(
      defineComponent({
        setup() {
          form = useForm({
            initialValues: { name: '', email: '', user: '' },
            rules: { name: [rules.required()], email: [rules.required(), rules.email()], user: [taken] },
            validateOn: opts.validateOn,
            onSubmit: opts.onSubmit,
          })
          return () =>
            h(
              WForm,
              { form, summary: opts.summary, fieldLabels: { name: 'Name', email: 'Email' }, onSubmitted: (ok: boolean) => submitted.push(ok) },
              () => [
                h(WTextField, { ...form.field('name'), label: 'Name' }),
                h(WTextField, { ...form.field('email'), label: 'Email' }),
                h(WTextField, { ...form.field('user'), label: 'User' }),
                h('button', { type: 'submit' }, 'Go'),
              ],
            )
        },
      }),
      { attachTo: document.body },
    )
    mounted.push(w)
    const inputs = () => w.findAll<HTMLInputElement>('.wk-field input')
    return { w, form: () => form, inputs, submitted, taken }
  }
  const errorText = (w: VueWrapper) => w.findAll('.wk-field__supporting, [id$="-error"], .wk-field__error').map((e) => e.text()).join('|')

  it('does not show errors while typing, only after blur; then re-validates on each input', async () => {
    const { w, inputs, form } = signup()
    const email = inputs()[1]!
    await email.setValue('a')
    await flush()
    expect(email.attributes('aria-invalid')).toBeUndefined()
    await email.trigger('blur')
    await flush()
    expect(email.attributes('aria-invalid')).toBe('true')
    expect(form().errors.value.email).toBeTruthy()
    await email.setValue('a@b.co')
    await flush()
    expect(email.attributes('aria-invalid')).toBeUndefined()
    expect(errorText(w)).not.toContain('email')
  })

  it('submit validates all, focuses the first invalid field and does not call onSubmit', async () => {
    const onSubmit = vi.fn()
    const { w, inputs, submitted } = signup({ onSubmit })
    await w.find('form').trigger('submit')
    await new Promise((r) => setTimeout(r, 20)) // async rule
    await flush()
    expect(onSubmit).not.toHaveBeenCalled()
    expect(submitted).toEqual([false])
    expect(document.activeElement).toBe(inputs()[0]!.element)
    expect(inputs()[1]!.attributes('aria-invalid')).toBe('true')
  })

  it('valid submit calls onSubmit with a copy, toggles isSubmitting and aria-busy', async () => {
    let resolve!: () => void
    const onSubmit = vi.fn(() => new Promise<void>((r) => (resolve = r)))
    const { w, inputs, form, submitted } = signup({ onSubmit })
    await inputs()[0]!.setValue('Ada')
    await inputs()[1]!.setValue('ada@x.io')
    await w.find('form').trigger('submit')
    await flush()
    await new Promise((r) => setTimeout(r, 10))
    expect(onSubmit).toHaveBeenCalledWith({ name: 'Ada', email: 'ada@x.io', user: '' })
    expect(form().isSubmitting.value).toBe(true)
    await nextTick()
    expect(w.find('form').attributes('aria-busy')).toBe('true')
    resolve()
    await flush()
    expect(form().isSubmitting.value).toBe(false)
    expect(submitted).toEqual([true])
    expect(form().isDirty.value).toBe(true)
  })

  it('async rules are race-safe: only the latest result counts', async () => {
    const { form } = signup()
    const f = form()
    f.setValue('user', 'taken')
    const p1 = f.validateField('user')
    f.setValue('user', 'free')
    const p2 = f.validateField('user')
    await Promise.all([p1, p2])
    f.touched.user = true
    await nextTick()
    expect(f.errors.value.user).toBeUndefined()
  })

  it('error summary lists linked problems and focuses on failed submit', async () => {
    const { w, inputs } = signup({ summary: true })
    await w.find('form').trigger('submit')
    await new Promise((r) => setTimeout(r, 20)) // async rule
    await flush()
    const summary = w.find('.wk-form__summary')
    expect(summary.attributes('role')).toBe('alert')
    expect(summary.text()).toContain('There are 2 problems')
    expect(summary.text()).toContain('Name: ')
    expect(document.activeElement).toBe(summary.element)
    inputs()[1]!.element.setAttribute('name', 'email')
    await summary.findAll('a')[1]!.trigger('click')
    expect(document.activeElement).toBe(inputs()[1]!.element)
  })

  it('server errors via setErrors show immediately and clear when edited; reset restores', async () => {
    const { inputs, form } = signup()
    form().setErrors({ name: 'Server says no' })
    await nextTick()
    expect(inputs()[0]!.attributes('aria-invalid')).toBe('true')
    await inputs()[0]!.setValue('Bob')
    await flush()
    expect(inputs()[0]!.attributes('aria-invalid')).toBeUndefined()
    await inputs()[0]!.trigger('reset')
    form().reset()
    await nextTick()
    expect(form().values.name).toBe('')
    expect(form().isDirty.value).toBe(false)
    expect(form().submitted.value).toBe(false)
  })

  it('validateOn "input" validates on the first keystroke; "submit" ignores blur', async () => {
    const eager = signup({ validateOn: 'input' })
    eager.form().touched.email = true
    await eager.inputs()[1]!.setValue('x')
    await flush()
    expect(eager.form().errors.value.email).toBeTruthy()
    const lazy = signup({ validateOn: 'submit' })
    await lazy.inputs()[1]!.trigger('blur')
    await flush()
    expect(Object.keys(lazy.form().errors.value)).toEqual([])
  })

  it('useField binds custom inputs and throws outside a form', async () => {
    let field!: ReturnType<typeof useField<string>>
    const Custom = defineComponent({
      setup() {
        field = useField<string>('name')
        return () => h('input', { class: 'custom', value: field.value.value, onBlur: field.blur })
      },
    })
    const form = useForm({ initialValues: { name: '' }, rules: { name: [rules.required('Needed')] } })
    const w = mount(defineComponent({ setup: () => () => h(WForm, { form }, () => [h(Custom)]) }), { attachTo: document.body })
    mounted.push(w)
    field.value.value = 'x'
    expect(form.values.name).toBe('x')
    field.value.value = ''
    field.blur()
    await flush()
    expect(field.error.value).toBe('Needed')
    expect(field.binding.value.name).toBe('name')
    allowVueWarnings(/missing template or render function/) // by-product of the setup() throw below
    expect(() => mount(Custom)).toThrow(/inside <WForm>/)
  })
})

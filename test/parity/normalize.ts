/**
 * Canonical DOM serialisation for comparing framework outputs. It removes what legitimately
 * differs between Vue and React and nothing else:
 *  - comments (Vue's `<!--v-if-->`, teleport anchors) and whitespace-only text
 *  - generated ids → ID0, ID1… in order of appearance, rewritten in every attribute that references them
 *    (ids referenced from inside but defined outside, e.g. a portalled tooltip, are mapped too)
 *  - the text content of a <textarea> (React writes the initial value there; `.value` is compared)
 *  - attribute order, class order, inline-style declaration order
 *  - live form state: `value`/`checked`/`indeterminate` are compared as properties (Vue sets the
 *    property, React also mirrors the attribute), so both sides are serialised the same way
 */
const ID_REF_ATTRS = ['for', 'aria-labelledby', 'aria-describedby', 'aria-controls', 'aria-owns', 'aria-activedescendant', 'aria-errormessage', 'list', 'form']

export function normalize(root: Element | null | undefined): string {
  if (!root) return '<null>'
  const clone = root.cloneNode(true) as Element
  const ids = new Map<string, string>()
  const all = [clone, ...clone.querySelectorAll('*')]
  for (const el of all) {
    const id = el.getAttribute('id')
    if (id && !ids.has(id)) ids.set(id, `ID${ids.size}`)
  }
  const mapId = (v: string) => ids.get(v) ?? v
  const mapRef = (v: string) => {
    if (!ids.has(v)) ids.set(v, `ID${ids.size}`)
    return ids.get(v)!
  }
  const out: string[] = []
  const walk = (node: Node, depth: number) => {
    const pad = '  '.repeat(depth)
    if (node.nodeType === 8) return // comment
    if (node.nodeType === 3) {
      const text = (node.textContent ?? '').replace(/\s+/g, ' ').trim()
      if (text) out.push(`${pad}"${text}"`)
      return
    }
    if (node.nodeType !== 1) return
    const el = node as HTMLElement
    const tag = el.tagName.toLowerCase()
    const attrs: Array<[string, string]> = []
    for (const { name, value } of [...el.attributes]) {
      if (name.startsWith('data-v-')) continue
      if (name === 'value' && isLiveValue(el)) continue
      if (name === 'checked' || name === 'indeterminate') continue
      let v = value
      if (name === 'id') v = mapId(v)
      else if (ID_REF_ATTRS.includes(name)) v = v.split(/\s+/).filter(Boolean).map(mapRef).join(' ')
      else if (name === 'class') v = v.split(/\s+/).filter(Boolean).sort().join(' ')
      else if (name === 'style') v = normStyle(v, mapId)
      else if (name === 'href' && v.startsWith('#')) v = `#${mapId(v.slice(1))}`
      // Auto-generated form names embed the framework's useId format (Vue `v-0`, React `_r_f_`).
      else if (name === 'name') v = v.replace(/v-\d+|_r_[0-9a-z]+_|«r[0-9a-z]+»|:r[0-9a-z]+:/g, (t) => mapRef(`gen:${t}`))
      if ((name === 'class' || name === 'style') && !v) continue
      attrs.push([name, v])
    }
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) {
      if (isLiveValue(el)) attrs.push(['.value', (el as HTMLInputElement).value])
      if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) {
        attrs.push(['.checked', String(el.checked)])
        if (el.indeterminate) attrs.push(['.indeterminate', 'true'])
      }
    }
    attrs.sort(([a], [b]) => a.localeCompare(b))
    const open = `${pad}<${tag}${attrs.map(([k, v]) => ` ${k}="${v}"`).join('')}>`
    const kids = el instanceof HTMLTextAreaElement ? [] : [...el.childNodes]
    if (!kids.some((k) => k.nodeType === 1 || (k.nodeType === 3 && k.textContent?.trim()))) {
      out.push(`${open}</${tag}>`)
      return
    }
    out.push(open)
    el.normalize()
    for (const k of kids) walk(k, depth + 1)
    out.push(`${pad}</${tag}>`)
  }
  walk(clone, 0)
  return out.join('\n')
}

function isLiveValue(el: Element): boolean {
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return true
  if (!(el instanceof HTMLInputElement)) return false
  return !['checkbox', 'radio', 'hidden', 'submit', 'reset', 'button', 'image'].includes(el.type)
}

function normStyle(style: string, mapId: (v: string) => string): string {
  return style
    .split(';')
    .map((d) => d.trim())
    .filter(Boolean)
    .map((d) => {
      const i = d.indexOf(':')
      const prop = d.slice(0, i).trim()
      const value = d.slice(i + 1).trim().replace(/\s+/g, ' ').replace(/url\(#([^)]+)\)/g, (_, id: string) => `url(#${mapId(id)})`)
      return `${prop}: ${value}`
    })
    .sort()
    .join('; ')
}

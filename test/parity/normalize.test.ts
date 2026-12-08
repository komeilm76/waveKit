// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { normalize } from './normalize.ts'

const el = (html: string) => {
  const d = document.createElement('div')
  d.innerHTML = html
  return d
}

describe('parity normalize', () => {
  it('ignores what legitimately differs: comments, attribute/class/style order, generated ids', () => {
    const vue = el('<!--v-if--><label for="v-0" class="b a"><input id="v-0" style="color: red; --x: 1"></label>')
    const react = el('<label class="a b" for="_r_1_"><input style="--x:1;color:red" id="_r_1_"></label>')
    expect(normalize(react)).toBe(normalize(vue))
    expect(normalize(vue)).toContain('for="ID0"')
  })
  it('catches real differences: classes, ARIA, structure, text, id wiring', () => {
    const base = normalize(el('<button class="wk-button" aria-busy="true"><span>Go</span></button>'))
    expect(normalize(el('<button class="wk-button wk-x" aria-busy="true"><span>Go</span></button>'))).not.toBe(base)
    expect(normalize(el('<button class="wk-button"><span>Go</span></button>'))).not.toBe(base)
    expect(normalize(el('<button class="wk-button" aria-busy="true">Go</button>'))).not.toBe(base)
    expect(normalize(el('<button class="wk-button" aria-busy="true"><span>Stop</span></button>'))).not.toBe(base)
    // label pointing at the wrong element
    const a = normalize(el('<label for="x"></label><input id="y"><input id="x">'))
    const b = normalize(el('<label for="y"></label><input id="y"><input id="x">'))
    expect(a).not.toBe(b)
  })
  it('compares live form state as properties', () => {
    const vue = el('<input type="text">')
    ;(vue.firstChild as HTMLInputElement).value = 'hi'
    const react = el('<input type="text" value="hi">')
    expect(normalize(react)).toBe(normalize(vue))
    const box = el('<input type="checkbox" checked>')
    const unchecked = el('<input type="checkbox">')
    expect(normalize(box)).not.toBe(normalize(unchecked))
  })
})

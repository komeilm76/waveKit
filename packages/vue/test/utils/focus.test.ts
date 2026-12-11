import { afterEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { rescueFocus } from '../../src/utils/focus.ts'

/** Builds markup in the body; `#c` is the container, and focus goes to its button. */
function setup(html: string) {
  document.body.innerHTML = html
  const c = document.getElementById('c')!
  c.querySelector('button')!.focus()
  return { c, $: (id: string) => document.getElementById(id) }
}
const btn = (id: string) => Object.assign(document.createElement('button'), { id })
const active = () => document.activeElement?.id || document.activeElement?.tagName

describe('rescueFocus', () => {
  afterEach(() => (document.body.innerHTML = ''))

  it('does nothing when the focus is not inside the container', () => {
    setup('<button id="x"></button><div id="c"><button></button></div>')
    document.getElementById('x')!.focus()
    rescueFocus(document.getElementById('c'))
    expect(active()).toBe('x')
  })

  it('prefers `prefer`, then the next control after the container, at once', () => {
    const { c, $ } = setup('<button id="before"></button><div id="c"><button></button></div><button id="after"></button><button id="opener"></button>')
    rescueFocus(c, $('opener'))
    expect(active()).toBe('opener')
    c.querySelector('button')!.focus()
    rescueFocus(c)
    expect(active()).toBe('after')
  })

  it('nothing after it: waits for the update, then goes back (not at once)', async () => {
    const { c } = setup('<button id="before"></button><div id="c"><button></button></div>')
    rescueFocus(c)
    expect(c.contains(document.activeElement)).toBe(true) // not moved back yet
    await nextTick()
    expect(active()).toBe('before')
  })

  it('a control that appears after the still-present (leaving) container wins over going back', async () => {
    const { c } = setup('<button id="before"></button><div id="c"><button></button></div>')
    rescueFocus(c)
    c.after(btn('show')) // the same update renders "Show again"
    await nextTick()
    expect(active()).toBe('show')
  })

  it('container removed in the update: the first control after its previous sibling (its old place)', async () => {
    const { c } = setup('<button id="before"></button><section><button id="lead"></button><div id="c"><button></button></div><!--v-if--></section>')
    rescueFocus(c)
    // The update removes the container, replaces the placeholder after it with "Show" and adds a
    // control after the section. "Show" took the container's place; the late one is further on.
    const section = c.parentElement!
    c.remove()
    section.replaceChild(btn('show'), section.lastChild!)
    section.after(btn('late'))
    await nextTick()
    expect(active()).toBe('show')
  })

  it('no previous sibling: at or after its next sibling', async () => {
    const { c } = setup('<section><div id="c"><button></button></div><p id="note">note</p></section>')
    rescueFocus(c)
    const section = c.parentElement!
    c.remove()
    document.getElementById('note')!.append(btn('show')) // inside the next sibling
    section.after(btn('late'))
    await nextTick()
    expect(active()).toBe('show')
  })

  it('no sibling left: the first control after its parent, else the last one before it', async () => {
    const { c } = setup('<button id="before"></button><section><div id="c"><button></button></div></section>')
    rescueFocus(c)
    const section = c.parentElement!
    c.remove()
    section.after(btn('late'))
    await nextTick()
    expect(active()).toBe('late')
  })

  it('`prefer` hidden at close time but shown by the update: it still wins (over going back)', async () => {
    const { c, $ } = setup('<button id="opener" style="display: none"></button><button id="before"></button><div id="c"><button></button></div>')
    rescueFocus(c, $('opener'))
    expect(active()).not.toBe('opener')
    $('opener')!.style.display = '' // the update shows the opener again
    await nextTick()
    expect(active()).toBe('opener')
  })

  it('the focus moved somewhere on its own meanwhile: left there', async () => {
    const { c } = setup('<button id="before"></button><div id="c"><button></button></div>')
    rescueFocus(c)
    const auto = btn('auto')
    document.body.append(auto)
    auto.focus()
    await nextTick()
    expect(active()).toBe('auto')
  })
})

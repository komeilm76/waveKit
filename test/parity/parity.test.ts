import { describe, expect, it } from 'vitest'
import { contracts } from './contracts.ts'
import { renderReactCase, renderVue } from './harness.ts'

describe.each(contracts)('$name: Vue and React render the same DOM', (contract) => {
  it.each(contract.cases)('$name', async (c) => {
    const vue = await renderVue(contract, c)
    const react = await renderReactCase(contract, c)
    expect(vue).not.toBe('<null>')
    expect(react).toBe(vue)
  })
})

import { describe, expect, it } from 'vitest'
import {
  auditContrast,
  createColorScheme,
  decodeTheme,
  defaultSeeds,
  dtcgColor,
  dtcgDimension,
  encodeTheme,
  figmaColor,
  figmaColorName,
  fontStack,
  getPreset,
  parseShadows,
  passesContrast,
  radiusScale,
  reconcileFigmaVariables,
  resolveThemeOptions,
  shapeCssVars,
  themePresets,
  themeToCss,
  toDesignTokens,
  toFigmaVariables,
  type FigmaLocalVariables,
} from '../src/index.ts'

describe('radiusScale / roundness', () => {
  it('is the default scale at 1 and keeps none/full fixed', () => {
    expect(radiusScale(1).md).toBe('12px')
    expect(radiusScale(0)).toMatchObject({ none: '0px', md: '0px', xl: '0px', full: '9999px' })
    expect(radiusScale(2).md).toBe('24px')
  })
  it('clamps out-of-range and non-finite input', () => {
    expect(radiusScale(5).md).toBe('24px')
    expect(radiusScale(-1).md).toBe('0px')
    expect(radiusScale(Number.NaN).md).toBe('12px')
  })
  it('flows into shapeCssVars and themeToCss', () => {
    expect(shapeCssVars(0.5)['--wk-radius-lg']).toBe('8px')
    expect(themeToCss({ roundness: 0 })).toContain('--wk-radius-md: 0px')
    expect(themeToCss({ fonts: { sans: 'Vazirmatn, sans-serif' } })).toContain('--wk-font-sans: Vazirmatn, sans-serif')
  })
})

describe('presets', () => {
  it('have unique ids and are found case-insensitively', () => {
    const ids = themePresets.map((p) => p.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(getPreset(' OCEAN ')?.name).toBe('Ocean')
    expect(getPreset('nope')).toBeUndefined()
  })
  it.each(themePresets.map((p) => [p.id, p] as const))('%s meets WCAG AA in light and dark', (_id, preset) => {
    for (const mode of ['light', 'dark'] as const) {
      const failures = auditContrast(preset.options.seeds, mode).filter((c) => !c.pass)
      expect(failures, `${mode}: ${JSON.stringify(failures)}`).toEqual([])
    }
  })
  it('resolveThemeOptions merges seeds key by key', () => {
    const o = resolveThemeOptions('forest', { seeds: { primary: '#ff0000' }, roundness: 2 })
    expect(o.seeds).toMatchObject({ primary: '#ff0000', tertiary: '#b45309' })
    expect(o.roundness).toBe(2)
    expect(o.motion).toBe('standard')
    expect(resolveThemeOptions(undefined, {}).seeds).toEqual({})
    expect(resolveThemeOptions('mono').fonts?.display).toContain('JetBrains')
  })
})

describe('auditContrast', () => {
  it('checks text at 4.5 and outlines at 3', () => {
    const checks = auditContrast(defaultSeeds, 'light')
    expect(checks.find((c) => c.foreground === 'on-primary')).toMatchObject({ required: 4.5, kind: 'text' })
    expect(checks.find((c) => c.foreground === 'outline')).toMatchObject({ required: 3, kind: 'ui' })
    expect(checks.length).toBeGreaterThan(20)
    expect(passesContrast()).toBe(true)
  })
  it('stays accessible even for extreme seeds (tones are fixed, not the raw seed)', () => {
    expect(passesContrast({ primary: '#ffff00' })).toBe(true)
    expect(passesContrast({ primary: '#000000', neutral: '#ffffff' })).toBe(true)
  })
})

describe('share encode/decode', () => {
  it('round-trips compactly', () => {
    const opts = { seeds: { primary: '#ff0066' }, roundness: 1.5, motion: 'standard' as const, fonts: { sans: "'Vazirmatn', sans-serif" } }
    const code = encodeTheme(opts)
    expect(code).toMatch(/^[\w-]+$/)
    expect(decodeTheme(code)).toEqual(opts)
    expect(decodeTheme(encodeTheme({}))).toEqual({})
  })
  it('omits defaults', () => {
    expect(decodeTheme(encodeTheme({ roundness: 1, motion: 'expressive' }))).toEqual({})
  })
  it('handles non-ASCII font names', () => {
    const code = encodeTheme({ fonts: { sans: 'Noto Sans Arabic' } })
    expect(decodeTheme(code)?.fonts?.sans).toBe('Noto Sans Arabic')
  })
  it('rejects malformed or hostile input without throwing', () => {
    expect(decodeTheme('')).toBeNull()
    expect(decodeTheme('not base64!')).toBeNull()
    expect(decodeTheme('a'.repeat(5000))).toBeNull()
    expect(decodeTheme(btoa('{"v":2}'))).toBeNull()
    expect(decodeTheme(btoa('nope'))).toBeNull()
    const evil = btoa(JSON.stringify({ v: 1, s: { primary: 'red;}body{x', secondary: '#12345g', tertiary: '#abcdef' }, r: 99, m: 'wild', f: { sans: 'x;}</style>' } }))
      .replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
    expect(decodeTheme(evil)).toEqual({ seeds: { tertiary: '#abcdef' }, roundness: 2 })
  })
})

describe('DTCG export', () => {
  it('converts primitives', () => {
    expect(dtcgColor('#FF0000')).toEqual({ colorSpace: 'srgb', components: [1, 0, 0], hex: '#ff0000' })
    expect(dtcgColor('#000000', 0.14).alpha).toBe(0.14)
    expect(dtcgDimension('1.5rem')).toEqual({ value: 1.5, unit: 'rem' })
    expect(dtcgDimension('12px')).toEqual({ value: 12, unit: 'px' })
    expect(() => dtcgDimension('1em')).toThrow()
    expect(fontStack("'Inter var', Inter, sans-serif")).toEqual(['Inter var', 'Inter', 'sans-serif'])
  })
  it('parses layered shadows', () => {
    const [a, b] = parseShadows('0 1px 2px 0 rgb(0 0 0 / 0.14), 0 1px 3px 1px rgb(0 0 0 / 0.08)')
    expect(a).toMatchObject({ offsetX: { value: 0, unit: 'px' }, offsetY: { value: 1, unit: 'px' }, blur: { value: 2, unit: 'px' }, spread: { value: 0, unit: 'px' } })
    expect((b as { color: { alpha: number } }).color.alpha).toBe(0.08)
    expect(parseShadows('none')).toEqual([])
  })
  it('produces a typed, mode-specific document', () => {
    const light = toDesignTokens({}, 'light') as Record<string, any>
    const dark = toDesignTokens({}, 'dark') as Record<string, any>
    const scheme = createColorScheme(defaultSeeds, 'dark')
    expect(light.color.$type).toBe('color')
    expect(dark.color.surface.$value.hex).toBe(scheme.surface)
    expect(light.color.surface.$value.hex).not.toBe(dark.color.surface.$value.hex)
    expect(light.radius.md.$value).toEqual({ value: 12, unit: 'px' })
    expect(light.space['0_5'].$value).toEqual({ value: 2, unit: 'px' })
    expect(light.font.family.sans.$value[0]).toBe('Inter var')
    expect(light.typography['body-md'].$value).toMatchObject({ fontFamily: '{font.family.sans}', fontWeight: 400, fontSize: { value: 0.875, unit: 'rem' } })
    expect(light.typography['display-lg'].$value.fontFamily).toBe('{font.family.display}')
    expect(light.motion.easing.standard.$value).toEqual([0.2, 0, 0, 1])
    expect(light.motion.easing.linear.$value).toEqual([0, 0, 1, 1])
    expect(light.motion.duration.medium2.$value).toEqual({ value: 300, unit: 'ms' })
    expect(light.motion.spring['fast-spatial'].$extensions['dev.wavekit']).toMatchObject({ dampingRatio: 0.6, stiffness: 800 })
    expect(light.shadow['1'].$value).toHaveLength(2)
    expect(light.shadow['0']).toBeUndefined()
  })
  it('respects theme options', () => {
    const t = toDesignTokens({ roundness: 0, motion: 'standard', seeds: { primary: '#e11d48' } }) as Record<string, any>
    expect(t.radius.xl.$value.value).toBe(0)
    expect(t.motion.spring['fast-spatial'].$extensions['dev.wavekit'].dampingRatio).toBe(0.9)
    expect(t.color.primary.$value.hex).toBe(createColorScheme({ ...defaultSeeds, primary: '#e11d48' }, 'light').primary)
  })
  it('every token has a $type in scope (no untyped tokens)', () => {
    const walk = (node: Record<string, unknown>, inherited?: string): void => {
      const type = (node.$type as string | undefined) ?? inherited
      if ('$value' in node) {
        expect(type, JSON.stringify(node)).toBeTruthy()
        return
      }
      for (const [k, v] of Object.entries(node)) if (!k.startsWith('$') && v && typeof v === 'object') walk(v as Record<string, unknown>, type)
    }
    walk(toDesignTokens())
  })
})

describe('Figma variables export', () => {
  const body = toFigmaVariables()
  it('names colour roles into folders', () => {
    expect(figmaColorName('primary')).toBe('color/primary')
    expect(figmaColorName('on-primary-container')).toBe('color/on-primary/container')
    expect(figmaColorName('surface-container-high')).toBe('color/surface/container-high')
    expect(figmaColorName('on-surface-variant')).toBe('color/on-surface/variant')
    expect(figmaColor('#ff8000')).toEqual({ r: 1, g: 0.502, b: 0, a: 1 })
  })
  it('creates three collections and Light/Dark modes', () => {
    expect(body.variableCollections.map((c) => c.name)).toEqual(['WaveKit Color', 'WaveKit Shape', 'WaveKit Type'])
    expect(body.variableModes.filter((m) => m.variableCollectionId === 'col:color').map((m) => m.name)).toEqual(['Light', 'Dark'])
    expect(toFigmaVariables({}, 'Acme').variableCollections[0]!.name).toBe('Acme Color')
  })
  it('gives every colour a light and a dark value', () => {
    const colors = body.variables.filter((v) => v.resolvedType === 'COLOR')
    expect(colors.length).toBe(Object.keys(createColorScheme(defaultSeeds, 'light')).length)
    for (const v of colors) {
      const modes = body.variableModeValues.filter((mv) => mv.variableId === v.id).map((mv) => mv.modeId)
      expect(modes).toEqual(['mode:light', 'mode:dark'])
    }
  })
  it('respects Figma limits: unique names per collection, no . { } in names, ≤ 5000 vars', () => {
    const seen = new Set<string>()
    for (const v of body.variables) {
      const key = `${v.variableCollectionId}/${v.name}`
      expect(seen.has(key), key).toBe(false)
      seen.add(key)
      expect(v.name).not.toMatch(/[.{}]/)
    }
    expect(body.variables.length).toBeLessThan(5000)
    expect(JSON.stringify(body).length).toBeLessThan(4 * 1024 * 1024)
  })
  it('sets scopes and Dev Mode code syntax', () => {
    const md = body.variables.find((v) => v.name === 'radius/md')!
    expect(md).toMatchObject({ resolvedType: 'FLOAT', scopes: ['CORNER_RADIUS'], codeSyntax: { WEB: 'var(--wk-radius-md)' } })
    const onPrimary = body.variables.find((v) => v.name === 'color/on-primary')!
    expect(onPrimary.scopes).toContain('TEXT_FILL')
    expect(body.variables.find((v) => v.name === 'color/outline')!.scopes).toEqual(['STROKE_COLOR'])
    expect(body.variables.some((v) => v.name === 'radius/full')).toBe(false)
    const size = body.variables.find((v) => v.name === 'body/md/size')!
    expect(body.variableModeValues.find((mv) => mv.variableId === size.id)!.value).toBe(14)
    const fam = body.variables.find((v) => v.name === 'family/sans')!
    expect(body.variableModeValues.find((mv) => mv.variableId === fam.id)!.value).toBe('Inter var')
  })
  it('reconciles against existing variables (idempotent push)', () => {
    const local: FigmaLocalVariables = {
      variableCollections: {
        'VariableCollectionId:1:1': { id: 'VariableCollectionId:1:1', name: 'WaveKit Color', modes: [{ modeId: '1:0', name: 'Light' }, { modeId: '1:1', name: 'Dark' }] },
        'VariableCollectionId:9:9': { id: 'VariableCollectionId:9:9', name: 'WaveKit Shape', modes: [{ modeId: '9:0', name: 'Mode 1' }], remote: true },
      },
      variables: {
        'VariableID:1:2': { id: 'VariableID:1:2', name: 'color/primary', variableCollectionId: 'VariableCollectionId:1:1' },
      },
    }
    const r = reconcileFigmaVariables(body, local)
    // Color collection exists → not re-created; remote Shape collection is ignored → created
    expect(r.variableCollections.map((c) => c.name)).toEqual(['WaveKit Shape', 'WaveKit Type'])
    expect(r.variableModes.find((m) => m.name === 'Dark')).toMatchObject({ action: 'UPDATE', id: '1:1', variableCollectionId: 'VariableCollectionId:1:1' })
    expect(r.variableModes.find((m) => m.name === 'Light')).toMatchObject({ action: 'UPDATE', id: '1:0' })
    const primary = r.variables.find((v) => v.name === 'color/primary')!
    expect(primary).toMatchObject({ action: 'UPDATE', id: 'VariableID:1:2' })
    expect(primary.resolvedType).toBeUndefined()
    const secondary = r.variables.find((v) => v.name === 'color/secondary')!
    expect(secondary).toMatchObject({ action: 'CREATE', variableCollectionId: 'VariableCollectionId:1:1' })
    expect(r.variableModeValues.filter((mv) => mv.variableId === 'VariableID:1:2').map((mv) => mv.modeId)).toEqual(['1:0', '1:1'])
  })
  it('reconciling against an empty file is a no-op', () => {
    expect(reconcileFigmaVariables(body, { variableCollections: {}, variables: {} })).toEqual(body)
  })
})

// @vitest-environment node
/**
 * Every component must render on the server (Next.js/Remix): no `window`/`document` access during
 * render, portals deferred until mount, and stable markup for hydration.
 */
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import * as W from '../../src/index.ts'

const cases: Array<[string, React.ReactElement]> = [
  ['WThemeProvider', <W.WThemeProvider preset="ocean">App</W.WThemeProvider>],
  ['WButton', <W.WButton>Save</W.WButton>],
  ['WSpinner', <W.WSpinner label="Loading" />],
  ['WAspectRatio', <W.WAspectRatio ratio="16:9" />],
  ['WSwitch', <W.WSwitch label="Wi-Fi" defaultChecked />],
  ['WCheckbox', <W.WCheckbox label="Accept" indeterminate />],
  ['WRadioGroup', <W.WRadioGroup label="Size" defaultValue="a"><W.WRadio value="a" label="A" /></W.WRadioGroup>],
  ['WTextField', <W.WTextField label="Name" clearable defaultValue="Ada" />],
  ['WSlider', <W.WSlider label="Volume" defaultValue={30} ticks step={10} />],
  ['WTabs', <W.WTabs items={[{ value: 'a', label: 'A' }]} panels={{ a: 'Panel' }} />],
  ['WDialog', <W.WDialog defaultOpen title="Hi" activator={(p) => <button {...p}>Open</button>}>Body</W.WDialog>],
  ['WTooltip', <W.WTooltip text="Tip"><button>i</button></W.WTooltip>],
  ['WCard', <W.WCard tilt interactive>Card</W.WCard>],
  ['WGlass', <W.WGlass>Glass</W.WGlass>],
  ['WTransition', <W.WTransition show><p>Hi</p></W.WTransition>],
  ['WDivider', <W.WDivider label="or" />],
  ['WBadge', <W.WBadge content={3}>x</W.WBadge>],
  ['WAvatar', <W.WAvatar name="Ada Lovelace" src="a.jpg" />],
  ['WProgress', <W.WProgress type="circular" wavy indeterminate />],
  ['WChip', <W.WChip variant="input" label="Tag" />],
]

describe('server rendering', () => {
  it('runs without a DOM', () => {
    expect(typeof window).toBe('undefined')
  })
  it.each(cases)('%s renders to a string', (_, el) => {
    const html = renderToString(el)
    expect(html.length).toBeGreaterThan(0)
  })
  it('portalled surfaces are not rendered on the server (no hydration mismatch)', () => {
    expect(renderToString(<W.WDialog defaultOpen title="Hi">Body</W.WDialog>)).not.toContain('role="dialog"')
  })
})

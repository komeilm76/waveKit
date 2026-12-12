import { defineComponent } from 'vue'
import { provideGlassSurface } from '../composables/useGlass.ts'

/**
 * Marks only its children as sitting on (or off) a glass surface — see `GLASS_SURFACE_KEY`.
 *
 * A floating layer (WMenu, WDialog) renders its trigger (`activator` slot) and its panel from the
 * same component. Vue resolves `inject` along the rendered tree, so a top-level
 * `provideGlassSurface` there would also reach the trigger, which sits on the page (or on the bar it
 * was placed in), not on the panel: a glass button that opens a glass menu would lose its glass, and
 * one in a glass toolbar that opens an opaque menu would gain it. Wrapping the panel alone keeps the
 * trigger on the surface it really sits on.
 */
export const GlassSurface = defineComponent({
  name: 'WkGlassSurface',
  props: { on: { type: Boolean, required: true } },
  setup(props, { slots }) {
    provideGlassSurface(() => props.on)
    return () => slots.default?.()
  },
})

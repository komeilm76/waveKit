import { getCurrentInstance, inject, onMounted, ref, ssrContextKey, type Ref } from 'vue'

/**
 * Whether teleported content may render yet (internal; used by every overlay).
 *
 * Teleporting to `body` cannot hydrate: during SSR, Vue collects teleported HTML separately
 * (`ctx.teleports`), and on the client `body` also contains the server-rendered app, so hydration
 * cannot locate the teleport's start anchor ("Hydration node mismatch"). So while a component is
 * **being hydrated**, its teleported part is skipped (on the server too, the `v-if` renders only a
 * comment) and rendered right after mount instead.
 *
 * Plain client mounts (`createApp`) render immediately, exactly as before, so initial focus,
 * `aria-describedby` targets and live regions exist synchronously.
 *
 * Hydration detection: Vue's `hydrateNode` assigns `vnode.el` to the existing DOM node *before*
 * calling `mountComponent`, so a non-null `vnode.el` during `setup()` means "hydrating". On the
 * server (detected via the SSR context Vue provides, not via `window`, which DOM-shimmed servers
 * and test environments define) the branch is skipped, so server output and hydration agree.
 */
export function useClientTeleport(): Readonly<Ref<boolean>> {
  return useClientSettled()
}

/**
 * Internal: `false` on the server and while this component is being hydrated, `true` after mount
 * (and from the start for plain client mounts). Gate any markup that depends on the browser
 * (window size, feature support) behind it so server output and hydration agree.
 */
export function useClientSettled(): Readonly<Ref<boolean>> {
  const instance = getCurrentInstance()
  const isServer = typeof window === 'undefined' || (instance != null && inject(ssrContextKey, null) != null)
  const hydrating = !isServer && instance?.vnode.el != null
  const ready = ref(!isServer && !hydrating)
  if (!ready.value && instance) onMounted(() => (ready.value = true))
  return ready
}

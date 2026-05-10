import { lazy, type ComponentType, type LazyExoticComponent } from 'react'
import { loadRemote, registerRemotes } from '@module-federation/runtime'
import type { MfeProps } from 'mfe-contract'
import type { MfeEntry } from './mfe.config'

const lazyCache = new Map<string, LazyExoticComponent<ComponentType<MfeProps>>>()

/**
 * Returns a lazy-loaded React component for the given federated module string
 * (e.g. "customers/CustomersApp"). The module is resolved at runtime via the
 * federation registry that main.tsx set up from the runtime manifest, so this
 * shell doesn't need to know any MFE module strings at build time.
 *
 * Each lazy component is cached so it has a stable identity across renders.
 */
export function getLazyMfe(
    module: string,
): LazyExoticComponent<ComponentType<MfeProps>> {
    let lazyComp = lazyCache.get(module)
    if (!lazyComp) {
        lazyComp = lazy(async () => {
            const m = (await loadRemote(module)) as
                | { default: ComponentType<MfeProps> }
                | ComponentType<MfeProps>
                | null
            if (!m) {
                throw new Error(`Federated module "${module}" failed to load`)
            }
            const def = (m as { default?: ComponentType<MfeProps> }).default
            return {
                default: (def ?? (m as ComponentType<MfeProps>)),
            }
        })
        lazyCache.set(module, lazyComp)
    }
    return lazyComp
}

/**
 * Reset every layer that caches a failed MFE load so the next render actually
 * re-fetches the remote. Without this, a "Retry" click does nothing visible:
 *
 *   1. React.lazy caches rejections forever → drop from lazyCache.
 *   2. @module-federation/runtime caches the entry-loading promise in
 *      globalThis.__GLOBAL_LOADING_REMOTE_ENTRY__[name:entry]. A rejected
 *      promise sits there and every next loadRemote() reuses it without
 *      re-fetching. removeRemote() *tries* to clear this but skips the
 *      cleanup branch when the failure path leaves the Module under-populated,
 *      so we delete it ourselves as a belt-and-suspenders measure.
 *   3. The remote registration itself can be in a poisoned state →
 *      registerRemotes with force:true to re-register (which also runs
 *      removeRemote internally for any module-instance cleanup that is safe).
 */
export function retryMfe(mfe: Pick<MfeEntry, 'key' | 'module' | 'entry'>): void {
    lazyCache.delete(mfe.module)

    type LoadingCache = Record<string, unknown>
    const loadingCache = (globalThis as { __GLOBAL_LOADING_REMOTE_ENTRY__?: LoadingCache })
        .__GLOBAL_LOADING_REMOTE_ENTRY__
    if (loadingCache) {
        for (const key of Object.keys(loadingCache)) {
            // uniqueKey shape is `${name}:${entry}` (see composeKeyWithSeparator)
            if (key.includes(mfe.key) || key.includes(mfe.entry)) {
                delete loadingCache[key]
            }
        }
    }

    // The browser's dynamic-import cache keys by exact URL, so re-attempting
    // the same entry replays its cached failure. Appending a timestamp gives
    // the browser a "new" URL each retry and forces a fresh fetch.
    // Use _mf_retry (not "t") because Vite reserves ?t= for its HMR cache-buster.
    const bustedEntry = `${mfe.entry}${mfe.entry.includes('?') ? '&' : '?'}_mf_retry=${Date.now()}`
    registerRemotes(
        [{ name: mfe.key, entry: bustedEntry, type: 'module' }],
        { force: true },
    )
}

import { lazy, type ComponentType, type LazyExoticComponent } from 'react'
import { loadRemote, registerRemotes } from '@module-federation/runtime'
import type { MfeProps } from 'mfe-contract'
import type { MfeEntry } from './mfe.config'

const lazyCache = new Map<string, LazyExoticComponent<ComponentType<MfeProps>>>()

/**
 * Build a fresh React.lazy bound to a federation module. This is the only
 * place `lazy()` is called, and it's always invoked outside of render —
 * either from registerMfeLazy() at module-init time, or from retryMfe()
 * inside a user-triggered event handler.
 */
function createLazy(module: string): LazyExoticComponent<ComponentType<MfeProps>> {
    return lazy(async () => {
        const m = (await loadRemote(module)) as
            | { default: ComponentType<MfeProps> }
            | ComponentType<MfeProps>
            | null
        if (!m) {
            throw new Error(`Federated module "${module}" failed to load`)
        }
        const def = (m as { default?: ComponentType<MfeProps> }).default
        return { default: def ?? (m as ComponentType<MfeProps>) }
    })
}

/**
 * Pre-create the lazy component for an MFE. Call this once per MFE at
 * startup (after the manifest is fetched, before App renders) so MfeHost
 * can do a pure lookup with no React.lazy call in its render path.
 */
export function registerMfeLazy(module: string): void {
    if (!lazyCache.has(module)) {
        lazyCache.set(module, createLazy(module))
    }
}

/**
 * Lookup the lazy component for a module. Pure cache read — no side
 * effects, no React.lazy call. Throws if the module wasn't registered.
 */
export function getLazyMfe(
    module: string,
): LazyExoticComponent<ComponentType<MfeProps>> {
    const cached = lazyCache.get(module)
    if (!cached) {
        throw new Error(`MFE module "${module}" was not registered`)
    }
    return cached
}

/**
 * Reset every layer that caches a failed MFE load so the next render
 * actually re-fetches the remote. See the inline notes for each layer.
 */
export function retryMfe(mfe: Pick<MfeEntry, 'key' | 'module' | 'entry'>): void {
    // 1. React.lazy caches rejections forever — replace with a fresh lazy.
    lazyCache.set(mfe.module, createLazy(mfe.module))

    // 2. @module-federation/runtime caches the entry-loading promise in
    //    globalThis.__GLOBAL_LOADING_REMOTE_ENTRY__[name:entry]. A rejected
    //    promise sits there and every next loadRemote() reuses it.
    type LoadingCache = Record<string, unknown>
    const loadingCache = (globalThis as { __GLOBAL_LOADING_REMOTE_ENTRY__?: LoadingCache })
        .__GLOBAL_LOADING_REMOTE_ENTRY__
    if (loadingCache) {
        for (const key of Object.keys(loadingCache)) {
            if (key.includes(mfe.key) || key.includes(mfe.entry)) {
                delete loadingCache[key]
            }
        }
    }

    // 3. The browser's dynamic-import cache keys by exact URL; appending a
    //    timestamp gives a "new" URL each retry so the import is re-fetched.
    //    Use _mf_retry (not "t") because Vite reserves ?t= for its HMR buster.
    const bustedEntry = `${mfe.entry}${mfe.entry.includes('?') ? '&' : '?'}_mf_retry=${Date.now()}`

    // 4. Re-register the remote with force:true. This invokes removeRemote()
    //    inside the federation runtime, which clears host.moduleCache for
    //    this remote so the next loadRemote() creates a fresh Module instance.
    registerRemotes(
        [{ name: mfe.key, entry: bustedEntry, type: 'module' }],
        { force: true },
    )
}

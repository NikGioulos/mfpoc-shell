import { lazy, type ComponentType, type LazyExoticComponent } from 'react'
import { loadRemote } from '@module-federation/runtime'
import type { MfeProps } from 'mfe-contract'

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

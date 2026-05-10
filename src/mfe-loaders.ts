import { lazy, type ComponentType, type LazyExoticComponent } from 'react'
import type { MfeProps } from 'mfe-contract'

type Loader = () => Promise<{ default: ComponentType<MfeProps> }>

/**
 * `@module-federation/vite`'s dev-mode transform sometimes resolves to a
 * "remote proxy" component (a function) instead of `{ default: Component }`.
 * Normalize so React.lazy always sees the expected shape.
 */
const normalize = <T>(m: unknown): { default: T } => {
    const mod = m as { default?: T } | T
    const def = (mod as { default?: T })?.default
    return { default: (def ?? mod) as T }
}

/**
 * Static `import()` specifiers must be literal strings so the federation plugin
 * can rewrite them at build time. Adding a new MFE = one entry here keyed by
 * the same `module` string used in mfe.config.ts.
 */
export const loaders: Record<string, Loader> = {
    'customers/CustomersApp': () => import('customers/CustomersApp').then(normalize<ComponentType<MfeProps>>),
    'orders/OrdersApp': () => import('orders/OrdersApp').then(normalize<ComponentType<MfeProps>>),
    'billing/BillingApp': () => import('billing/BillingApp').then(normalize<ComponentType<MfeProps>>),
}

/**
 * Pre-created lazy components, one per MFE. Defined at module scope so each
 * component has a stable identity — creating these inside a render would
 * remount the subtree on every memo invalidation.
 */
export const lazyMfes: Record<string, LazyExoticComponent<ComponentType<MfeProps>>> =
    Object.fromEntries(
        Object.entries(loaders).map(([key, load]) => [key, lazy(load)]),
    )

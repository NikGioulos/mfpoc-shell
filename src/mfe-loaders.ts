import { lazy, type ComponentType, type LazyExoticComponent } from 'react'
import type { MfeProps } from 'mfe-contract'

type Loader = () => Promise<{ default: ComponentType<MfeProps> }>

/**
 * Static `import()` specifiers must be literal strings so the federation plugin
 * can rewrite them at build time. Adding a new MFE = one entry here keyed by
 * the same `module` string used in mfe.config.ts.
 */
export const loaders: Record<string, Loader> = {
    'customers/CustomersApp': () => import('customers/CustomersApp'),
    'orders/OrdersApp': () => import('orders/OrdersApp'),
    'billing/BillingApp': () => import('billing/BillingApp'),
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

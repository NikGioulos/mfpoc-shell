import type { ComponentType } from 'react'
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

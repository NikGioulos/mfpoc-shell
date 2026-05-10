/**
 * Single source of truth for MFEs the shell hosts.
 * Adding a new MFE = add one entry here, then restart the shell.
 *
 * - `key` becomes the federation remote name and must match the remote's `name` in its vite.config.ts.
 * - `module` is the federated import specifier: "<key>/<exposedName>".
 * - `path` is the route prefix; the MFE is mounted under `${path}/*`.
 */

export type MfeEntry = {
    key: string
    label: string
    path: string
    remoteUrl: string
    module: string
}

export const mfes: MfeEntry[] = [
    {
        key: 'customers',
        label: 'Customers',
        path: '/customers',
        remoteUrl: 'http://localhost:5001/assets/remoteEntry.js',
        module: 'customers/CustomersApp',
    },
    {
        key: 'orders',
        label: 'Orders',
        path: '/orders',
        remoteUrl: 'http://localhost:5002/assets/remoteEntry.js',
        module: 'orders/OrdersApp',
    },
    {
        key: 'billing',
        label: 'Billing',
        path: '/billing',
        remoteUrl: 'http://localhost:5003/assets/remoteEntry.js',
        module: 'billing/BillingApp',
    },
]

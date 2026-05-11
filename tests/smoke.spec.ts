import { test, expect } from '@playwright/test'

/**
 * End-to-end smoke tests for the shell + MFE integration.
 *
 * The current dev user (hardcoded in AppContext.tsx) has:
 *   - permissions: ['customers.read', 'orders.read']
 * so billing is hidden in the nav and 403'd on direct access.
 */

// Pre-set a mandator in localStorage before each test so MfeHost doesn't
// block on the "pick a mandator" gate. The mandator gating test overrides
// this by clearing localStorage itself.
test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
        window.localStorage.setItem(
            'selectedMandator',
            JSON.stringify({ id: '001', name: 'Switzerland' }),
        )
    })
})

test.describe('shell + nav', () => {
    test('header and nav are visible on root', async ({ page }) => {
        await page.goto('/')
        await expect(page.getByRole('heading', { name: 'My Shell' })).toBeVisible()
        await expect(page.getByRole('link', { name: 'Customers' })).toBeVisible()
        await expect(page.getByRole('link', { name: 'Orders' })).toBeVisible()
    })

    test('nav hides MFEs the user lacks permission for', async ({ page }) => {
        await page.goto('/')
        await expect(page.getByRole('link', { name: 'Billing' })).toHaveCount(0)
    })
})

test.describe('federation loading', () => {
    test('Customers MFE renders with shell-provided user', async ({ page }) => {
        await page.goto('/')
        await page.getByRole('link', { name: 'Customers' }).click()
        await expect(page.getByRole('heading', { name: 'Customers Module' })).toBeVisible()
        await expect(page.getByText('Logged user: john.doe')).toBeVisible()
    })

    test('Orders MFE renders and its nested routes work', async ({ page }) => {
        await page.goto('/')
        await page.getByRole('link', { name: 'Orders' }).click()
        await expect(page.getByRole('heading', { name: 'Orders Module' })).toBeVisible()
        await expect(page.getByRole('heading', { name: 'Orders List' })).toBeVisible()

        await page.getByRole('link', { name: 'Order #123' }).click()
        await expect(page.getByText('Order Details')).toBeVisible()
    })
})

test.describe('permission gating', () => {
    test('direct nav to a forbidden route shows 403 inline, header stays', async ({ page }) => {
        await page.goto('/billing')
        await expect(page.getByRole('heading', { name: /403/i })).toBeVisible()
        await expect(page.getByText('billing.read')).toBeVisible()
        // Header still visible — the boundary is the route element, not the whole tree
        await expect(page.getByRole('heading', { name: 'My Shell' })).toBeVisible()
    })
})

test.describe('mandator gating', () => {
    test('MFE shows "pick a mandator" prompt when none is selected', async ({ page }) => {
        // Override the beforeEach: clear any persisted selection
        await page.addInitScript(() => {
            window.localStorage.removeItem('selectedMandator')
        })

        await page.goto('/customers')

        await expect(page.getByText(/Pick a mandator/i)).toBeVisible()
        // Shell chrome still visible
        await expect(page.getByRole('heading', { name: 'My Shell' })).toBeVisible()
        // The MFE itself didn't render — no "Customers Module" heading
        await expect(page.getByRole('heading', { name: 'Customers Module' })).toHaveCount(0)
    })
})

test.describe('offline-MFE resilience', () => {
    test('shows "temporarily unavailable" with Retry when an MFE entry fails', async ({ page }) => {
        // Block all traffic to the customers MFE before navigating
        await page.route('http://localhost:5001/**', route => route.abort())

        await page.goto('/')
        await page.getByRole('link', { name: 'Customers' }).click()

        await expect(
            page.getByRole('heading', { name: /Customers is temporarily unavailable/i }),
        ).toBeVisible({ timeout: 15_000 })
        await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible()

        // Header and nav should still be visible — only the MFE area is in error
        await expect(page.getByRole('heading', { name: 'My Shell' })).toBeVisible()
        await expect(page.getByRole('link', { name: 'Orders' })).toBeVisible()
    })
})

import { defineConfig, devices } from '@playwright/test'

/**
 * The shell is the integration point, so end-to-end smoke tests live here.
 * webServer starts all 4 apps in dev mode and waits for each port. If you
 * already have them running locally (e.g. via `npm run dev` in each repo),
 * reuseExistingServer skips the auto-start.
 *
 * Cross-repo paths (../mfe-customers, etc.) assume the standard layout
 * with all repos as siblings of `shell/`. In CI, clone the four repos
 * into the same parent directory before running tests.
 */
export default defineConfig({
    testDir: './tests',
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 2 : 0,
    workers: process.env.CI ? 1 : undefined,
    reporter: 'list',
    use: {
        baseURL: 'http://localhost:5000',
        trace: 'on-first-retry',
    },
    projects: [
        {
            name: 'chromium',
            use: { ...devices['Desktop Chrome'] },
        },
    ],
    webServer: [
        {
            command: 'npm run dev --prefix ../mfe-customers',
            url: 'http://localhost:5001/remoteEntry.js',
            reuseExistingServer: !process.env.CI,
            timeout: 120_000,
        },
        {
            command: 'npm run dev --prefix ../mfe-orders',
            url: 'http://localhost:5002/remoteEntry.js',
            reuseExistingServer: !process.env.CI,
            timeout: 120_000,
        },
        {
            command: 'npm run dev --prefix ../mfe-billing',
            url: 'http://localhost:5003/remoteEntry.js',
            reuseExistingServer: !process.env.CI,
            timeout: 120_000,
        },
        {
            command: 'npm run dev',
            url: 'http://localhost:5000',
            reuseExistingServer: !process.env.CI,
            timeout: 120_000,
        },
    ],
})

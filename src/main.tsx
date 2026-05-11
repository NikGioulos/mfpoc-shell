import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerRemotes } from '@module-federation/runtime'
import './index.css'
import App from './App.tsx'
import { registerMfeLazy } from './mfe-loaders'
import { subscribe as subscribeAudit } from './audit'
import type { MfeManifest } from './mfe.config'

/*
The manifest URL is environment-specific (VITE_MFE_MANIFEST_URL):
  - dev:  /mfe-manifest.json (static file in shell/public)
  - prod: a backend endpoint returning the same JSON shape, which can vary
          the manifest per user / tenant / feature flag at request time.

The shell doesn't care which is in use — same fetch, same shape. Adding an
MFE in dev = edit the JSON. Adding in prod = update the backend response.
 */
const manifestUrl = import.meta.env.VITE_MFE_MANIFEST_URL
if (!manifestUrl) {
    throw new Error('VITE_MFE_MANIFEST_URL is not set')
}

const manifest: MfeManifest = await fetch(manifestUrl).then(r => {
    if (!r.ok) throw new Error(`Failed to fetch ${manifestUrl}: ${r.status}`)
    return r.json()
})

registerRemotes(
    manifest.mfes.map(m => ({
        name: m.key,
        entry: m.entry,
        type: 'module',
    })),
    { force: true },
)

// Pre-create one React.lazy per MFE so MfeHost's render is a pure cache lookup.
manifest.mfes.forEach(m => registerMfeLazy(m.module))

// Audit-bus consumer for development. Production would also wire up a real
// audit / metrics backend by adding more subscribers — adding a consumer is
// shell-only; no MFE change is needed.
subscribeAudit(event => {
    // Dev: console consumer.
    // eslint-disable-next-line no-console
    console.log('[audit]', event.type, event.payload ?? {}, new Date(event.ts).toISOString())
    // Prod: wire up the real audit backend, metrics service, etc.
    // fetch('/api/audit', { method: 'POST', body: JSON.stringify(event) })
})

createRoot(document.getElementById('root')!).render(
    <StrictMode>
        <App manifest={manifest} />
    </StrictMode>,
)

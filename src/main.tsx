import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerRemotes } from '@module-federation/runtime'
import './index.css'
import App from './App.tsx'
import type { MfeManifest } from './mfe.config'

/*
Currently: The manifest ships with the shell bundle. To add an MFE you commit the JSON edit and redeploy the shell.
Tradeoff: you only redeploy one file (no JS bundle changes, no version bump), but you're still touching the shell's repo and pipeline.
Future: Use Backend endpoint (e.g. GET /api/mfes from a small config service). Lets you do per-user/per-tenant manifests, A/B tests, feature flags.
Tradeoff: most moving parts, but the only option that lets you turn MFEs on or off per user without a deploy.
 */
const manifest: MfeManifest = await fetch('/mfe-manifest.json').then(r => {
    if (!r.ok) throw new Error(`Failed to fetch /mfe-manifest.json: ${r.status}`)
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

createRoot(document.getElementById('root')!).render(
    <StrictMode>
        <App manifest={manifest} />
    </StrictMode>,
)

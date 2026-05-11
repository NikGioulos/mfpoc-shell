# shell

Host application for the micro-frontend platform. Owns routing, the top
header, the left sidebar nav, and the shared user/permission context. It
does **not** own any business logic — every feature lives in an MFE
loaded at runtime.

Runs at <http://localhost:5000>.

## Related repos

| Repo | Role |
|---|---|
| `mfe-contract` | TypeScript types describing the shell ↔ MFE contract (`MfeProps`, `ShellUser`). Consumed via `file:../mfe-contract`. |
| `mfe-customers`, `mfe-orders`, `mfe-billing` | Independently-deployed MFEs. Each exposes a default React component that accepts `MfeProps`. |

## Run

```bash
npm install
npm run dev
```

The shell expects the MFEs to be running on the ports declared in the
manifest (5001 / 5002 / 5003 by default). Each MFE has its own `npm run dev`
in its own repo. The shell will render a friendly "MFE is temporarily
unavailable" card with a Retry button for any MFE that isn't reachable;
the rest of the app keeps working.

## How MFEs are wired in

### Runtime manifest

The shell does not know any MFEs at build time. On startup, `main.tsx`
fetches a manifest:

```ts
const manifestUrl = import.meta.env.VITE_MFE_MANIFEST_URL
// dev:  /mfe-manifest.json  (committed to shell/public)
// prod: https://config.example.com/api/mfes  (backend endpoint)
```

The manifest declares every MFE the shell should host:

```json
{
  "mfes": [
    {
      "key": "customers",
      "label": "Customers",
      "path": "/customers",
      "entry": "http://localhost:5001/remoteEntry.js",
      "module": "customers/CustomersApp",
      "requiredPermission": "customers.read"
    }
  ]
}
```

Adding/removing an MFE in dev = edit `public/mfe-manifest.json`.
In prod, the backend can return a per-user/per-tenant manifest at
request time — no shell rebuild required.

### Federation registration

`main.tsx` then:

1. Calls `registerRemotes(...)` from `@module-federation/runtime` with
   each manifest entry.
2. Calls `registerMfeLazy(module)` to pre-create one `React.lazy` per
   MFE (so `MfeHost`'s render path stays a pure cache lookup).
3. Renders `<App manifest={manifest} />`.

### Per-route rendering

`App.tsx` maps each manifest entry to a route:

```tsx
<Route
  path={`${m.path}/*`}
  element={
    <RequirePermission permission={m.requiredPermission}>
      <MfeHost mfe={m} />
    </RequirePermission>
  }
/>
```

- `RequirePermission` checks `user.permissions` and renders 403 inline
  if the user can't see this MFE. `Nav` does the same filter so the
  link isn't shown in the sidebar.
- `MfeHost` resolves the lazy component, passes it `MfeProps` (user,
  navigate, basePath), wraps in `<ErrorBoundary>` for offline-MFE
  resilience.

## Adding a new MFE

1. Stand up the MFE repo (see any of the `mfe-*` repos for a template).
2. Add an entry to `public/mfe-manifest.json`.
3. Hard-refresh the shell. No code change in this repo is needed.

For permission-gating, add `requiredPermission` to the manifest entry.
For prod, edit whatever endpoint your `VITE_MFE_MANIFEST_URL` points to.

## Tests

End-to-end smoke tests with Playwright live in `tests/`. They exercise the
real federation + routing + permission + retry pipeline against a running
shell and all three MFEs.

```bash
npm test            # headless run
npm run test:ui     # interactive Playwright UI
```

`playwright.config.ts` uses `webServer` to start all four apps as needed:

- If you already have `npm run dev` running in each repo, the tests reuse
  those processes (fast — no cold-start).
- Otherwise Playwright cold-starts them via `npm run dev --prefix ../mfe-*`.
  Cross-repo paths assume the standard sibling layout. In CI, clone all
  four repos into the same parent directory before running tests.

The offline-MFE test deliberately blocks `http://localhost:5001/**` via
`page.route`, so an `[MFE error] customers/CustomersApp: Failed to fetch`
log line in the output is expected — it's the test confirming the
ErrorBoundary did its job.

## Environment

| Variable | Where | What |
|---|---|---|
| `VITE_MFE_MANIFEST_URL` | `.env.development`, `.env.production` | URL the shell fetches its manifest from at startup. |

Per-machine overrides go in `.env.local` (gitignored).

## Key files

```
src/
├── main.tsx                       fetch manifest, register remotes + lazies, render App
├── App.tsx                        layout + route table built from the manifest
├── mfe.config.ts                  TypeScript types for the manifest shape
├── mfe-loaders.ts                 registerMfeLazy / getLazyMfe / retryMfe (federation runtime glue)
├── permissions.ts                 hasPermission helper
├── components/
│   ├── Header.tsx                 top bar
│   ├── Nav.tsx                    left sidebar (filtered by permission)
│   ├── MfeHost.tsx                lazy-render wrapper for one MFE, owns retry state
│   ├── ErrorBoundary.tsx          friendly "MFE is temporarily unavailable" + Retry
│   └── RequirePermission.tsx      403 guard for routes
└── context/
    ├── AppContext.tsx             AppProvider (user, eventually more)
    └── useAppContext.ts           context + hook (kept separate so AppContext.tsx exports only the component)

playwright.config.ts               webServer for all 4 apps, reuses local processes
tests/
└── smoke.spec.ts                  end-to-end smoke tests (federation, routing, permissions, retry)
```

# Software Architecture Document

> Micro-frontend platform: shell + independently-deployed MFEs

| | |
|---|---|
| Status | Proof of concept |
| Last updated | 2026-05-11 |
| Audience | Platform engineers, MFE team leads, anyone proposing changes to the cross-app contract |

## 1. Purpose and scope

A platform that lets independent teams deliver features as separately
versioned, separately deployed React applications ("MFEs"), composed at
runtime into a single web app by a thin host ("shell"). This document
describes how the pieces fit together, why each choice was made, and
what the boundaries are.

In scope: shell, MFE contract, federation wiring, permission model,
offline resilience, runtime configuration, test strategy.

Out of scope: business logic of individual MFEs; CI/CD pipelines;
authentication source (the shell consumes a logged-in user but does
not authenticate); the optional config backend (its contract is
specified but the implementation is deferred).

## 2. System context

```
                          ┌──────────────────┐
                          │  Config service  │   serves MfeManifest
                          │   (optional,     │ ◄────────────────────┐
                          │   prod only)     │                      │
                          └──────────────────┘                      │
                                                                    │
                                       ┌──────────────┐             │
                                       │              │             │
                                       │    Shell     ├─── fetch ───┘
                                       │   :5000      │
                          ┌──── load ──┤              ├──── load ────┐
                          │            │              │              │
                          │            └──────┬───────┘              │
                          │                   │                      │
                          │                   load                   │
                          ▼                   ▼                      ▼
                  ┌──────────────┐    ┌──────────────┐      ┌──────────────┐
                  │ mfe-customers│    │  mfe-orders  │      │  mfe-billing │
                  │    :5001     │    │    :5002     │      │    :5003     │
                  └──────────────┘    └──────────────┘      └──────────────┘
```

The shell is the only entry point a user visits. Every visible UI region
(except header + sidebar) is rendered by an MFE loaded via federation
at runtime. MFEs do not know about each other; only the shell knows
about all of them, and only via a manifest fetched at startup.

## 3. Repository layout

| Repo | Role | Port (local) |
|---|---|---|
| `shell` | Host app. Routing, header, nav, shared context, runtime federation. | 5000 |
| `mfe-contract` | TypeScript types only. The platform contract (`MfeProps`, `ShellUser`). | — |
| `mfe-customers` | Customers MFE. Exposes `./CustomersApp`. | 5001 |
| `mfe-orders` | Orders MFE. Exposes `./OrdersApp`. | 5002 |
| `mfe-billing` | Billing MFE. Exposes `./BillingApp`. | 5003 |

Each repo is independently committable, buildable, and deployable. The
shell and MFEs depend on `mfe-contract` via a `file:../mfe-contract`
package reference in development; in production it should be a real
versioned npm dependency.

There is no monorepo and no workspace orchestrator. Local dev means
running `npm run dev` in each repo of interest. This is intentional —
it forces the dev workflow to mirror the production deployment model
(each MFE is deployed independently).

## 4. Architectural decisions

The most consequential decisions, with the rationale that justifies
each one.

### 4.1 Module federation, not iframes or sub-apps

Iframes give the strongest isolation but break shared navigation,
shared layout, and shared React state. Sub-apps loaded as plain
script tags lose tree-shaking and shared deps. Module federation
(via `@module-federation/vite`) gives us:

- Shared React / ReactDOM / React Router across shell and MFEs
  (`singleton: true`), so there is one router and one component tree.
- Each MFE keeps its own build, its own deploy, its own version.
- Type-safe contract via `mfe-contract`.

### 4.2 Contract via separate `mfe-contract` package

The shell ↔ MFE boundary is a `MfeProps` type. Putting that type in its
own repo and consuming it as a versioned package (rather than copying
or generating) makes:

- Drift impossible (one source of truth).
- Breaking changes explicit (semver-major bump → coordinate with every
  MFE team before shipping the shell).
- The shell ↔ MFE relationship one-way: MFEs depend on the contract,
  not on the shell.

### 4.3 Runtime manifest, not build-time registry

Earlier iterations had the list of MFEs in a TypeScript file imported
by `shell/vite.config.ts` at build time. Adding an MFE required
rebuilding and redeploying the shell.

Now the shell knows nothing about specific MFEs at build time. On
startup, `main.tsx` fetches a `MfeManifest` JSON. Each entry declares
the remote URL, expose name, route, label, and required permission.
The shell calls `registerRemotes(...)` from `@module-federation/runtime`
with that list, pre-creates a `React.lazy` per MFE, then renders.

This buys: **the shell does not need to redeploy to add an MFE**.
Editing the manifest (a single file or backend response) is enough.

### 4.4 Manifest URL is environment-specific

Built-in Vite env vars (`VITE_MFE_MANIFEST_URL`) decide where the
manifest comes from:

| Env | Source | Update model |
|---|---|---|
| `development` | `/mfe-manifest.json` (static file in shell/public) | Edit the file, refresh the browser |
| `production` | A backend endpoint (e.g. `GET /api/mfes`) | Update the backend response |

The backend can vary the manifest per user / tenant / feature flag at
request time. The shell does not care which side serves the manifest;
both must produce the same JSON shape.

### 4.5 Permission-aware nav and routes

Each manifest entry declares an optional `requiredPermission`. The
shell enforces this at two points:

- **Sidebar nav** filters out MFEs the user can't access (links don't
  render).
- **Route guards** (`RequirePermission`) render an inline 403 if the
  user navigates directly to a forbidden path.

Permissions live on the `ShellUser` object provided by the shell's
context. MFEs can still do their own internal permission checks
(defense in depth), but the shell stops unauthorized access before the
MFE bundle is even fetched.

### 4.6 Offline-MFE resilience

If a remote's `remoteEntry.js` is unreachable (deploy in progress,
network blip, region outage), the shell renders a themed
"X is temporarily unavailable" card with a Retry button in the
affected MFE's region only. The header, sidebar, and other MFEs stay
fully functional.

Retry is not free: it must invalidate **four** layers of cache because
each one independently remembers the failure and short-circuits the
next attempt.

1. `React.lazy`'s internal rejection cache → replace the lazy in
   `lazyCache` via a fresh `createLazy(module)`.
2. `@module-federation/runtime`'s entry-loading cache
   (`globalThis.__GLOBAL_LOADING_REMOTE_ENTRY__`) → delete keys
   matching the remote name or entry URL.
3. The remote registration itself → `registerRemotes(...)` with
   `force: true`, which clears `host.moduleCache` via `removeRemote`.
4. The browser's dynamic-import cache → append a `_mf_retry=<ts>`
   query param so the URL is "new" each retry.

All four are required. Skipping any of them makes Retry a no-op.

### 4.7 Static deps shared as singletons

`react`, `react-dom`, and `react-router-dom` are declared as
`singleton: true` shared modules. Without this, each MFE would bring
its own copy of React, the elements produced by one would not be
recognized by another, and hooks would mismatch. With it, there is
exactly one React, one router, one component tree.

## 5. Logical view

### 5.1 The contract

```ts
// mfe-contract/index.ts
export type ShellUser = {
    username: string
    roles: string[]
    permissions: string[]
}

export type MfeProps = {
    user: ShellUser
    basePath: string        // route prefix the shell mounted this MFE under
    navigate: (to: string) => void
}
```

Every federated component is `ComponentType<MfeProps>`. Nothing else
crosses the boundary.

### 5.2 The shell's responsibilities

```
shell/src/
├── main.tsx                  bootstrap: fetch manifest, register remotes + lazies, render
├── App.tsx                   layout + route table from the manifest
├── mfe.config.ts             types (MfeEntry, MfeManifest)
├── mfe-loaders.ts            registerMfeLazy / getLazyMfe / retryMfe
├── permissions.ts            hasPermission helper
├── context/
│   ├── AppContext.tsx        AppProvider (user, eventually more)
│   └── useAppContext.ts      context + hook
└── components/
    ├── Header.tsx            top bar
    ├── Nav.tsx               left sidebar (filtered by permission)
    ├── MfeHost.tsx           lazy-render wrapper for one MFE, owns retry state
    ├── ErrorBoundary.tsx     "MFE temporarily unavailable" + Retry
    └── RequirePermission.tsx 403 guard for routes
```

### 5.3 An MFE's responsibilities

```
mfe-<name>/src/
├── <Name>App.tsx     real component, accepts MfeProps — the shared UI
├── bootstrap.tsx     export { default } from './<Name>App'  — federation surface
└── main.tsx          standalone-dev entry: mock MfeProps + BrowserRouter
```

`bootstrap.tsx` is intentionally trivial: a one-line re-export. Keeps
the federation surface impossible to mis-build. `main.tsx` is for
standalone development only — in production it's never hit; only
`remoteEntry.js` → exposed `bootstrap.tsx` → real component is loaded.

## 6. Runtime view

### 6.1 Page load

1. Browser fetches the shell's `index.html` and main bundle.
2. `main.tsx` runs:
   a. `fetch(import.meta.env.VITE_MFE_MANIFEST_URL)` → `MfeManifest`.
   b. `registerRemotes(...)` for each manifest entry.
   c. `registerMfeLazy(module)` for each, pre-creating one
      `React.lazy` per MFE so render becomes a pure cache lookup.
   d. `createRoot(...).render(<App manifest={manifest} />)`.
3. `App.tsx` renders header, nav, and the route table.
4. On the initial URL match, `MfeHost` mounts. It looks up its lazy,
   wraps in `ErrorBoundary` + `Suspense`, renders the lazy with
   `MfeProps`.
5. The lazy calls `loadRemote('<key>/<expose>')`. The federation runtime
   fetches the remote's `remoteEntry.js`, initializes shared deps,
   resolves the exposed module, returns the default component.
6. React renders the MFE component. Done.

### 6.2 Navigation

User clicks a nav link. React Router updates the URL. The route table
matches, `MfeHost` for the new MFE mounts (the previous one unmounts).
Same flow as above — the lazy is already in cache, the remote is
already loaded, so the swap is fast.

### 6.3 MFE failure

1. `loadRemote` rejects (network error, 404, parse error).
2. `React.lazy`'s loader rejects.
3. Suspense surfaces the rejection.
4. `ErrorBoundary` catches it and renders the "temporarily unavailable"
   card. Header, nav, and other MFEs continue to function.
5. User clicks Retry → `MfeHost.retry()`:
   a. Calls `retryMfe(mfe)` which clears all four caches (see 4.6).
   b. Bumps an `attempt` counter held in `MfeHost` state.
   c. The counter is part of the `ErrorBoundary`'s `key`, so the
      boundary remounts with clean state.
   d. The fresh boundary renders children; the (newly-created) lazy
      starts loading; if the remote is back, the MFE renders.

## 7. Deployment view

### 7.1 Local

```
parent-directory/
├── shell/             npm run dev → :5000
├── mfe-contract/      no server (types-only package)
├── mfe-customers/     npm run dev → :5001
├── mfe-orders/        npm run dev → :5002
└── mfe-billing/       npm run dev → :5003
```

Each developer runs only the apps they need. The shell will surface
an "unavailable" card for any MFE that isn't running.

### 7.2 Production (target shape)

| Component | Where | Concerns |
|---|---|---|
| Shell | Static hosting (S3, Cloudflare Pages, etc.) | Cache `index.html` short, hash everything else |
| MFE bundles | Independent static hosting per MFE | CORS must allow shell's origin; cache `remoteEntry.js` short or use content-hashed URLs |
| Manifest | Either a static JSON per environment, or a backend endpoint | Cache for seconds, not minutes — users will be surprised if MFEs don't appear right after a deploy |
| `mfe-contract` | Published to a private/public npm registry | Semver carefully; breaking changes block every MFE |

Adding/removing an MFE in production:

1. Deploy the new MFE somewhere addressable.
2. Update the manifest source (static file or backend) to include it.
3. Users on next page load (or session) see the new MFE.

The shell does not need to redeploy.

## 8. Cross-cutting concerns

### 8.1 Permission model

Permissions are strings on `ShellUser.permissions`. Each MFE declares
its `requiredPermission` in the manifest. The shell enforces at two
layers (nav filter + route guard). MFEs MAY enforce internally as
defense in depth.

This intentionally avoids RBAC complexity — no roles-to-permissions
mapping in the shell. Whatever produces the `ShellUser` (probably an
auth service or backend) decides what permissions a user has.

### 8.2 Error handling

| Failure mode | Where caught | UX |
|---|---|---|
| MFE remoteEntry unreachable | `MfeHost` → `ErrorBoundary` | Themed "temporarily unavailable" + Retry |
| MFE renders a throw | same | same |
| Unknown route | React Router | Falls through (currently no 404 page; future work) |
| Forbidden route | `RequirePermission` | Inline 403 |
| Manifest fetch fails | `main.tsx` throws → app doesn't render | Blank page. Future work: render a fallback shell with an error banner. |

### 8.3 Versioning

| Surface | Mechanism | Failure if violated |
|---|---|---|
| `MfeProps` shape | `mfe-contract` package, semver | Type errors in consumer; or, worse, silent runtime mismatch |
| Shared React | `singleton: true` in federation | Hook-mismatch errors, broken element types |
| Manifest schema | Implicit JSON shape | Shell crashes at fetch time or renders nothing |

Roll-out order for a `mfe-contract` major bump: every MFE first, then
the shell.

### 8.4 Testing

End-to-end smoke tests in `shell/tests/smoke.spec.ts` cover the full
pipeline (federation + routing + permissions + retry). They run via
Playwright with a `webServer` config that starts (or reuses) all four
apps. See `shell/README.md` → "Tests".

Per-MFE unit tests are out of scope for this document and live in each
MFE's own repo.

## 9. Technology stack

| Layer | Choice | Why |
|---|---|---|
| Bundler | Vite 8 (Rolldown) | Fast dev start; ESM-native |
| Federation | `@module-federation/vite` | Official MF 2.0 plugin; has dev-mode HMR, supports runtime registration |
| UI | React 19 | Singleton-shared across shell + MFEs |
| Routing | `react-router-dom` 7 | Singleton-shared; one router instance |
| Language | TypeScript | The `MfeProps` contract is the type system's job |
| Tests | Playwright | Browser-level, exercises real federation |
| Lint | ESLint with `react-hooks/static-components` + `react-refresh/only-export-components` | Catches the two classes of React bugs we've actually hit |

## 10. Known limitations and future work

| Area | Today | Future |
|---|---|---|
| `mfe-contract` distribution | `file:../mfe-contract` (local path) | Real npm registry, semver-versioned |
| Manifest backend | Static file in shell/public for dev; placeholder URL for prod | Real backend (per-user, A/B, feature flags) |
| Auth | Hardcoded mock user | Real auth integration producing `ShellUser` |
| MFE cross-talk | None — props are one-way | Considered, deferred. If two MFEs need to share live state, route it through the shell rather than letting MFEs reach each other directly |
| MFE version pinning | All MFEs use the same React 19 | Multi-version handling, gradual rollout |
| Manifest validation | None — assumes well-formed JSON | Zod or similar at fetch time |
| 404 handling | Falls through | Catch-all route + 404 component |
| Manifest fetch failure | Blank page | Fallback shell with banner + retry |
| Cross-repo orchestration | Manual (`npm run dev` in each) | CI clones all repos for tests; production has independent pipelines |

None of these are blockers for the PoC. They are real concerns for a
production deployment and are tracked here so the next iteration knows
where to look.

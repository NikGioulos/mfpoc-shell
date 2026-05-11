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
mandator-based session scoping, offline resilience, runtime
configuration, per-MFE service clients, cross-MFE navigation, test
strategy.

Out of scope: business logic of individual MFEs; CI/CD pipelines;
authentication source (the shell consumes a logged-in user but does
not authenticate); the optional config backend (its contract is
specified but the implementation is deferred); real backends for the
per-MFE service clients (today they are in-memory stubs).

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
                          │                   │                      │
                          ▼                   ▼                      ▼
                  ┌──────────────────────────────────────────────────────┐
                  │  Backend services (customer-svc, order-svc, ...)     │
                  │  — each MFE has its own client, no MFE-to-MFE calls  │
                  └──────────────────────────────────────────────────────┘
```

The shell is the only entry point a user visits. Every visible UI region
(except the header and the sidebar) is rendered by an MFE loaded via
federation at runtime. MFEs do not know about each other; only the shell
knows about all of them, and only via a manifest fetched at startup.
The shell also owns session-wide state (logged-in user, selected
mandator) and passes it to each MFE on render.

## 3. Repository layout

| Repo | Role | Port (local) |
|---|---|---|
| `shell` | Host app. Routing, header, nav, shared session context (user + mandator), runtime federation. | 5000 |
| `mfe-contract` | TypeScript types only. The platform contract (`MfeProps`, `ShellUser`, `Mandator`). | — |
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
   query param so the next import() is a "new" URL.

All four are required. Skipping any of them makes Retry a no-op.

### 4.7 Static deps shared as singletons

`react`, `react-dom`, and `react-router-dom` are declared as
`singleton: true` shared modules. Without this, each MFE would bring
its own copy of React, the elements produced by one would not be
recognized by another, and hooks would mismatch. With it, there is
exactly one React, one router, one component tree.

### 4.8 Mandator as session-wide shell state, not URL parameter

The "Client Advisor" role works in one *mandator* (a market/region
identifier — `001` Switzerland, `047` Taiwan, `122` Japan) at a time.
Every MFE filters its data by the active mandator.

The mandator lives in the shell's context (not the URL) because:

- It applies to **every** MFE for the whole session. Putting it in
  every URL (`/orders?mandator=001`, `/customers?mandator=001`) would
  duplicate the same parameter across the whole URL space.
- It's a *session preference*, not a per-page argument. URLs are best
  for things you'd bookmark or share; you don't bookmark "Acme's
  orders for Switzerland" — you bookmark "Acme's orders" and the
  mandator follows from your session.
- `localStorage` survives reloads so users don't re-pick on refresh.

The shell **gates MFE rendering** on a mandator being selected: until
the user picks one from the header dropdown, every MFE route renders
a `"Pick a mandator from the header"` prompt instead of mounting the
MFE. This lets `MfeProps.selectedMandator` be typed as non-null —
MFEs never write null-handling code for it.

### 4.9 Each MFE owns its own backend clients

When `mfe-orders` needs a customer's name to display alongside an
order, it does NOT import from `mfe-customers`. It has its own
`src/services/customers.ts` — a separate client to the same
customer-service backend.

This deliberate duplication is the price of independence:

- The customers team can deploy without warning the orders team.
- Each team can evolve its own client (caching, retries, telemetry)
  independently.
- Each team's TypeScript types reflect just the fields it actually
  consumes; nothing forces orders to keep types in sync with the
  full customers schema.

The *contract* is the backend's HTTP API, not the other MFE's source
code. As long as the backend stays compatible, the clients on each
side are free to differ.

### 4.10 Shell-owned session state has a single writer

The shell is the only writer of session-wide state (logged-in user,
selected mandator, anything else in `AppContext`). MFEs read what they
need from `MfeProps`. When an MFE genuinely needs to *trigger* a write
to shell state, the shell exposes a narrow callback in `MfeProps` —
never a context object, never a shared store, never an event bus.

Why:

- **The contract stays small.** A new MFE only needs to learn its
  `MfeProps`, not the shell's internal state shape. Renaming or
  restructuring `AppContext` doesn't ripple into every MFE.
- **Cross-cutting write logic lives in one place.** Persistence to
  `localStorage`, audit logging, validation, prompting the user
  before a destructive change — the shell does this once for every
  write, not each MFE.
- **Breaking changes are explicit.** Adding a new shell-state mutation
  surface = adding a `MfeProps` field = `mfe-contract` semver bump.
  That friction is the point: every platform-wide write surface should
  be a deliberate decision, not something an MFE adds quietly.

The shape when an MFE needs to change shell state:

```ts
// mfe-contract
export type MfeProps = {
    user: ShellUser
    selectedMandator: Mandator
    basePath: string
    navigate: (to: string) => void

    // Example callback — only if a real use case justifies it.
    // The shell decides what "update user" means: validate, persist,
    // refetch downstream, propagate to context.
    updateUser?: (patch: Partial<ShellUser>) => void
}
```

The MFE calls `updateUser({ ... })`; the shell owns the implementation.

Anti-patterns to refuse:

- MFEs importing `useAppContext` (or any shell hook) directly via
  federation. Couples the MFE to shell internals; any shell-side
  refactor breaks every MFE.
- A shared global store imported by both shell and MFEs (Redux,
  Zustand, etc. as a cross-app singleton). Destroys the contract;
  every team sees and can write to every other team's slice.
- An event bus where MFEs subscribe to *other MFEs'* events. Looks
  decoupled, but each cross-MFE event becomes an implicit cross-team
  contract — without the type-safety or the deliberateness of
  `MfeProps`. A bus where consumers are shell-side is fine — see the
  next list.

Right escape hatches when a `MfeProps` callback doesn't fit:

- **URL navigation** (already widely used). For state that's per-page
  rather than session-wide, the URL is the right place — bookmarkable,
  shareable, browser back/forward works. See 6.4 (cross-MFE
  navigation).
- **Backend round-trip.** If an MFE writes to a backend that other
  MFEs read on their next call, that's a proper cross-team boundary
  at the API layer; no shell-state coordination needed.
- **Shell-mediated event bus** for fire-and-forget broadcasts that
  fit none of the above. Producers (MFEs) emit to a shell-owned bus;
  consumers are shell-side (the shell itself, or shell-wired sinks
  like an audit backend, a metrics service, or a "recent activity"
  widget). Crucially, **MFEs never subscribe to other MFEs' events**
  — that's the line where the bus reverts to the anti-pattern above.

  Canonical use case: telemetry / audit events. Properties that make
  it bus-shaped — N producers, N shell-side consumers, producers
  don't know consumers, event types grow over time, adding a consumer
  shouldn't touch any MFE.

  ```ts
  // mfe-contract — what MFEs see
  export type AuditApi = {
      emit: (event: { type: string; payload?: Record<string, unknown> }) => void
  }

  export type MfeProps = {
      // …
      audit: AuditApi
  }
  ```

  MFEs construct `{ type, payload? }`. The shell stamps `ts` and
  forwards the full envelope to its subscribers — but that envelope
  shape is shell-internal, not in `mfe-contract`. The contract is
  intentionally minimal: each `type` string is owned by the MFE that
  emits it (versioning convention recommended: `customer.viewed.v1`).
  The shell's `audit.emit` is the single seam: adding a new consumer
  is a shell-only change; adding a new event type is a one-MFE change.

  This preserves the §4.10 invariants — there is still exactly one
  writer of *shell state* (the shell, if/when it reacts to events
  by updating context); MFEs only emit; nothing inside another MFE
  is affected by what any MFE emits.

  Other bus-shaped use cases worth knowing: shell-to-MFE session
  broadcasts ("session expiring in 60s", "auth refreshed", "feature
  flag changed mid-session") and real-time backend pushes relayed
  through the shell (the shell owns the websocket; MFEs subscribe to
  domain events).

## 5. Logical view

### 5.1 The contract

```ts
// mfe-contract/index.ts
export type ShellUser = {
    username: string
    roles: string[]
    permissions: string[]
}

export type Mandator = {
    id: string
    name: string
}

export type MfeProps = {
    user: ShellUser
    basePath: string            // route prefix the shell mounted this MFE under
    navigate: (to: string) => void
    selectedMandator: Mandator  // guaranteed non-null at the point an MFE renders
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
├── mandators.ts              the list of available mandators
├── permissions.ts            hasPermission helper
├── context/
│   ├── AppContext.tsx        AppProvider (user, selectedMandator with localStorage persistence)
│   └── useAppContext.ts      context + hook
└── components/
    ├── Header.tsx            top bar (hosts MandatorPicker)
    ├── MandatorPicker.tsx    dropdown that reads + writes the selectedMandator context
    ├── Nav.tsx               left sidebar (filtered by permission)
    ├── MfeHost.tsx           lazy-render wrapper for one MFE — also gates on selectedMandator
    ├── ErrorBoundary.tsx     "MFE temporarily unavailable" + Retry
    └── RequirePermission.tsx 403 guard for routes
```

### 5.3 An MFE's responsibilities

```
mfe-<name>/src/
├── <Name>App.tsx     real component, accepts MfeProps — the shared UI
├── bootstrap.tsx     export { default } from './<Name>App'  — federation surface
├── Standalone.tsx    standalone-dev wrapper: builds mock MfeProps, renders <NameApp>
├── main.tsx          standalone-dev bootstrap: createRoot + <BrowserRouter><Standalone />
└── services/         backend clients owned by this MFE
    ├── orders.ts     (mfe-orders only) order-service client
    └── customers.ts  (mfe-orders + mfe-customers each have their own copy)
```

`bootstrap.tsx` is intentionally trivial: a one-line re-export. Keeps
the federation surface impossible to mis-build. `main.tsx` is the
standalone-dev entry; `Standalone.tsx` separates the mock-MfeProps
component from the bootstrap side-effect so `react-refresh` is happy
(files export only components OR only non-components, never mixed).

## 6. Runtime view

### 6.1 Page load

1. Browser fetches the shell's `index.html` and main bundle.
2. `main.tsx` runs:
   a. `fetch(import.meta.env.VITE_MFE_MANIFEST_URL)` → `MfeManifest`.
   b. `registerRemotes(...)` for each manifest entry.
   c. `registerMfeLazy(module)` for each, pre-creating one
      `React.lazy` per MFE so render becomes a pure cache lookup.
   d. `createRoot(...).render(<App manifest={manifest} />)`.
3. `App.tsx` renders header (with `MandatorPicker`), nav, and the
   route table.
4. On the initial URL match, `MfeHost` mounts. Before lazy loading,
   it **gates on `selectedMandator`** — if the user hasn't picked one,
   it renders the "Pick a mandator from the header" prompt instead.
   Otherwise it wraps the lazy in `ErrorBoundary` + `Suspense`, renders
   the lazy with `MfeProps` (including `selectedMandator`).
5. The lazy calls `loadRemote('<key>/<expose>')`. The federation runtime
   fetches the remote's `remoteEntry.js`, initializes shared deps,
   resolves the exposed module, returns the default component.
6. React renders the MFE component. The MFE's `useEffect` fires its
   own service calls (e.g. `fetchCustomers({ mandator })`) and renders
   loading → loaded states.

### 6.2 Navigation within the shell

User clicks a nav link. React Router updates the URL. The route table
matches, `MfeHost` for the new MFE mounts (the previous one unmounts).
Same flow as above — the lazy is already in cache, the remote is
already loaded, so the swap is fast.

### 6.3 Mandator change

User picks a different mandator in the header. The picker calls
`setSelectedMandator(next)`, which updates context and writes
`localStorage`. Every subscribed component re-renders. Within each
mounted MFE, the prop change triggers the MFE's own data refetch via
its `useEffect([..., selectedMandator.id])` — see e.g.
`mfe-orders/src/OrdersApp.tsx`. State for the previous mandator is
reset *during render* (the React-recommended "adjust state when prop
changes" pattern) rather than in an effect, so there is no flash of
stale data.

### 6.4 Cross-MFE navigation

When a customer is selected in `mfe-customers`, that MFE calls
`navigate(\`/orders?customerId=<id>\`)`. The shell's router takes it
from there — unmounts customers, mounts orders. `mfe-orders` reads
`?customerId` via `useSearchParams` and filters its list, additionally
respecting `selectedMandator`. Neither MFE imports anything from the
other; URLs (specifically: query parameters with stable IDs) are the
contract. Anyone with a link to `/orders?customerId=c-100` can land
there directly, with no required entry through `mfe-customers`.

### 6.5 MFE failure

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
| Backend services (customer, order, ...) | Independent — each owned by the relevant team | Stable HTTP contracts so MFE service clients keep working |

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

### 8.2 Mandator model

The mandator is selected once per session via the header picker, lives
in the shell's context, is persisted to `localStorage`, and is passed
to every MFE as `MfeProps.selectedMandator`. MFEs use it to scope
their backend calls (`fetchCustomers({ mandator })`,
`fetchOrders({ mandator })`).

Orders carry a **denormalized** `mandator` field at write-time — a
deliberate choice so historical orders keep the mandator they were
placed in even if the customer's current mandator later changes.
Customers store their *current* mandator and use it for filtering at
read-time.

Same enforcement shape as permissions: the shell gates rendering
(`MfeHost` refuses to mount an MFE until a mandator is picked), and
MFEs filter their data by the value the shell hands them. No MFE has
to handle a null mandator.

### 8.3 Error handling

| Failure mode | Where caught | UX |
|---|---|---|
| MFE remoteEntry unreachable | `MfeHost` → `ErrorBoundary` | Themed "temporarily unavailable" + Retry |
| MFE renders a throw | same | same |
| Unknown route | React Router | Falls through (currently no 404 page; future work) |
| Forbidden route | `RequirePermission` | Inline 403 |
| No mandator selected | `MfeHost` (pre-render gate) | Inline "Pick a mandator" prompt |
| Manifest fetch fails | `main.tsx` throws → app doesn't render | Blank page. Future work: render a fallback shell with an error banner. |
| Per-MFE service fetch fails | the MFE's own UI | Each MFE decides (today the stubs never fail; in prod the MFE would render its own error state) |

### 8.4 Versioning

| Surface | Mechanism | Failure if violated |
|---|---|---|
| `MfeProps` shape | `mfe-contract` package, semver | Type errors in consumer; or, worse, silent runtime mismatch |
| Shared React | `singleton: true` in federation | Hook-mismatch errors, broken element types |
| Manifest schema | Implicit JSON shape | Shell crashes at fetch time or renders nothing |
| Backend API shape | Each MFE's own service client | Per-MFE error states; cross-team coordination needed for breaking backend changes |

Roll-out order for a `mfe-contract` major bump: every MFE first, then
the shell.

### 8.5 Testing

End-to-end smoke tests in `shell/tests/smoke.spec.ts` cover the full
pipeline (federation + routing + permissions + mandator gating +
retry). They run via Playwright with a `webServer` config that starts
(or reuses) all four apps. Current coverage: 7 tests.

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
| Per-MFE service clients | In-memory stubs returning hardcoded data | Real `fetch()` against the actual backend services |
| Auth | Hardcoded mock user | Real auth integration producing `ShellUser` |
| Mandator source | Hardcoded list in `shell/src/mandators.ts` | A mandators service that filters by the user's region/role |
| MFE cross-talk | URL-based (search params for customer→orders flow) | This is the right pattern; only revisit if a future requirement genuinely doesn't fit a URL |
| MFE version pinning | All MFEs use the same React 19 | Multi-version handling, gradual rollout |
| Manifest validation | None — assumes well-formed JSON | Zod or similar at fetch time |
| 404 handling | Falls through | Catch-all route + 404 component |
| Manifest fetch failure | Blank page | Fallback shell with banner + retry |
| Cross-repo orchestration | Manual (`npm run dev` in each); CI clones all repos for tests | Per-repo CI pipelines |

None of these are blockers for the PoC. They are real concerns for a
production deployment and are tracked here so the next iteration knows
where to look.

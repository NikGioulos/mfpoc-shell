/**
 * Types describing the runtime MFE manifest fetched from /mfe-manifest.json.
 * The manifest is the source of truth for which MFEs the shell hosts — change
 * the JSON, redeploy that one file, and the shell picks it up on next load.
 *
 * - `key` matches the remote's `name` in its vite.config.ts.
 * - `module` is the federated specifier: "<key>/<exposedName>".
 * - `path` is the route prefix; the MFE is mounted under `${path}/*`.
 */

export type MfeEntry = {
    key: string
    label: string
    path: string
    entry: string
    module: string
    /** If set, the user must have this permission to see/access this MFE. */
    requiredPermission?: string
}

export type MfeManifest = {
    mfes: MfeEntry[]
}

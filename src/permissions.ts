/**
 * Pure permission check shared by Nav (filter list) and RequirePermission
 * (gate routes). Lives outside any component file so it can be imported
 * without triggering react-refresh/only-export-components.
 */
export function hasPermission(
    permissions: readonly string[],
    permission: string | undefined,
): boolean {
    if (!permission) return true
    return permissions.includes(permission)
}

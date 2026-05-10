import type { ReactNode } from 'react'
import { useAppContext } from '../context/useAppContext'

type Props = {
    /** When undefined the route is public. */
    permission: string | undefined
    children: ReactNode
}

export function hasPermission(
    permissions: readonly string[],
    permission: string | undefined,
): boolean {
    if (!permission) return true
    return permissions.includes(permission)
}

export default function RequirePermission({ permission, children }: Props) {
    const { user } = useAppContext()
    if (hasPermission(user.permissions, permission)) {
        return <>{children}</>
    }
    return (
        <div style={{ padding: 20, color: 'crimson' }}>
            <h3>403 — Forbidden</h3>
            <p>
                You need the <code>{permission}</code> permission to view this section.
            </p>
        </div>
    )
}

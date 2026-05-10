import { Link } from 'react-router-dom'
import { useAppContext } from '../context/useAppContext'
import { hasPermission } from './RequirePermission'
import type { MfeEntry } from '../mfe.config'

type Props = {
    mfes: MfeEntry[]
}

export default function Nav({ mfes }: Props) {
    const { user } = useAppContext()
    const visible = mfes.filter(m => hasPermission(user.permissions, m.requiredPermission))

    return (
        <nav
            style={{
                width: 200,
                padding: 16,
                borderRight: '1px solid var(--border)',
                background: 'var(--code-bg)',
                boxSizing: 'border-box',
            }}
        >
            <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                {visible.map(m => (
                    <li key={m.key} style={{ marginBottom: 8 }}>
                        <Link
                            to={m.path}
                            style={{
                                textDecoration: 'none',
                                color: 'var(--text-h)',
                            }}
                        >
                            {m.label}
                        </Link>
                    </li>
                ))}
            </ul>
        </nav>
    )
}

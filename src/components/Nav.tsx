import { Link } from 'react-router-dom'
import type { MfeEntry } from '../mfe.config'

type Props = {
    mfes: MfeEntry[]
}

export default function Nav({ mfes }: Props) {
    return (
        <nav style={{ padding: 12, borderBottom: '1px solid #ccc' }}>
            {mfes.map((m, i) => (
                <span key={m.key}>
                    {i > 0 && ' | '}
                    <Link to={m.path}>{m.label}</Link>
                </span>
            ))}
        </nav>
    )
}

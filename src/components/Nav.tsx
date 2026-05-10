import { Link } from 'react-router-dom'
import { mfes } from '../mfe.config'

export default function Nav() {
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

import { useAppContext } from '../context/useAppContext'
import { availableMandators } from '../mandators'

export default function MandatorPicker() {
    const { selectedMandator, setSelectedMandator } = useAppContext()

    return (
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 14 }}>Mandator:</span>
            <select
                value={selectedMandator?.id ?? ''}
                onChange={e => {
                    const next = availableMandators.find(m => m.id === e.target.value) ?? null
                    setSelectedMandator(next)
                }}
                style={{
                    padding: '4px 8px',
                    border: '1px solid var(--border)',
                    borderRadius: 4,
                    background: 'var(--bg)',
                    color: 'var(--text-h)',
                }}
            >
                <option value="">— Select mandator —</option>
                {availableMandators.map(m => (
                    <option key={m.id} value={m.id}>
                        {m.name}
                    </option>
                ))}
            </select>
        </label>
    )
}

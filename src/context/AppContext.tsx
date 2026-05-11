import { useCallback, useState, type ReactNode } from 'react'
import type { Mandator, ShellUser } from 'mfe-contract'
import { AppContext } from './useAppContext'

const STORAGE_KEY = 'selectedMandator'

function readPersistedMandator(): Mandator | null {
    if (typeof window === 'undefined') return null
    try {
        const raw = window.localStorage.getItem(STORAGE_KEY)
        return raw ? (JSON.parse(raw) as Mandator) : null
    } catch {
        return null
    }
}

function writePersistedMandator(m: Mandator | null) {
    if (typeof window === 'undefined') return
    try {
        if (m) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(m))
        else window.localStorage.removeItem(STORAGE_KEY)
    } catch {
        // ignore quota / private-mode failures
    }
}

export const AppProvider = ({ children }: { children: ReactNode }) => {
    const [user] = useState<ShellUser>({
        username: 'john.doe',
        roles: ['admin'],
        permissions: ['customers.read', 'orders.read'],
    })

    const [selectedMandator, setSelectedMandatorState] = useState<Mandator | null>(
        readPersistedMandator,
    )

    const setSelectedMandator = useCallback((m: Mandator | null) => {
        setSelectedMandatorState(m)
        writePersistedMandator(m)
    }, [])

    return (
        <AppContext.Provider value={{ user, selectedMandator, setSelectedMandator }}>
            {children}
        </AppContext.Provider>
    )
}

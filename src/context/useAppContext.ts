import { createContext, useContext } from 'react'
import type { Mandator, ShellUser } from 'mfe-contract'

export type AppContextValue = {
    user: ShellUser
    /** Currently picked mandator, or null if the user hasn't picked yet. */
    selectedMandator: Mandator | null
    setSelectedMandator: (m: Mandator | null) => void
}

export const AppContext = createContext<AppContextValue | null>(null)

export const useAppContext = (): AppContextValue => {
    const ctx = useContext(AppContext)
    if (!ctx) throw new Error('useAppContext must be used within AppProvider')
    return ctx
}

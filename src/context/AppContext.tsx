import { createContext, useContext, useState, type ReactNode } from 'react'
import type { ShellUser } from 'mfe-contract'

type AppContextValue = {
    user: ShellUser
}

const AppContext = createContext<AppContextValue | null>(null)

export const AppProvider = ({ children }: { children: ReactNode }) => {
    const [user] = useState<ShellUser>({
        username: 'john.doe',
        roles: ['admin'],
        permissions: ['customers.read', 'orders.read'],
    })

    return (
        <AppContext.Provider value={{ user }}>
            {children}
        </AppContext.Provider>
    )
}

export const useAppContext = (): AppContextValue => {
    const ctx = useContext(AppContext)
    if (!ctx) throw new Error('useAppContext must be used within AppProvider')
    return ctx
}

import { useState, type ReactNode } from 'react'
import type { ShellUser } from 'mfe-contract'
import { AppContext } from './useAppContext'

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

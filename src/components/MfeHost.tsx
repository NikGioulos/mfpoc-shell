import { useEffect, useState, type ComponentType } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAppContext } from '../context/AppContext'
import { loaders } from '../mfe-loaders'
import ErrorBoundary from './ErrorBoundary'
import type { MfeProps } from 'mfe-contract'

type Props = {
    module: string
    basePath: string
}

function MfeContent({ module, basePath, user, navigate }: Props & MfeProps) {
    const [Comp, setComp] = useState<ComponentType<MfeProps> | null>(null)
    const [error, setError] = useState<Error | null>(null)

    useEffect(() => {
        const load = loaders[module]
        if (!load) {
            setError(new Error(`Unknown MFE module: ${module}`))
            return
        }
        let active = true
        load()
            .then(mod => {
                if (active) setComp(() => mod.default)
            })
            .catch(err => {
                if (active) setError(err instanceof Error ? err : new Error(String(err)))
            })
        return () => {
            active = false
        }
    }, [module])

    if (error) throw error
    if (!Comp) return <div>Loading {module}...</div>
    return <Comp user={user} basePath={basePath} navigate={navigate} />
}

export default function MfeHost({ module, basePath }: Props) {
    const { user } = useAppContext()
    const navigate = useNavigate()

    return (
        <ErrorBoundary label={module} key={module}>
            <MfeContent
                module={module}
                basePath={basePath}
                user={user}
                navigate={navigate}
            />
        </ErrorBoundary>
    )
}

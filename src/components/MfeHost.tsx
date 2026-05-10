import React, { Suspense, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAppContext } from '../context/AppContext'
import { loaders } from '../mfe-loaders'
import type { MfeProps } from 'mfe-contract'

type Props = {
    module: string
    basePath: string
}

export default function MfeHost({ module, basePath }: Props) {
    const { user } = useAppContext()
    const navigate = useNavigate()

    const Lazy = useMemo(() => {
        const load = loaders[module]
        if (!load) {
            return () => <div>Unknown MFE module: {module}</div>
        }
        return React.lazy(load)
    }, [module])

    const props: MfeProps = { user, basePath, navigate }

    return (
        <Suspense fallback={<div>Loading {module}...</div>}>
            <Lazy {...props} />
        </Suspense>
    )
}

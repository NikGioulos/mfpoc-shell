import { Suspense } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAppContext } from '../context/useAppContext'
import { getLazyMfe } from '../mfe-loaders'
import ErrorBoundary from './ErrorBoundary'
import type { MfeProps } from 'mfe-contract'

type Props = {
    module: string
    basePath: string
}

export default function MfeHost({ module, basePath }: Props) {
    const { user } = useAppContext()
    const navigate = useNavigate()

    const Lazy = getLazyMfe(module)
    const props: MfeProps = { user, basePath, navigate }

    return (
        <ErrorBoundary label={module} key={module}>
            <Suspense fallback={<div>Loading {module}...</div>}>
                <Lazy {...props} />
            </Suspense>
        </ErrorBoundary>
    )
}

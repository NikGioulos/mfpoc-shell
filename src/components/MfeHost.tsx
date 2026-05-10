import { Suspense, useCallback, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAppContext } from '../context/useAppContext'
import { getLazyMfe, retryMfe } from '../mfe-loaders'
import ErrorBoundary from './ErrorBoundary'
import type { MfeEntry } from '../mfe.config'
import type { MfeProps } from 'mfe-contract'

type Props = {
    mfe: MfeEntry
}

export default function MfeHost({ mfe }: Props) {
    const { user } = useAppContext()
    const navigate = useNavigate()
    const [attempt, setAttempt] = useState(0)

    const retry = useCallback(() => {
        retryMfe(mfe)
        setAttempt(n => n + 1)
    }, [mfe])

    const Lazy = getLazyMfe(mfe.module)
    const props: MfeProps = { user, basePath: mfe.path, navigate }

    return (
        <ErrorBoundary
            key={`${mfe.module}:${attempt}`}
            label={mfe.label}
            module={mfe.module}
            onRetry={retry}
        >
            <Suspense fallback={<div>Loading {mfe.label}…</div>}>
                {/*
                  Lazy is a pure cache lookup from getLazyMfe — the React.lazy
                  was actually created at startup in main.tsx via registerMfeLazy.
                  The lint rule can't trace that across function boundaries.
                */}
                {/* eslint-disable-next-line react-hooks/static-components */}
                <Lazy {...props} />
            </Suspense>
        </ErrorBoundary>
    )
}

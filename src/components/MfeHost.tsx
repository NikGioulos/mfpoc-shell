import { Suspense, useCallback, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAppContext } from '../context/useAppContext'
import { getLazyMfe, retryMfe } from '../mfe-loaders'
import { emit as auditEmit } from '../audit'
import ErrorBoundary from './ErrorBoundary'
import type { MfeEntry } from '../mfe.config'
import type { AuditApi, MfeProps } from 'mfe-contract'

// Module-scope so the identity is stable across renders — no useless lazy
// re-creates inside MFEs from a fresh callback every time MfeHost renders.
const audit: AuditApi = { emit: auditEmit }

type Props = {
    mfe: MfeEntry
}

export default function MfeHost({ mfe }: Props) {
    const { user, selectedMandator } = useAppContext()
    const navigate = useNavigate()
    const [attempt, setAttempt] = useState(0)

    const retry = useCallback(() => {
        retryMfe(mfe)
        setAttempt(n => n + 1)
    }, [mfe])

    // Gate: the shell guarantees a non-null selectedMandator in MfeProps, so
    // we refuse to render the MFE until the user has picked one. All hooks
    // above this point are called unconditionally — the early return is safe.
    if (!selectedMandator) {
        return (
            <div style={{ padding: 20, color: 'var(--text)' }}>
                <h3 style={{ marginTop: 0, color: 'var(--text-h)' }}>{mfe.label}</h3>
                <p>Pick a mandator from the header to use this section.</p>
            </div>
        )
    }

    const Lazy = getLazyMfe(mfe.module)
    const props: MfeProps = {
        user,
        basePath: mfe.path,
        navigate,
        selectedMandator,
        audit,
    }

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

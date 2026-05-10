import { Component, type ReactNode } from 'react'

type Props = {
    children: ReactNode
    /** Human-readable name of the MFE shown to end users (e.g. "Customers"). */
    label?: string
    /** Technical module string for diagnostics (e.g. "customers/CustomersApp"). */
    module?: string
    /** Called when the user clicks "Retry". Caller decides what to invalidate. */
    onRetry?: () => void
}

type State = {
    error: Error | null
}

export default class ErrorBoundary extends Component<Props, State> {
    state: State = { error: null }

    static getDerivedStateFromError(error: Error): State {
        return { error }
    }

    componentDidCatch(error: Error, info: { componentStack?: string | null }) {
        console.error('[MFE error]', this.props.module ?? this.props.label ?? '', error, info)
    }

    render() {
        const { error } = this.state
        if (!error) return this.props.children

        const { label, module, onRetry } = this.props
        const friendly = label ?? module ?? 'This module'
        return (
            <div
                style={{
                    padding: 20,
                    border: '1px solid var(--border)',
                    borderRadius: 6,
                    background: 'var(--code-bg)',
                    color: 'var(--text-h)',
                    maxWidth: 600,
                }}
                role="alert"
            >
                <h3 style={{ marginTop: 0 }}>{friendly} is temporarily unavailable</h3>
                <p style={{ margin: '8px 0' }}>
                    We couldn't load this module right now. Try again, or come back later.
                </p>
                {onRetry && (
                    <button
                        onClick={onRetry}
                        style={{
                            padding: '6px 12px',
                            border: '1px solid var(--border)',
                            borderRadius: 4,
                            background: 'var(--bg)',
                            color: 'var(--text-h)',
                            cursor: 'pointer',
                        }}
                    >
                        Retry
                    </button>
                )}
                <details style={{ marginTop: 12, fontSize: 13, color: 'var(--text)' }}>
                    <summary>Technical details</summary>
                    <pre style={{ whiteSpace: 'pre-wrap', margin: '8px 0 0' }}>
                        {module && `module: ${module}\n`}
                        {error.message}
                    </pre>
                </details>
            </div>
        )
    }
}

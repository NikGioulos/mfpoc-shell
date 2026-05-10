import { Component, type ReactNode } from 'react'

type Props = {
    children: ReactNode
    label?: string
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
        console.error('[MFE error]', this.props.label ?? '', error, info)
    }

    render() {
        if (this.state.error) {
            return (
                <div style={{ padding: 20, color: 'crimson', fontFamily: 'monospace' }}>
                    <h3>Failed to render {this.props.label ?? 'MFE'}</h3>
                    <pre>{this.state.error.message}</pre>
                    <p>See browser console for the full stack trace.</p>
                </div>
            )
        }
        return this.props.children
    }
}

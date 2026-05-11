/**
 * Shell-owned audit bus. MFEs emit fire-and-forget events via MfeProps.audit;
 * the shell forwards them to any number of subscribed consumers (console in
 * dev, audit backend / metrics service / activity widget in prod).
 *
 * MFEs only see `emit`. Subscription is shell-internal — never exposed to
 * MFEs — so the bus can't be (mis)used as a cross-team coordination channel.
 *
 * The full envelope (with `ts`) lives here, not in `mfe-contract`, because
 * MFEs neither receive events nor introspect their own emissions.
 */

export type AuditEvent = {
    type: string
    payload?: Record<string, unknown>
    ts: number
}

type Listener = (event: AuditEvent) => void

const listeners = new Set<Listener>()

export function emit(input: { type: string; payload?: Record<string, unknown> }): void {
    const event: AuditEvent = { ...input, ts: Date.now() }
    for (const listener of listeners) {
        try {
            listener(event)
        } catch (err) {
            // One bad consumer shouldn't take down the rest.
            console.error('[audit] listener threw', err)
        }
    }
}

export function subscribe(listener: Listener): () => void {
    listeners.add(listener)
    return () => {
        listeners.delete(listener)
    }
}

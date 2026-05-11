import type { Mandator } from 'mfe-contract'

/**
 * Mandators the user is allowed to pick. In production these would come from
 * a mandators service (probably filtered by the user's role/region); for the
 * PoC they're hardcoded.
 */
export const availableMandators: Mandator[] = [
    { id: '001', name: 'Switzerland' },
    { id: '047', name: 'Taiwan' },
    { id: '122', name: 'Japan' },
]

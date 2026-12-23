import { expect, it } from 'vitest'
import type { SyncActivity } from '../sync/status'
import { needsAttention } from './ScreenTitle'

const signedIn = (activity: SyncActivity) => ({ phase: 'signed-in' as const, email: null, activity, message: '' })

it('avisa solo lo que necesita que alguien decida', () => {
  expect((['error', 'not-allowed', 'other-account', 'restored'] as const).every((a) => needsAttention(signedIn(a)))).toBe(true)
  expect((['idle', 'syncing', 'offline'] as const).some((a) => needsAttention(signedIn(a)))).toBe(false)
  expect(needsAttention({ phase: 'signed-out', message: '' })).toBe(false)
})

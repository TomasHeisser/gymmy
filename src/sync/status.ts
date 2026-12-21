import { useSyncExternalStore } from 'react'

export type SyncActivity = 'idle' | 'syncing' | 'offline' | 'error' | 'not-allowed' | 'other-account' | 'restored'

export type CloudStatus =
  | { phase: 'loading' }
  | { phase: 'signed-out'; message: string }
  | { phase: 'signed-in'; email: string | null; activity: SyncActivity; message: string }

let current: CloudStatus = { phase: 'loading' }
const listeners = new Set<() => void>()

export const getStatus = () => current

export function setStatus(next: CloudStatus): void {
  current = next
  listeners.forEach((notify) => notify())
}

function subscribe(notify: () => void) {
  listeners.add(notify)
  return () => listeners.delete(notify)
}

export const useCloudStatus = () => useSyncExternalStore(subscribe, getStatus)

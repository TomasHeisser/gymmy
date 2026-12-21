import type { RemoteRow } from './rows'

export interface RemoteChange {
  table: string
  /** Versión del servidor que este dispositivo conocía. `null` si nunca la vio. */
  base: number | null
  row: RemoteRow
}

export type PushResult = { status: 'ok'; seq: number } | { status: 'conflict' } | { status: 'error'; message: string }

/** Lo que el motor necesita de la nube. En los tests lo cumple un Postgres en memoria. */
export interface Remote {
  pull(userId: string, after: number, limit: number): Promise<{ table: string; seq: number; row: RemoteRow }[]>
  push(userId: string, changes: RemoteChange[]): Promise<PushResult[]>
}

export type RemoteErrorKind = 'network' | 'not-allowed' | 'account-changed' | 'server'

export class RemoteError extends Error {
  constructor(readonly kind: RemoteErrorKind, message: string) {
    super(message)
  }
}

/** Códigos que define la migración. */
export function errorKind(code: string | undefined): RemoteErrorKind {
  if (code === 'GY001') return 'account-changed'
  if (code === 'GY002') return 'not-allowed'
  return 'server'
}

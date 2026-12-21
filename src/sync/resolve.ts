import type { Base, Session } from '../db/schema'
import { SETTINGS_ID } from '../db/seed'
import type { SyncTable } from './rows'

const time = (iso: string) => Date.parse(iso)

/** Fila de la rutina inicial que nadie editó. */
export function isUntouchedSeed(row: Base): boolean {
  return row.createdAt === row.updatedAt && (row.id.startsWith('seed-') || row.id === SETTINGS_ID)
}

/**
 * Elige entre dos versiones de una fila que cambiaron por separado (ADR 0009).
 * No recibe los casos sin conflicto: si solo cambió un lado, gana ese lado.
 */
export function resolve(table: SyncTable, local: Base, remote: Base): 'local' | 'remote' {
  // Instalar la app no es editar, aunque haya pasado después.
  if (isUntouchedSeed(local) !== isUntouchedSeed(remote)) return isUntouchedSeed(local) ? 'remote' : 'local'
  if (isUntouchedSeed(local)) return 'remote'

  if (table === 'sessions') {
    // El cierre automático (RN-10) lo hace cualquier dispositivo con lo que sabe en
    // ese momento. Uno desactualizado puede cerrar, o descartar, un entrenamiento que
    // siguió en el otro: vale la versión con actividad más reciente, no la última escrita.
    const a = local as Session
    const b = remote as Session
    if ((a.deletedAt === null) !== (b.deletedAt === null)) return a.deletedAt === null ? 'local' : 'remote'
    const activity = time(a.finishedAt ?? a.updatedAt) - time(b.finishedAt ?? b.updatedAt)
    if (activity !== 0) return activity > 0 ? 'local' : 'remote'
  }
  return time(local.updatedAt) > time(remote.updatedAt) ? 'local' : 'remote'
}

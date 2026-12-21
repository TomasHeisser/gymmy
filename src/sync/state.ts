import Dexie, { type EntityTable, type Table } from 'dexie'
import type { SyncTable } from './rows'

/** Última versión de una fila que este dispositivo y la nube tuvieron en común. */
export interface Version {
  table: SyncTable
  id: string
  updatedAt: string
  seq: number
}

/** Qué hacer con la nube después de importar un backup (ADR 0009). */
export type RestoreMode = 'merge' | 'replace'

export interface SyncMeta {
  id: 'sync'
  /** Cuenta a la que pertenecen los datos de este dispositivo. No cambia al cerrar sesión. */
  owner: string | null
  /** Último número del servidor ya bajado. */
  cursor: number
  restore: RestoreMode | null
  lastSyncAt: string | null
}

/**
 * Va en una base aparte para que exportar o importar un backup, que recorre todas
 * las tablas de la principal, no se lleve ni borre el estado de la sincronización.
 */
export class SyncDb extends Dexie {
  versions!: Table<Version, [SyncTable, string]>
  meta!: EntityTable<SyncMeta, 'id'>

  constructor(name = 'gymmy-sync') {
    super(name)
    this.version(1).stores({ versions: '[table+id]', meta: 'id' })
  }
}

export async function getMeta(state: SyncDb): Promise<SyncMeta> {
  return (await state.meta.get('sync')) ?? { id: 'sync', owner: null, cursor: 0, restore: null, lastSyncAt: null }
}

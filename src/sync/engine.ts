import type { Table } from 'dexie'
import { alive, type Base, type GymmyDb } from '../db/schema'
import { seedIfEmpty } from '../db/seed'
import type { Remote, RemoteChange } from './remote'
import { resolve } from './resolve'
import { fromRemote, localName, remoteName, SYNC_TABLES, type SyncTable, toRemote } from './rows'
import { getMeta, type RestoreMode, type SyncDb, type Version } from './state'

const PULL_LIMIT = 1000
const PUSH_LIMIT = 200
const MAX_ROUNDS = 5
/** Un reloj apenas atrasado no es un backup viejo. */
const CLOCK_MARGIN_MS = 5 * 60_000

export type SyncResult =
  | { status: 'done'; rejected: string[] }
  /** Los datos del dispositivo son de otra cuenta. No se subió ni se bajó nada. */
  | { status: 'other-account' }
  /** Se importó un backup: falta decidir qué pasa con la nube. No se subió ni se bajó nada. */
  | { status: 'restored' }

interface Device {
  db: GymmyDb
  state: SyncDb
}

interface Change {
  table: SyncTable
  row: Base
  base: number | null
}

const key = (table: string, id: string) => `${table}/${id}`
const tableOf = (db: GymmyDb, name: SyncTable) => db.table(name) as Table<Base, string>

async function getVersions(state: SyncDb): Promise<Map<string, Version>> {
  return new Map((await state.versions.toArray()).map((v) => [key(v.table, v.id), v]))
}

/**
 * Compara el dispositivo con la última versión compartida. Lo distinto está sin
 * subir: no hace falta una cola, y no se pierde nada si la app se cierra (ADR 0008).
 */
async function scan({ db, state }: Device): Promise<{ changes: Change[]; restored: boolean }> {
  const versions = await getVersions(state)
  const changes: Change[] = []
  let restored = false
  await db.transaction('r', db.tables, async () => {
    for (const table of SYNC_TABLES) {
      for (const row of await tableOf(db, table).toArray()) {
        const version = versions.get(key(table, row.id))
        versions.delete(key(table, row.id))
        if (version?.updatedAt === row.updatedAt) continue
        if (version && Date.parse(row.updatedAt) < Date.parse(version.updatedAt) - CLOCK_MARGIN_MS) restored = true
        changes.push({ table, row, base: version?.seq ?? null })
      }
    }
  })
  // La app nunca borra filas de verdad: si falta una ya compartida, se reemplazaron los datos.
  if (versions.size > 0) restored = true
  return { changes, restored }
}

export const countPending = async (device: Device) => (await scan(device)).changes.length

/** Baja las novedades. Devuelve cuántas filas cambió en el dispositivo. */
async function pull({ db, state }: Device, remote: Remote, userId: string, now: Date): Promise<number> {
  const meta = await getMeta(state)
  const incoming = new Map<string, { table: SyncTable; row: Base; seq: number }>()
  let cursor = meta.cursor
  // Se baja todo antes de guardar, para no mostrar series sin su entrenamiento.
  for (;;) {
    const page = await remote.pull(userId, cursor, PULL_LIMIT)
    for (const { table, seq, row } of page) {
      const name = localName(table)
      if (name) incoming.set(key(name, String(row.id)), { table: name, row: fromRemote(row), seq })
      cursor = seq
    }
    if (page.length < PULL_LIMIT) break
  }
  // Recién acá se sabe que la cuenta está autorizada. Va antes de mezclar datos suyos.
  if (meta.owner !== userId) await state.meta.put({ ...meta, owner: userId })

  const versions = await getVersions(state)
  const news = [...incoming.values()].filter(({ table, row, seq }) => versions.get(key(table, row.id))?.seq !== seq)
  let applied = 0
  await db.transaction('rw', db.tables, async () => {
    for (const table of SYNC_TABLES) {
      const rows = news.filter((n) => n.table === table)
      const locals = await tableOf(db, table).bulkGet(rows.map((n) => n.row.id))
      const writes = rows.flatMap(({ row }, i) => decide(table, locals[i], row, versions.get(key(table, row.id)), meta.restore, now))
      await tableOf(db, table).bulkPut(writes)
      applied += writes.length
    }
    if (news.some((n) => n.table === 'trainingWeeks')) await mergeWeeks(db, now)
  })
  // Después de los datos: si la app se cierra en el medio, se repite la bajada y no pasa nada.
  await state.transaction('rw', state.versions, state.meta, async () => {
    await state.versions.bulkPut(news.map(({ table, row, seq }) => ({ table, id: row.id, updatedAt: row.updatedAt, seq })))
    await state.meta.put({ ...meta, owner: userId, cursor, restore: null })
  })
  return applied
}

/** Qué escribir en el dispositivo ante una fila que llega. Vacío si queda la local. */
function decide(table: SyncTable, local: Base | undefined, remote: Base, version: Version | undefined, restore: RestoreMode | null, now: Date): Base[] {
  const at = now.toISOString()
  if (restore === 'replace') {
    // Volver al backup es un cambio de hoy: así también les gana a los otros dispositivos.
    if (!local) return [alive(remote) ? { ...remote, deletedAt: at, updatedAt: at } : remote]
    return local.updatedAt === remote.updatedAt ? [] : [{ ...local, updatedAt: at }]
  }
  if (!local) return [remote]
  if (local.updatedAt === remote.updatedAt) return []
  const changedHere = local.updatedAt !== version?.updatedAt
  if (!changedHere || resolve(table, local, remote) === 'remote') return [remote]
  if (Date.parse(local.updatedAt) > Date.parse(remote.updatedAt)) return []
  // Ganó con una fecha más vieja. Sin renovarla parecería un backup importado.
  return [{ ...local, updatedAt: new Date(Math.max(now.getTime(), Date.parse(remote.updatedAt) + 1)).toISOString() }]
}

/**
 * Dos dispositivos pueden crear la misma semana sin conexión. Queda la de menor id,
 * que es la que ya usa la app, para que los dos elijan la misma.
 */
async function mergeWeeks(db: GymmyDb, now: Date): Promise<void> {
  const at = now.toISOString()
  const weeks = await db.trainingWeeks.filter(alive).toArray()
  for (const group of Map.groupBy(weeks, (w) => w.weekStart).values()) {
    if (group.length < 2) continue
    const [kept, ...rest] = group.toSorted((a, b) => (a.id < b.id ? -1 : 1))
    const latest = group.reduce((a, b) => (Date.parse(b.updatedAt) > Date.parse(a.updatedAt) ? b : a))
    await db.trainingWeeks.bulkPut(rest.map((w) => ({ ...w, deletedAt: at, updatedAt: at })))
    const isPaused = latest.isPaused ?? false
    if (kept!.isDeload !== latest.isDeload || (kept!.isPaused ?? false) !== isPaused) {
      await db.trainingWeeks.update(kept!.id, { isDeload: latest.isDeload, isPaused, updatedAt: at })
    }
  }
}

async function push(device: Device, remote: Remote, userId: string) {
  const { changes, restored } = await scan(device)
  let conflicts = 0
  const rejected: string[] = []
  if (restored) return { restored, conflicts, rejected }
  for (let i = 0; i < changes.length; i += PUSH_LIMIT) {
    const batch = changes.slice(i, i + PUSH_LIMIT)
    const results = await remote.push(userId, batch.map(({ table, row, base }): RemoteChange => ({ table: remoteName(table), base, row: toRemote(row) })))
    const saved: Version[] = []
    batch.forEach(({ table, row }, j) => {
      const result = results[j]
      // Se anota lo que se envió: si la fila cambió mientras tanto, sigue pendiente.
      if (result?.status === 'ok') saved.push({ table, id: row.id, updatedAt: row.updatedAt, seq: result.seq })
      else if (result?.status === 'conflict') conflicts++
      else rejected.push(`${table}: ${result?.message ?? 'sin respuesta'}`)
    })
    // Por lote: si se corta la señal, lo ya subido no se repite.
    await device.state.versions.bulkPut(saved)
  }
  return { restored, conflicts, rejected }
}

/** Baja, resuelve y sube. Se puede cortar en cualquier punto y volver a llamar. */
export async function sync(device: Device, remote: Remote, userId: string, now: () => Date = () => new Date()): Promise<SyncResult> {
  const { owner } = await getMeta(device.state)
  if (owner !== null && owner !== userId) {
    // Falla si la cuenta no está autorizada: no hay que ofrecerle borrar los datos de otro.
    await remote.pull(userId, Number.MAX_SAFE_INTEGER, 1)
    return { status: 'other-account' }
  }
  if ((await scan(device)).restored) return { status: 'restored' }

  let rejected: string[] = []
  for (let round = 0; round < MAX_ROUNDS; round++) {
    await pull(device, remote, userId, now())
    const result = await push(device, remote, userId)
    if (result.restored) return { status: 'restored' }
    rejected = result.rejected
    // Un conflicto es que otro dispositivo subió algo recién: se baja y se resuelve.
    if (result.conflicts === 0) break
  }
  await device.state.meta.update('sync', { lastSyncAt: now().toISOString() })
  return { status: 'done', rejected }
}

/** Respuesta a `restored`. La próxima sincronización baja todo y aplica lo elegido. */
export async function chooseRestore({ state }: Device, mode: RestoreMode): Promise<void> {
  await state.transaction('rw', state.versions, state.meta, async () => {
    const meta = await getMeta(state)
    await state.versions.clear()
    await state.meta.put({ ...meta, cursor: 0, restore: mode })
  })
}

/** Respuesta a `other-account`: vacía el dispositivo para usarlo con otra cuenta. */
export async function resetDevice({ db, state }: Device): Promise<void> {
  // Primero los datos: al revés, un corte dejaría datos ajenos sin dueño, listos para subirse.
  await db.transaction('rw', db.tables, async () => {
    for (const table of db.tables) await table.clear()
    await seedIfEmpty(db)
  })
  await state.transaction('rw', state.versions, state.meta, async () => {
    await state.versions.clear()
    await state.meta.clear()
  })
}

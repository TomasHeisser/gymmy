import type { Base, GymmyDb } from '../db/schema'

/** Orden de envío: padres antes que hijos. */
export const SYNC_TABLES = [
  'gyms', 'exercises', 'routines', 'routineDays', 'routineExercises', 'settings',
  'trainingWeeks', 'sessions', 'sessionExercises', 'sets',
  'profile', 'bodyWeights', 'bodyMeasurements',
] as const satisfies (keyof GymmyDb)[]

export type SyncTable = (typeof SYNC_TABLES)[number]
export type RemoteRow = Record<string, unknown>

const toSnake = (name: string) => name.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)
const toCamel = (name: string) => name.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase())

const REMOTE_NAMES = new Map<string, SyncTable>(SYNC_TABLES.map((name) => [toSnake(name), name]))
export const remoteName = (table: SyncTable) => toSnake(table)
/** `undefined` si el servidor tiene una tabla que esta versión de la app no conoce. */
export const localName = (table: string) => REMOTE_NAMES.get(table)

// Solo cambian los nombres del primer nivel: `plan` es una copia en JSON y viaja como está.
export function toRemote(row: Base): RemoteRow {
  return Object.fromEntries(Object.entries(row).map(([key, value]) => [toSnake(key), value]))
}

/** Opcionales en la app: sin valor, no se guardan. Así una fila que nadie editó es igual en todos los dispositivos. */
const OPTIONAL = new Set(['reps_by_set', 'is_paused', 'calorie_adjustment', 'to_failure', 'failure_goal', 'warmup_sets'])

export function fromRemote(row: RemoteRow): Base {
  const present = Object.entries(row).filter(([key, value]) => !OPTIONAL.has(key) || value !== null)
  return Object.fromEntries(present.map(([key, value]) => [
    toCamel(key),
    // Postgres escribe +00:00 y la app compara y ordena textos terminados en Z.
    key.endsWith('_at') && typeof value === 'string' ? new Date(value).toISOString() : value,
  ])) as unknown as Base
}

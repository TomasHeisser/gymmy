import { alive, type Base, type GymmyDb } from './schema'
import { getActiveRoutine } from './workouts'

const APP = 'gymmy'
const VERSION = 2
/** Tablas que no existían en los backups de la versión 1. */
const ADDED_IN_V2 = ['profile', 'bodyWeights', 'bodyMeasurements']

interface Backup {
  app: typeof APP
  type: 'backup'
  version: number
  exportedAt: string
  tables: Record<string, Base[]>
}

interface InitialWeights {
  app: typeof APP
  type: 'initial-weights'
  weights: { day: string; exercise: string; kg: number }[]
}

export type GymmyFile = Backup | InitialWeights

/** Error con un mensaje pensado para mostrar. */
export class FileError extends Error {}

export async function exportBackup(db: GymmyDb, now = new Date()): Promise<Backup> {
  const tables: Backup['tables'] = {}
  // En una transacción, para que todas las tablas correspondan al mismo momento.
  await db.transaction('r', db.tables, async () => {
    for (const table of db.tables) tables[table.name] = await table.toArray()
  })
  return { app: APP, type: 'backup', version: VERSION, exportedAt: now.toISOString(), tables }
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Revisa el archivo completo antes de tocar los datos. */
export function parseFile(db: GymmyDb, text: string): GymmyFile {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new FileError('El archivo no es un JSON válido.')
  }
  if (!isObject(data) || data.app !== APP) throw new FileError('El archivo no es de Gymmy.')

  if (data.type === 'initial-weights') {
    const valid = Array.isArray(data.weights) && data.weights.every((w) =>
      isObject(w) && typeof w.day === 'string' && typeof w.exercise === 'string' && typeof w.kg === 'number' && w.kg >= 0)
    if (!valid) throw new FileError('El archivo de pesos está incompleto.')
    return data as unknown as InitialWeights
  }

  if (data.type !== 'backup' || !isObject(data.tables)) throw new FileError('El archivo no es un backup.')
  if (data.version === 1) upgradeFromV1(data.tables)
  else if (data.version !== VERSION) throw new FileError('El backup es de otra versión de Gymmy.')
  for (const { name } of db.tables) {
    const rows = data.tables[name]
    const valid = Array.isArray(rows) && rows.every((r) => isObject(r) && typeof r.id === 'string' && typeof r.updatedAt === 'string')
    if (!valid) throw new FileError(`Al backup le faltan datos (${name}).`)
  }
  if ((data.tables.settings as unknown[]).length === 0) throw new FileError('El backup está vacío.')
  return data as unknown as Backup
}

function upgradeFromV1(tables: Record<string, unknown>): void {
  for (const name of ADDED_IN_V2) tables[name] ??= []
  if (Array.isArray(tables.routineExercises)) {
    tables.routineExercises = tables.routineExercises.map((r) => (isObject(r) ? { supersetGroup: null, ...r } : r))
  }
}

/** Reemplaza todo. Si algo falla, la transacción deja los datos como estaban. */
export async function restoreBackup(db: GymmyDb, backup: Backup): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    for (const table of db.tables) {
      await table.clear()
      await table.bulkAdd(backup.tables[table.name] ?? [])
    }
  })
}

const normalize = (text: string) => text.trim().toLowerCase()

/** Carga pesos de arranque en la rutina activa. No crea entrenamientos ni cambia el historial. */
export async function importInitialWeights(db: GymmyDb, file: InitialWeights, now = new Date()) {
  return db.transaction('rw', db.tables, async () => {
    const active = await getActiveRoutine(db)
    const exercises = await db.exercises.filter(alive).toArray()
    const missing: string[] = []
    let loaded = 0
    for (const { day, exercise, kg } of file.weights) {
      const exerciseId = exercises.find((e) => normalize(e.name) === normalize(exercise))?.id
      const planned = active?.days.find((d) => normalize(d.name) === normalize(day))?.exercises.find((e) => e.exerciseId === exerciseId)
      if (!planned) {
        missing.push(`${exercise} (${day})`)
        continue
      }
      await db.routineExercises.update(planned.id, { initialWeightKg: kg, updatedAt: now.toISOString() })
      loaded++
    }
    return { loaded, missing }
  })
}

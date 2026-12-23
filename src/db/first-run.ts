import { isUntouchedSeed } from '../sync/resolve'
import type { Base, GymmyDb } from './schema'
import { SEED_ROUTINE_ID, SETTINGS_ID } from './seed'

/**
 * Verdadero mientras nadie usó la app: está solo la rutina de ejemplo, sin tocar.
 * Se deduce de los datos y no de una marca, para que después de iniciar sesión
 * en un dispositivo nuevo alcance con que bajen los propios.
 */
export async function isFirstRun(db: GymmyDb): Promise<boolean> {
  const settings = await db.settings.get(SETTINGS_ID)
  if (settings?.activeRoutineId !== SEED_ROUTINE_ID || (await db.sessions.count()) > 0) return false
  const rows: Base[][] = await Promise.all([db.routines.toArray(), db.routineDays.toArray(), db.routineExercises.toArray()])
  return rows.flat().every(isUntouchedSeed)
}

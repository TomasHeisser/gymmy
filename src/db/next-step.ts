import { findNextUp } from '../domain/next-up'
import { alive, type GymmyDb } from './schema'
import { getToday } from './today'
import { getExercise, getOpenSession, getSessionExercises, getSuperset, type SetState } from './workouts'

/** Ejercicio de la última serie confirmada: no importa qué pantalla se esté mirando. */
async function getLastWorked(db: GymmyDb): Promise<string | null> {
  const open = await getOpenSession(db)
  if (!open) return null
  const rows = await getSessionExercises(db, [open.id])
  const sets = await db.sets.where('sessionExerciseId').anyOf(rows.map((r) => r.id)).filter((s) => alive(s) && s.completedAt !== null).toArray()
  if (sets.length === 0) return null
  const last = sets.reduce((a, b) => (b.completedAt! > a.completedAt! ? b : a))
  return rows.find((r) => r.id === last.sessionExerciseId)?.routineExerciseId ?? null
}

function describeNextSet(sets: SetState[]): string | null {
  const index = sets.findIndex((s) => s.completedAt === null)
  const next = sets[index]
  if (!next) return null
  if (next.type === 'warmup') return 'el calentamiento'
  if (next.type === 'drop') return 'el drop'
  return `la serie ${sets.slice(0, index + 1).filter((s) => s.type === 'working').length}`
}

/** Qué hacer al terminar el descanso: «la serie 2» o el nombre de otro ejercicio. `null` si no falta nada. */
export async function getNextStep(db: GymmyDb, now = new Date()): Promise<string | null> {
  const id = await getLastWorked(db)
  if (id) {
    const superset = await getSuperset(db, id, now)
    const other = superset?.members.find((m) => m.id === superset.turnId && m.id !== id)
    if (other) return other.name
    const state = await getExercise(db, id)
    const next = state && describeNextSet(state.sets)
    if (next) return next
  }
  const today = await getToday(db, null, now)
  const listed = [...(today?.day?.exercises ?? []), ...(today?.recovered ?? [])]
  const nextId = findNextUp(listed)
  return listed.find((e) => e.id === nextId)?.name ?? null
}

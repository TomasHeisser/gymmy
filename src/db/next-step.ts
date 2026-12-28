import { findNextUp } from '../domain/next-up'
import { alive, type GymmyDb } from './schema'
import { getToday } from './today'
import { getExercise, getOpenSession, getSessionExercises, getSuperset, type SetState } from './workouts'

export interface LastDone {
  exerciseId: string
  setId: string
  completedAt: string
}

/** La última serie confirmada: no importa qué pantalla se esté mirando. */
export async function getLastDone(db: GymmyDb): Promise<LastDone | null> {
  const open = await getOpenSession(db)
  if (!open) return null
  const rows = await getSessionExercises(db, [open.id])
  const sets = await db.sets.where('sessionExerciseId').anyOf(rows.map((r) => r.id)).filter((s) => alive(s) && s.completedAt !== null).toArray()
  if (sets.length === 0) return null
  const last = sets.reduce((a, b) => (b.completedAt! > a.completedAt! ? b : a))
  const exerciseId = rows.find((r) => r.id === last.sessionExerciseId)?.routineExerciseId
  return exerciseId ? { exerciseId, setId: last.id, completedAt: last.completedAt! } : null
}

function describeNextSet(sets: SetState[]): string | null {
  const index = sets.findIndex((s) => s.completedAt === null)
  const next = sets[index]
  if (!next) return null
  if (next.type === 'warmup') return 'la aproximación'
  if (next.type === 'drop') return 'el drop'
  return `la serie ${sets.slice(0, index + 1).filter((s) => s.type === 'working').length}`
}

/** El ejercicio que toca, mirando todo lo de hoy: también los que se dejaron antes y los recuperados. `null` si no falta ninguno. */
export async function getNextUp(db: GymmyDb, now = new Date()): Promise<{ id: string; name: string } | null> {
  const today = await getToday(db, null, now)
  const listed = [...(today?.day?.exercises ?? []), ...(today?.recovered ?? [])]
  const nextId = findNextUp(listed)
  return listed.find((e) => e.id === nextId) ?? null
}

export interface NextStep {
  /** «la serie 2» o el nombre de otro ejercicio. */
  label: string
  /** Dónde se hace. */
  exerciseId: string
}

/** Qué hacer al terminar el descanso. `null` si no falta nada. */
export async function getNextStep(db: GymmyDb, now = new Date()): Promise<NextStep | null> {
  const id = (await getLastDone(db))?.exerciseId
  if (id) {
    const superset = await getSuperset(db, id, now)
    const other = superset?.members.find((m) => m.id === superset.turnId && m.id !== id)
    if (other) return { label: other.name, exerciseId: other.id }
    const state = await getExercise(db, id)
    const label = state && describeNextSet(state.sets)
    if (label) return { label, exerciseId: id }
  }
  const next = await getNextUp(db, now)
  return next && { label: next.name, exerciseId: next.id }
}

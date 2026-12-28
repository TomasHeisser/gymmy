import { applyFailureGoal, laterDoneAt, restAfter, toggleSet } from '../domain/set-edits'
import { supersetRest } from '../domain/supersets'
import { getLastDone, getNextStep } from './next-step'
import type { GymmyDb } from './schema'
import { changeSets, clearRest, discardUntouched, type ExerciseState, getExercise, getSuperset, isDeloadWeek, startRest } from './workouts'

/**
 * Confirma o desmarca una serie y maneja el descanso. Recibe el estado buscado y
 * no "alternar": un doble toque confirma una sola vez. Devuelve si, al desmarcar,
 * el entrenamiento quedó vacío y se descartó.
 */
export async function setCompleted(
  db: GymmyDb, routineExerciseId: string, index: number, completed: boolean, now = new Date(),
): Promise<boolean> {
  return db.transaction('rw', db.tables, async () => {
    const isCompleted = (state: ExerciseState | null | undefined) => {
      const set = state?.sets[index]
      return set ? set.completedAt !== null : completed
    }
    const before = await getExercise(db, routineExerciseId)
    if (isCompleted(before) === completed) return false
    const wasLast = (await getLastDone(db))?.setId === before?.sets[index]?.id
    const isFirstTime = before?.prefill.previous.length === 0
    // Una descarga no se hace hasta el fallo, aunque la rutina lo pida.
    const goal = (await isDeloadWeek(db, now)) ? null : before?.planned.failureGoal
    await changeSets(db, routineExerciseId, (sets) => applyFailureGoal(toggleSet(sets, index, now.toISOString(), isFirstTime), index, goal), now)
    const state = await getExercise(db, routineExerciseId)
    // Sin peso o sin reps, la serie no se confirma.
    if (!state || isCompleted(state) !== completed) return false
    if (!completed) {
      // Sacar una anterior, para corregirla, no cambia el descanso de la última.
      if (wasLast) await resumeRest(db, now)
      return discardUntouched(db, now)
    }

    // Corregir una serie anterior no reinicia el descanso de la última.
    if (laterDoneAt(state.sets, index) !== null) return false
    const seconds = await getRestAfter(db, state, index, now)
    // Tras la última serie de todo el entrenamiento no hay nada para lo que descansar.
    if (seconds > 0 && (await getNextStep(db, now)) !== null) await startRest(db, seconds, now)
    else await clearRest(db, now)
    return false
  })
}

async function getRestAfter(db: GymmyDb, state: ExerciseState, index: number, now: Date): Promise<number> {
  const superset = await getSuperset(db, state.planned.id, now)
  return superset ? supersetRest(superset.members, state.planned.id, index) : restAfter(state.sets, index, state.restSeconds)
}

/** La última serie no se había hecho: sigue el descanso de la anterior, si todavía le queda tiempo. */
async function resumeRest(db: GymmyDb, now: Date): Promise<void> {
  const last = await getLastDone(db)
  const state = last && (await getExercise(db, last.exerciseId))
  const seconds = state ? await getRestAfter(db, state, state.sets.findIndex((s) => s.id === last.setId), now) : 0
  const from = new Date(last?.completedAt ?? now)
  if (seconds > 0 && from.getTime() + seconds * 1000 > now.getTime()) await startRest(db, seconds, now, from)
  else await clearRest(db, now)
}

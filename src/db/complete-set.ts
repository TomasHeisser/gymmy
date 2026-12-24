import { applyFailureGoal, laterDoneAt, restAfter, toggleSet } from '../domain/set-edits'
import { supersetRest } from '../domain/supersets'
import { getNextStep } from './next-step'
import type { GymmyDb } from './schema'
import { changeSets, clearRest, type ExerciseState, getExercise, getSuperset, isDeloadWeek, startRest } from './workouts'

/**
 * Confirma o desmarca una serie y, al confirmar, maneja el descanso. Recibe el
 * estado buscado y no "alternar": un doble toque confirma una sola vez.
 */
export async function setCompleted(
  db: GymmyDb, routineExerciseId: string, index: number, completed: boolean, now = new Date(),
): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    const isCompleted = (state: ExerciseState | null | undefined) => {
      const set = state?.sets[index]
      return set ? set.completedAt !== null : completed
    }
    const before = await getExercise(db, routineExerciseId)
    if (isCompleted(before) === completed) return
    const isFirstTime = before?.prefill.previous.length === 0
    // Una descarga no se hace hasta el fallo, aunque la rutina lo pida.
    const goal = (await isDeloadWeek(db, now)) ? null : before?.planned.failureGoal
    await changeSets(db, routineExerciseId, (sets) => applyFailureGoal(toggleSet(sets, index, now.toISOString(), isFirstTime), index, goal), now)
    const state = await getExercise(db, routineExerciseId)
    // Sin peso o sin reps, la serie no se confirma.
    if (!completed || !isCompleted(state)) return

    // Corregir una serie anterior no reinicia el descanso de la última.
    if (state && laterDoneAt(state.sets, index) !== null) return
    const superset = await getSuperset(db, routineExerciseId, now)
    const seconds = superset ? supersetRest(superset.members, routineExerciseId, index)
      : state ? restAfter(state.sets, index, state.restSeconds) : 0
    // Tras la última serie de todo el entrenamiento no hay nada para lo que descansar.
    if (seconds > 0 && (await getNextStep(db, now)) !== null) await startRest(db, seconds, now)
    else await clearRest(db, now)
  })
}

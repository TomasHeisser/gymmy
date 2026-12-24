import { prefill } from '../domain/prefill'
import { applyFailureGoal, canConfirm } from '../domain/set-edits'
import { localDate, parseLocalDate, weekStart } from '../domain/week'
import { alive, type GymmyDb, newRow, type RoutineExercise, type SessionExercise, type WorkoutSet } from './schema'
import { ensureWeekOf, getActiveRoutine, getHistory } from './workouts'

/** No se sabe a qué hora se entrenó. Se corrige después, como cualquier otro. */
const START_HOUR = 18
const MINUTES = 60

/**
 * RF-49: carga un entrenamiento de un día que ya pasó, con lo de la última vez ya
 * hecho. Devuelve su id, o `null` si la fecha no pasó o el día no es de la rutina.
 */
export async function addPastWorkout(db: GymmyDb, dayId: string, date: string, now = new Date()): Promise<string | null> {
  return db.transaction('rw', db.tables, async () => {
    const start = parseLocalDate(date)
    if (localDate(start) !== date || date >= localDate(now) || date < '2000-01-01') return null
    const active = await getActiveRoutine(db)
    const day = active?.days.find((d) => d.id === dayId)
    if (!active || !day) return null

    // Un doble toque no lo carga dos veces: la transacción pone a los dos en fila.
    const existing = await db.sessions.filter((s) => alive(s) && s.date === date && s.routineDayId === dayId).first()
    if (existing) return existing.id

    start.setHours(START_HOUR)
    const startedAt = start.toISOString()
    const finishedAt = new Date(start.getTime() + MINUTES * 60_000).toISOString()
    const { gymId } = active.routine
    // Antes de agregar el entrenamiento, para que no cuente como «la última vez».
    const exercises = await Promise.all(day.exercises.map((planned) => fill(db, planned, gymId, startedAt)))
    const week = await ensureWeekOf(db, weekStart(start), now)

    const session = {
      ...newRow(now), weekStart: weekStart(start), date, gymId, routineDayId: day.id, dayName: day.name,
      startedAt, finishedAt, isBadDay: false, restStartedAt: null, restEndsAt: null, notes: '',
    }
    await db.sessions.add(session)
    for (const [position, { planned, restSeconds, sets }] of exercises.entries()) {
      const { id: routineExerciseId, exerciseId, sets: plannedSets, repsMin, repsMax } = planned
      const row: SessionExercise = { ...newRow(now), sessionId: session.id, routineExerciseId, exerciseId, position, sets: plannedSets, repsMin, repsMax, restSeconds }
      await db.sessionExercises.add(row)
      // Sin peso no hay serie hecha: queda para agregarla.
      const done = sets.map((set) => ({ ...set, id: null, completedAt: canConfirm(set) ? finishedAt : null }))
      const goal = week?.isDeload ? null : planned.failureGoal
      const marked = done.reduce((all, _, i) => applyFailureGoal(all, i, goal), done)
      await db.sets.bulkAdd(marked.map((set, i): WorkoutSet => ({ ...set, ...newRow(now), sessionExerciseId: row.id, position: i })))
    }
    return session.id
  })
}

/** Lo de la última vez antes de ese día. Si no hubo ninguna, lo que se hizo después orienta mejor que nada. */
async function fill(db: GymmyDb, planned: RoutineExercise, gymId: string, before: string) {
  const exercise = await db.exercises.get(planned.exerciseId)
  if (!exercise) return { planned, restSeconds: planned.restSeconds ?? 0, sets: [] }
  const history = await getHistory(db, exercise.id)
  const from = (past: typeof history) => prefill({ ...planned, routineExerciseId: planned.id, equipment: exercise.equipment, weightStepKg: exercise.weightStepKg, gymId, history: past })
  const earlier = from(history.filter((p) => p.startedAt < before))
  return { planned, restSeconds: planned.restSeconds ?? exercise.defaultRestSeconds, sets: (earlier.previous.length > 0 ? earlier : from(history)).sets }
}

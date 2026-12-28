import { type BodyWeightEntry, buildWeeks, countStreak, type DoneExercise, type DoneWorkout, type MetricsInput, type PlanDay, type Streak } from '../domain/metrics'
import type { PlannedSets } from '../domain/muscle-week'
import { weekStart } from '../domain/week'
import { alive, byPosition, type GymmyDb, type Session, type SessionExercise, type TrainingWeek, type WorkoutSet } from './schema'
import { getActiveRoutine } from './workouts'

interface PlannedDay extends PlanDay {
  exercises: PlannedSets[]
}

export interface MetricsData extends MetricsInput {
  weeks: TrainingWeek[]
  /** Plan vigente, para la semana en curso. */
  currentPlan: PlannedDay[] | null
  gymNames: Map<string, string>
  routineNames: Map<string, string>
}

/**
 * Lee todo el registro de una vez: para tres años son unas 20.000 series, y
 * recorrer la tabla entera es más rápido que pedirlas por índice.
 */
export async function loadMetrics(db: GymmyDb): Promise<MetricsData> {
  return db.transaction('r', db.tables, async () => {
    const [context, active, sessions, rows, sets] = await Promise.all([
      loadContext(db), getActiveRoutine(db), db.sessions.toArray(), db.sessionExercises.toArray(), db.sets.toArray(),
    ])
    return {
      ...context,
      workouts: assemble(sessions, rows, sets, context.weeks),
      currentPlan: active?.days.map((d) => ({ dayId: d.id, exercises: d.exercises.map((e) => ({ routineExerciseId: e.id, exerciseId: e.exerciseId, sets: e.sets })) })) ?? null,
    }
  })
}

/** RN-16. `null` antes del primer entrenamiento. */
export async function getStreak(db: GymmyDb, now = new Date()): Promise<Streak | null> {
  const data = await loadMetrics(db)
  return data.workouts.length === 0 ? null : countStreak(buildWeeks(data, weekStart(now), data.currentPlan))
}

/** Como `loadMetrics`, pero solo con el historial de un ejercicio. */
export async function loadExerciseMetrics(db: GymmyDb, exerciseId: string): Promise<MetricsData> {
  return db.transaction('r', db.tables, async () => {
    const [context, rows] = await Promise.all([loadContext(db), db.sessionExercises.where({ exerciseId }).toArray()])
    const [sessions, sets] = await Promise.all([
      db.sessions.bulkGet([...new Set(rows.map((r) => r.sessionId))]),
      Promise.all(rows.map((r) => db.sets.where({ sessionExerciseId: r.id }).toArray())),
    ])
    return { ...context, workouts: assemble(sessions.filter((s) => s !== undefined), rows, sets.flat(), context.weeks), currentPlan: null }
  })
}

async function loadContext(db: GymmyDb) {
  // Ejercicios, gimnasios y rutinas borrados también: el historial los sigue nombrando (RN-12).
  const [exercises, gyms, routines, weeks, bodyWeights] = await Promise.all([
    db.exercises.toArray(), db.gyms.toArray(), db.routines.toArray(),
    db.trainingWeeks.filter(alive).toArray(), db.bodyWeights.filter(alive).toArray(),
  ])
  return {
    exercises,
    weeks,
    // Con dos pesos el mismo día vale el último que se cargó.
    bodyWeights: bodyWeights.sort((a, b) => a.date.localeCompare(b.date) || a.updatedAt.localeCompare(b.updatedAt)) satisfies BodyWeightEntry[],
    gymNames: new Map(gyms.map((g) => [g.id, g.name])),
    routineNames: new Map(routines.map((r) => [r.id, r.name])),
  }
}

function assemble(sessions: Session[], rows: SessionExercise[], sets: WorkoutSet[], weeks: MetricsInput['weeks']): DoneWorkout[] {
  const deloads = new Set(weeks.filter((w) => w.isDeload).map((w) => w.weekStart))
  const setsByRow = new Map<string, WorkoutSet[]>()
  for (const set of sets) {
    if (!alive(set) || set.completedAt === null) continue
    const own = setsByRow.get(set.sessionExerciseId)
    if (own) own.push(set)
    else setsByRow.set(set.sessionExerciseId, [set])
  }
  const exercisesBySession = new Map<string, DoneExercise[]>()
  for (const row of rows.filter(alive).sort(byPosition)) {
    const done = setsByRow.get(row.id)
    if (!done) continue
    const exercise = { exerciseId: row.exerciseId, routineExerciseId: row.routineExerciseId, sets: done.sort(byPosition) }
    const own = exercisesBySession.get(row.sessionId)
    if (own) own.push(exercise)
    else exercisesBySession.set(row.sessionId, [exercise])
  }
  return sessions.filter(alive).flatMap((s) => {
    const exercises = exercisesBySession.get(s.id)
    if (!exercises) return []
    return [{
      id: s.id, date: s.date, weekStart: s.weekStart, startedAt: s.startedAt, gymId: s.gymId, routineDayId: s.routineDayId,
      isFinished: s.finishedAt !== null, isBadDay: s.isBadDay, isDeload: deloads.has(s.weekStart), exercises,
    }]
  })
}

import { bodyWeightOn, buildTracks, buildWeeks, countStreak, setVolume, type TrackPoint } from '../domain/metrics'
import { advise } from '../domain/advice'
import { comparable } from '../domain/prefill'
import { improvement } from '../domain/progression'
import { weekStart } from '../domain/week'
import { loadMetrics } from './metrics'
import { alive, byPosition, type GymmyDb, type Session } from './schema'
import { getHistory } from './workouts'

type Best = NonNullable<TrackPoint['best']>

export interface WorkoutSummary {
  dayName: string
  date: string
  minutes: number
  sets: number
  volumeKg: number
  /** Falta el peso corporal para calcular todo el volumen. */
  isPartial: boolean
  /** Falso en un día malo o una descarga: ahí no se busca mejorar. */
  isNormal: boolean
  /** Mejor serie de hoy contra la del entrenamiento normal anterior. */
  improvements: { name: string; before: Best; now: Best; isRecord: boolean }[]
  /** Ejercicios que la próxima vez van a sugerir más peso (RN-04). */
  raises: { name: string; weightKg: number }[]
  week: { done: number; planned: number } | null
  /** Solo si el entrenamiento es de esta semana. */
  streakDays: number | null
}

/** Cierre de un entrenamiento terminado. Se calcula cada vez: si se corrige una serie, cambia. */
export async function getSummary(db: GymmyDb, id: string, now = new Date()): Promise<WorkoutSummary | undefined> {
  const session = await db.sessions.get(id)
  if (!session || !alive(session) || session.finishedAt === null) return undefined
  const metrics = await loadMetrics(db)
  const workout = metrics.workouts.find((w) => w.id === id)
  if (!workout) return undefined

  const catalog = new Map(metrics.exercises.map((e) => [e.id, e]))
  const bodyWeightKg = bodyWeightOn(metrics.bodyWeights, workout.date)
  const all = workout.exercises.flatMap(({ exerciseId, sets }) => sets.map((set) => ({ set, exercise: catalog.get(exerciseId) })))
  const isNormal = !workout.isBadDay && !workout.isDeload

  const improvements = buildTracks(metrics).flatMap(({ exercise, points }) => {
    const index = points.findIndex((p) => p.workoutId === id)
    const today = points[index]
    const earlier = points.slice(0, Math.max(0, index)).filter((p) => p.status === 'normal' && p.best)
    const before = earlier.at(-1)?.best
    if (!isNormal || !today?.best || !before || !improvement(before, today.best)) return []
    const isRecord = today.e1rm !== null && earlier.every((p) => (p.e1rm ?? 0) < today.e1rm!)
    return [{ name: exercise.name, before, now: today.best, isRecord }]
  })

  const currentWeek = weekStart(now)
  const weeks = buildWeeks(metrics, currentWeek, metrics.currentPlan)
  const week = weeks.find((w) => w.weekStart === workout.weekStart)
  return {
    dayName: session.dayName,
    date: session.date,
    minutes: Math.round((Date.parse(session.finishedAt) - Date.parse(session.startedAt)) / 60_000),
    sets: all.filter(({ set }) => set.type === 'working').length,
    volumeKg: all.reduce((total, { set, exercise }) => total + (exercise ? setVolume(exercise, set, bodyWeightKg) : 0), 0),
    isPartial: bodyWeightKg === null && all.some(({ exercise }) => exercise?.equipment === 'bodyweight'),
    isNormal, improvements,
    raises: isNormal ? await getRaises(db, session) : [],
    week: week?.adherence ? { done: week.adherence.done, planned: week.adherence.planned } : null,
    streakDays: week?.isCurrent ? countStreak(weeks).days : null,
  }
}

async function getRaises(db: GymmyDb, session: Session) {
  const rows = (await db.sessionExercises.where({ sessionId: session.id }).filter(alive).toArray()).sort(byPosition)
  const raises = await Promise.all(rows.map(async (row) => {
    const [exercise, planned, history] = await Promise.all([
      db.exercises.get(row.exerciseId),
      row.routineExerciseId ? db.routineExercises.get(row.routineExerciseId) : undefined,
      getHistory(db, row.exerciseId),
    ])
    // Un reemplazo por hoy no vuelve la próxima vez.
    if (!exercise || !planned || !alive(planned) || planned.exerciseId !== row.exerciseId) return []
    const past = comparable({
      history: history.filter((p) => p.startedAt <= session.startedAt),
      exerciseId: exercise.id, equipment: exercise.equipment, gymId: session.gymId, routineExerciseId: planned.id,
    })
    // Sin series hoy, lo último sería de otro entrenamiento.
    const advice = past[0]?.startedAt === session.startedAt ? advise(past.map((p) => p.sets), planned, exercise) : null
    return advice?.kind === 'raise' ? [{ name: exercise.name, weightKg: advice.weightKg }] : []
  }))
  return raises.flat()
}

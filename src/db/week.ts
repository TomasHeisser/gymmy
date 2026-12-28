import type { FailureGoal } from '../domain/types'
import { nextDay, pendingExercises, weekStart } from '../domain/week'
import { alive, type GymmyDb } from './schema'
import { changeSets, getActiveRoutine, getOpenSession, startSession } from './workouts'

/** Datos de la semana que comparten Hoy, los pendientes y el Historial. */
export async function loadWeek(db: GymmyDb, now: Date) {
  const routine = await getActiveRoutine(db)
  if (!routine) return undefined

  const sessions = await db.sessions.where({ weekStart: weekStart(now) }).filter(alive).toArray()
  const open = await getOpenSession(db)
  // Un entrenamiento que empezó el domingo a la noche sigue abierto el lunes.
  if (open && !sessions.some((s) => s.id === open.id)) sessions.push(open)
  // Un día sin ejercicios no se puede entrenar: nunca le toca.
  const active = { ...routine, days: routine.days.filter((d) => d.exercises.length > 0 || d.id === open?.routineDayId) }

  const rows = await db.sessionExercises.where('sessionId').anyOf(sessions.map((s) => s.id)).filter(alive).toArray()
  const sets = await db.sets.where('sessionExerciseId').anyOf(rows.map((r) => r.id)).filter((s) => alive(s) && s.completedAt !== null).toArray()

  /** Series efectivas hechas en la semana, por ejercicio de la rutina. */
  const done = new Map<string, number>()
  /** Solo las del entrenamiento abierto. */
  const doneNow = new Map<string, number>()
  /** Fecha en que se hizo, si fue en un entrenamiento ya terminado de esta semana. */
  const doneOn = new Map<string, string>()
  const withSets = new Set<string>()
  for (const set of sets) {
    const row = rows.find((r) => r.id === set.sessionExerciseId)!
    withSets.add(row.sessionId)
    const id = row.routineExerciseId
    if (set.type !== 'working' || !id) continue
    done.set(id, (done.get(id) ?? 0) + 1)
    if (row.sessionId === open?.id) doneNow.set(id, (doneNow.get(id) ?? 0) + 1)
    else doneOn.set(id, sessions.find((s) => s.id === row.sessionId)!.date)
  }
  const trained = sessions.filter((s) => withSets.has(s.id))

  const record = await db.trainingWeeks.where({ weekStart: weekStart(now) }).filter(alive).first()

  return {
    active,
    open,
    isDeload: record?.isDeload ?? false,
    openRows: rows.filter((r) => r.sessionId === open?.id),
    inProgress: open !== undefined && withSets.has(open.id),
    trained,
    done,
    doneNow,
    doneOn,
    nextDayId: nextDay(active.days, trained, new Set(done.keys())),
    names: new Map((await db.exercises.toArray()).map((e) => [e.id, e.name])),
  }
}

export type DayStatus = 'in_progress' | 'trained' | 'recovered' | 'next' | 'upcoming'

export interface WeekView {
  inProgress: boolean
  isDeload: boolean
  days: { id: string; name: string; status: DayStatus; trainedOn: string | null; plannedWeekday: number | null; missing: number; total: number }[]
  /** Lo que faltó de los días empezados. */
  pending: AddableExercise[]
  /** Lo de los días sin empezar: no falta todavía, pero se puede adelantar. */
  upcoming: AddableExercise[]
}

/** Ejercicio sin hacer que se puede sumar al entrenamiento de hoy. */
export interface AddableExercise {
  id: string
  name: string
  dayId: string
  dayName: string
  sets: number
  repsMin: number
  repsMax: number
  repsBySet?: number[] | null
  failureGoal?: FailureGoal | null
  addedToday: boolean
}

export async function getWeek(db: GymmyDb, now = new Date()): Promise<WeekView | undefined> {
  const week = await loadWeek(db, now)
  if (!week) return undefined
  const { active, open, inProgress, trained, done, nextDayId } = week
  const pendingIds = new Set(pendingExercises(active.days, trained, new Set(done.keys())))
  const added = new Set(week.openRows.map((r) => r.routineExerciseId))
  const addable = active.days
    // Lo del día en curso ya se ve en Hoy.
    .filter((day) => !(inProgress && open?.routineDayId === day.id))
    .flatMap((day) => day.exercises.filter((e) => !done.has(e.id)).map(({ id, exerciseId, sets, repsMin, repsMax, repsBySet, failureGoal }) => ({
      id, sets, repsMin, repsMax, repsBySet, failureGoal, dayId: day.id, dayName: day.name, name: week.names.get(exerciseId) ?? 'Ejercicio', addedToday: added.has(id),
    })))

  return {
    inProgress,
    isDeload: week.isDeload,
    days: active.days.map((day) => {
      const session = trained.filter((s) => s.routineDayId === day.id).sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0]
      const missing = day.exercises.filter((e) => !done.has(e.id)).length
      const status: DayStatus =
        inProgress && open?.routineDayId === day.id ? 'in_progress'
        : session ? 'trained'
        : missing === 0 ? 'recovered'
        : !inProgress && day.id === nextDayId ? 'next'
        : 'upcoming'
      return { id: day.id, name: day.name, status, trainedOn: session?.date ?? null, plannedWeekday: day.plannedWeekday, missing, total: day.exercises.length }
    }),
    pending: addable.filter((e) => pendingIds.has(e.id)),
    upcoming: addable.filter((e) => !pendingIds.has(e.id)),
  }
}

/**
 * RN-09: suma un pendiente al entrenamiento de hoy. Conserva su
 * `routineExerciseId`, y por eso completa el día al que pertenecía.
 */
export async function addPending(db: GymmyDb, routineExerciseId: string, dayId: string | null, now = new Date()): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    if (!(await getOpenSession(db))) {
      const week = await loadWeek(db, now)
      const find = (id: string | null) => week?.active.days.find((d) => d.id === id)
      const day = find(dayId) ?? find(week?.nextDayId ?? null)
      // Sin día por delante, changeSets abre el entrenamiento en el día original.
      if (day) await startSession(db, day, now)
    }
    await changeSets(db, routineExerciseId, (sets) => sets, now, false)
  })
}

import { localDate, nextDay, weekStart } from '../domain/week'
import { alive, type GymmyDb } from './schema'
import { getActiveRoutine, getOpenSession } from './workouts'

export interface TodayExercise {
  id: string
  name: string
  sets: number
  repsMin: number
  repsMax: number
  /** Series efectivas hechas esta semana. */
  done: number
}

export interface Today {
  days: { id: string; name: string; trained: boolean }[]
  /** Día en pantalla. `null` si la semana está completa y no se eligió otro. */
  day: { id: string; name: string; exercises: TodayExercise[] } | null
  /** Hay un entrenamiento abierto con al menos una serie hecha. */
  inProgress: boolean
  finishedToday: { dayName: string; minutes: number } | null
}

export async function getToday(db: GymmyDb, selectedDayId: string | null, now = new Date()): Promise<Today | undefined> {
  const active = await getActiveRoutine(db)
  if (!active) return undefined

  const sessions = await db.sessions.where({ weekStart: weekStart(now) }).filter(alive).toArray()
  const open = await getOpenSession(db)
  if (open && !sessions.some((s) => s.id === open.id)) sessions.push(open)
  const rows = await db.sessionExercises.where('sessionId').anyOf(sessions.map((s) => s.id)).filter(alive).toArray()
  const sets = await db.sets.where('sessionExerciseId').anyOf(rows.map((r) => r.id)).filter((s) => alive(s) && s.completedAt !== null).toArray()
  const exercises = new Map((await db.exercises.toArray()).map((e) => [e.id, e]))

  const done = new Map<string, number>()
  const sessionsWithSets = new Set<string>()
  for (const set of sets) {
    const row = rows.find((r) => r.id === set.sessionExerciseId)!
    sessionsWithSets.add(row.sessionId)
    if (set.type === 'working' && row.routineExerciseId) done.set(row.routineExerciseId, (done.get(row.routineExerciseId) ?? 0) + 1)
  }

  const trained = sessions.filter((s) => sessionsWithSets.has(s.id))
  const inProgress = open !== undefined && sessionsWithSets.has(open.id)
  const dayId = (inProgress ? open.routineDayId : null) ?? selectedDayId ?? nextDay(active.days, trained)
  const day = active.days.find((d) => d.id === dayId)
  const last = trained
    .filter((s) => s.finishedAt !== null && s.date === localDate(now))
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0]

  return {
    days: active.days.map((d) => ({ id: d.id, name: d.name, trained: trained.some((s) => s.routineDayId === d.id) })),
    day: day
      ? {
          id: day.id,
          name: day.name,
          exercises: day.exercises.map(({ id, exerciseId, sets, repsMin, repsMax }) => ({
            id, sets, repsMin, repsMax, name: exercises.get(exerciseId)?.name ?? 'Ejercicio', done: done.get(id) ?? 0,
          })),
        }
      : null,
    inProgress,
    finishedToday: last
      ? { dayName: last.dayName, minutes: Math.round((Date.parse(last.finishedAt!) - Date.parse(last.startedAt)) / 60_000) }
      : null,
  }
}

import { localDate } from '../domain/week'
import type { GymmyDb } from './schema'
import { loadWeek } from './week'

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
  /** Pendientes de otros días sumados a este entrenamiento. */
  recovered: (TodayExercise & { dayName: string })[]
  /** Hay un entrenamiento abierto con al menos una serie hecha. */
  inProgress: boolean
  isBadDay: boolean
  isDeload: boolean
  finishedToday: { dayName: string; minutes: number } | null
}

export async function getToday(db: GymmyDb, selectedDayId: string | null, now = new Date()): Promise<Today | undefined> {
  const week = await loadWeek(db, now)
  if (!week) return undefined
  const { active, open, openRows, inProgress, trained, done, names } = week

  const dayId = open?.routineDayId ?? selectedDayId ?? week.nextDayId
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
            id, sets, repsMin, repsMax, name: names.get(exerciseId) ?? 'Ejercicio', done: done.get(id) ?? 0,
          })),
        }
      : null,
    recovered: openRows.flatMap(({ routineExerciseId: id, exerciseId, sets, repsMin, repsMax }) => {
      const from = active.days.find((d) => d.exercises.some((e) => e.id === id))
      if (!id || !from || from.id === day?.id) return []
      return [{ id, sets, repsMin, repsMax, name: names.get(exerciseId) ?? 'Ejercicio', done: done.get(id) ?? 0, dayName: from.name }]
    }),
    inProgress,
    isBadDay: open?.isBadDay ?? false,
    isDeload: week.isDeload,
    finishedToday: last
      ? { dayName: last.dayName, minutes: Math.round((Date.parse(last.finishedAt!) - Date.parse(last.startedAt)) / 60_000) }
      : null,
  }
}

import { pendingRaise } from '../domain/progression'
import { toBlocks } from '../domain/supersets'
import { localDate } from '../domain/week'
import type { GymmyDb } from './schema'
import { loadWeek } from './week'
import { getExercise } from './workouts'

export interface TodayExercise {
  id: string
  name: string
  sets: number
  repsMin: number
  repsMax: number
  /** Series efectivas hechas esta semana. */
  done: number
  /** Peso de la primera serie efectiva: el de hoy o el que trae el prellenado. */
  weightKg: number | null
  /** Peso sugerido, si toca subir (RN-04). */
  raiseTo: number | null
  /** Igual en los ejercicios de una misma superserie. `null` si va solo. */
  supersetId: string | null
  /** Nombre del planeado, si hoy se reemplazó por otro (RF-26). */
  replaced: string | null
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
  finishedToday: { id: string; dayName: string; minutes: number } | null
}

export async function getToday(db: GymmyDb, selectedDayId: string | null, now = new Date()): Promise<Today | undefined> {
  const week = await loadWeek(db, now)
  if (!week) return undefined
  const { active, open, openRows, inProgress, trained, done, names } = week

  // El día elegido pudo borrarse, o ser de una rutina que ya no está activa.
  const selected = active.days.find((d) => d.id === selectedDayId)?.id
  const dayId = open?.routineDayId ?? selected ?? week.nextDayId
  const day = active.days.find((d) => d.id === dayId)
  const supersets = new Map(active.days.flatMap((d) => toBlocks(d.exercises))
    .filter((block) => block.length > 1).flatMap((block) => block.map((e) => [e.id, block[0]!.id])))
  const nameOf = (id: string) => names.get(id) ?? 'Ejercicio'
  const recoveredRows = openRows.filter((r) => r.routineExerciseId && !day?.exercises.some((e) => e.id === r.routineExerciseId))
  const shownIds = [...(day?.exercises.map((e) => e.id) ?? []), ...recoveredRows.map((r) => r.routineExerciseId!)]
  const states = new Map((await Promise.all(shownIds.map((id) => getExercise(db, id)))).map((state, i) => [shownIds[i]!, state]))
  const weights = (id: string) => {
    const state = states.get(id)
    if (!state) return { weightKg: null, raiseTo: null }
    return {
      weightKg: state.sets.find((s) => s.type === 'working')?.weightKg ?? null,
      // En una descarga no tiene sentido proponer subir.
      raiseTo: week.isDeload ? null : pendingRaise(state.sets, state.prefill.previous, state.planned, state.exercise.weightStepKg),
    }
  }
  const describe = (id: string, plannedId: string, actualId = plannedId) => ({
    ...weights(id),
    name: nameOf(actualId),
    replaced: actualId === plannedId ? null : nameOf(plannedId),
    done: done.get(id) ?? 0,
    supersetId: supersets.get(id) ?? null,
  })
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
            id, sets, repsMin, repsMax, ...describe(id, exerciseId, openRows.find((r) => r.routineExerciseId === id)?.exerciseId),
          })),
        }
      : null,
    recovered: openRows.flatMap(({ routineExerciseId: id, exerciseId, sets, repsMin, repsMax }) => {
      const from = active.days.find((d) => d.exercises.some((e) => e.id === id))
      const planned = from?.exercises.find((e) => e.id === id)
      if (!id || !from || !planned || from.id === day?.id) return []
      return [{ id, sets, repsMin, repsMax, ...describe(id, planned.exerciseId, exerciseId), dayName: from.name }]
    }),
    inProgress,
    isBadDay: open?.isBadDay ?? false,
    isDeload: week.isDeload,
    finishedToday: last
      ? { id: last.id, dayName: last.dayName, minutes: Math.round((Date.parse(last.finishedAt!) - Date.parse(last.startedAt)) / 60_000) }
      : null,
  }
}

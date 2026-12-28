import { advise, isApplied, isStarted } from '../domain/advice'
import { toBlocks } from '../domain/supersets'
import type { FailureGoal, SetValues } from '../domain/types'
import { localDate } from '../domain/week'
import { deleteWorkout, getWorkout, type PastWorkout } from './history'
import type { GymmyDb } from './schema'
import { loadWeek } from './week'
import { changeSessionDay, getExercise, getOpenSession, startSession } from './workouts'

export interface TodayExercise {
  id: string
  name: string
  sets: number
  repsMin: number
  repsMax: number
  repsBySet?: number[] | null
  failureGoal?: FailureGoal | null
  /** Series efectivas hechas en el entrenamiento abierto. */
  done: number
  /** Fecha, si ya se hizo esta semana en un entrenamiento terminado. */
  doneOn: string | null
  /** Peso de la primera serie efectiva: el de hoy o el que trae el prellenado. */
  weightKg: number | null
  /** Si toca subir o volver a un peso anterior, y todavía no se aceptó (RN-04). */
  advice: { kind: 'raise' | 'lower'; weightKg: number } | null
  /** Igual en los ejercicios de una misma superserie. `null` si va solo. */
  supersetId: string | null
  /** Nombre del planeado, si hoy se reemplazó por otro (RF-26). */
  replaced: string | null
}

export interface DoneElsewhere {
  name: string
  date: string
  sets: SetValues[]
}

export interface Today {
  /** `progress` es `null` si todavía no se terminó ningún entrenamiento de ese día. */
  days: { id: string; name: string; progress: { done: number; total: number } | null }[]
  /** Día en pantalla. `null` si la semana está completa y no se eligió otro. */
  day: { id: string; name: string; exercises: TodayExercise[] } | null
  /** Pendientes de otros días sumados a este entrenamiento. */
  recovered: (TodayExercise & { dayName: string })[]
  /** Hay un entrenamiento abierto con al menos una serie hecha. */
  inProgress: boolean
  /** Entrenamiento en curso, si lo que se ve es otro día. */
  current: { dayName: string; sets: number } | null
  /** El día en pantalla ya se hizo esta semana: se muestra lo que se hizo, no series nuevas. */
  review: PastWorkout | null
  /** Con `review`: lo que se hizo de ese día en otros entrenamientos de la semana. */
  reviewRest: DoneElsewhere[]
  isBadDay: boolean
  isDeload: boolean
  finishedToday: { id: string; dayName: string; minutes: number } | null
}

export async function getToday(db: GymmyDb, selectedDayId: string | null, now = new Date()): Promise<Today | undefined> {
  const week = await loadWeek(db, now)
  if (!week) return undefined
  const { active, open, openRows, inProgress, trained, done, doneNow, doneOn, names } = week

  // El día elegido pudo borrarse, o ser de una rutina que ya no está activa.
  const selected = active.days.find((d) => d.id === selectedDayId)?.id
  const lastOf = (id: string | undefined) => trained.filter((s) => s.routineDayId === id && s.finishedAt !== null)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0]
  // Mirar un día ya hecho, o querer pasar a otro, no toca el entrenamiento abierto.
  const isAway = selected !== undefined && selected !== open?.routineDayId && (inProgress || lastOf(selected) !== undefined)
  const dayId = isAway ? selected : open?.routineDayId ?? selected ?? week.nextDayId
  const day = active.days.find((d) => d.id === dayId)
  const supersets = new Map(active.days.flatMap((d) => toBlocks(d.exercises))
    .filter((block) => block.length > 1).flatMap((block) => block.map((e) => [e.id, block[0]!.id])))
  const nameOf = (id: string) => names.get(id) ?? 'Ejercicio'
  const recoveredRows = openRows.filter((r) => r.routineExerciseId && !day?.exercises.some((e) => e.id === r.routineExerciseId))
  const shownIds = [...(day?.exercises.map((e) => e.id) ?? []), ...recoveredRows.map((r) => r.routineExerciseId!)]
  const states = new Map((await Promise.all(shownIds.map((id) => getExercise(db, id)))).map((state, i) => [shownIds[i]!, state]))
  const weights = (id: string) => {
    const state = states.get(id)
    if (!state) return { weightKg: null, advice: null }
    const found = advise(state.prefill.recent, state.planned, state.exercise)
    // Lo que falta confirmar se ve al entrar. En una descarga no se propone nada.
    const isPending = found !== null && !week.isDeload && !isStarted(state.sets) && !isApplied(found, state.sets)
    return {
      weightKg: state.sets.find((s) => s.type === 'working')?.weightKg ?? null,
      advice: isPending && (found.kind === 'raise' || found.kind === 'lower') ? { kind: found.kind, weightKg: found.weightKg } : null,
    }
  }
  const describe = (id: string, plannedId: string, actualId = plannedId) => ({
    ...weights(id),
    name: nameOf(actualId),
    replaced: actualId === plannedId ? null : nameOf(plannedId),
    done: doneNow.get(id) ?? 0,
    doneOn: doneOn.get(id) ?? null,
    supersetId: supersets.get(id) ?? null,
  })
  const last = trained
    .filter((s) => s.finishedAt !== null && s.date === localDate(now))
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0]

  const reviewed = day && day.id !== open?.routineDayId ? lastOf(day.id) : undefined
  const review = (reviewed && (await getWorkout(db, reviewed.id))) ?? null

  /** Lo de ese día que se hizo en otros entrenamientos de la semana, incluido el que está en curso. */
  async function getRest(): Promise<DoneElsewhere[]> {
    if (!review || !day) return []
    const others = (await Promise.all(trained.filter((s) => s.id !== review.id).map((s) => getWorkout(db, s.id)))).filter((w) => w !== undefined)
    const reviewedIds = new Set(review.exercises.filter((e) => e.sets.length > 0).map((e) => e.routineExerciseId))
    return day.exercises.filter((e) => !reviewedIds.has(e.id)).flatMap((e): DoneElsewhere[] => {
      const sets = states.get(e.id)?.sets.filter((s) => s.completedAt !== null) ?? []
      if (open && sets.length > 0) return [{ name: states.get(e.id)!.exercise.name, date: open.date, sets }]
      return others.flatMap((w) => w.exercises.filter((x) => x.routineExerciseId === e.id && x.sets.length > 0)
        .map((x) => ({ name: x.name, date: w.date, sets: x.sets })))
    })
  }
  // Un día se completa también con lo recuperado en otros, aunque nunca se haya entrenado entero (RN-09).
  const progressOf = (d: (typeof active.days)[number]) => {
    const progress = { done: d.exercises.filter((e) => done.has(e.id)).length, total: d.exercises.length }
    const isWhole = progress.done === progress.total && d.id !== open?.routineDayId
    return lastOf(d.id) || isWhole ? progress : null
  }

  return {
    days: active.days.map((d) => ({ id: d.id, name: d.name, progress: progressOf(d) })),
    day: day
      ? {
          id: day.id,
          name: day.name,
          exercises: day.exercises.map(({ id, exerciseId, sets, repsMin, repsMax, repsBySet, failureGoal }) => ({
            id, sets, repsMin, repsMax, repsBySet, failureGoal, ...describe(id, exerciseId, openRows.find((r) => r.routineExerciseId === id)?.exerciseId),
          })),
        }
      : null,
    recovered: openRows.flatMap(({ routineExerciseId: id, exerciseId, sets, repsMin, repsMax }) => {
      const from = active.days.find((d) => d.exercises.some((e) => e.id === id))
      const planned = from?.exercises.find((e) => e.id === id)
      if (!id || !from || !planned || from.id === day?.id) return []
      return [{ id, sets, repsMin, repsMax, repsBySet: planned.repsBySet, failureGoal: planned.failureGoal, ...describe(id, planned.exerciseId, exerciseId), dayName: from.name }]
    }),
    inProgress,
    current: open && inProgress && day?.id !== open.routineDayId
      ? { dayName: open.dayName, sets: [...doneNow.values()].reduce((a, b) => a + b, 0) }
      : null,
    review,
    reviewRest: await getRest(),
    isBadDay: open?.isBadDay ?? false,
    isDeload: week.isDeload,
    finishedToday: last
      ? { id: last.id, dayName: last.dayName, minutes: Math.round((Date.parse(last.finishedAt!) - Date.parse(last.startedAt)) / 60_000) }
      : null,
  }
}

/** Al tocar un día. Uno ya hecho solo se mira: el entrenamiento abierto no cambia de día. */
export async function pickDay(db: GymmyDb, dayId: string, now = new Date()): Promise<void> {
  const week = await loadWeek(db, now)
  if (week?.trained.some((s) => s.routineDayId === dayId)) return
  await changeSessionDay(db, dayId, now)
}

/** Vuelve a entrenar un día ya hecho, para repetirlo o completar lo que faltó. */
export async function trainAgain(db: GymmyDb, dayId: string, now = new Date()): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    const day = await db.routineDays.get(dayId)
    if (!day) return
    if (await getOpenSession(db)) await changeSessionDay(db, dayId, now)
    else await startSession(db, day, now)
  })
}

/** Borra el entrenamiento en curso con sus series. Sirve para salir de una prueba o de un día equivocado. */
export async function discardWorkout(db: GymmyDb, now = new Date()): Promise<void> {
  const open = await getOpenSession(db)
  if (open) await deleteWorkout(db, open.id, now)
}

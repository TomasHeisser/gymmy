import { autoClose } from '../domain/auto-close'
import { prefill, type Prefill } from '../domain/prefill'
import type { PastExercise, SetValues } from '../domain/types'
import { localDate, weekStart } from '../domain/week'
import { alive, byPosition, type Exercise, type GymmyDb, newRow, type RoutineDay, type RoutineExercise, type Session, type TrainingWeek, type WorkoutSet } from './schema'
import { SETTINGS_ID } from './seed'

/** Una serie en pantalla. Sin `id` si todavía es solo una propuesta del prellenado. */
export interface SetState extends SetValues {
  id: string | null
  completedAt: string | null
}

export interface ExerciseState {
  planned: RoutineExercise
  exercise: Exercise
  day: RoutineDay
  restSeconds: number
  prefill: Prefill
  sets: SetState[]
}

export async function getOpenSession(db: GymmyDb): Promise<Session | undefined> {
  return db.sessions.filter((s) => alive(s) && s.finishedAt === null).first()
}

export async function getActiveRoutine(db: GymmyDb) {
  const settings = await db.settings.get(SETTINGS_ID)
  const routine = settings && (await db.routines.get(settings.activeRoutineId))
  if (!routine) return undefined
  const days = (await db.routineDays.where({ routineId: routine.id }).filter(alive).toArray()).sort(byPosition)
  const all = await db.routineExercises.where('routineDayId').anyOf(days.map((d) => d.id)).filter(alive).toArray()
  return {
    routine,
    days: days.map((day) => ({ ...day, exercises: all.filter((e) => e.routineDayId === day.id).sort(byPosition) })),
  }
}

async function getHistory(db: GymmyDb, exerciseId: string): Promise<PastExercise[]> {
  const rows = await db.sessionExercises.where({ exerciseId }).filter(alive).toArray()
  const [sessions, sets, weeks] = await Promise.all([
    db.sessions.bulkGet(rows.map((r) => r.sessionId)),
    db.sets.where('sessionExerciseId').anyOf(rows.map((r) => r.id)).filter((s) => alive(s) && s.completedAt !== null).toArray(),
    db.trainingWeeks.filter((w) => alive(w) && w.isDeload).toArray(),
  ])
  const deloads = new Set(weeks.map((w) => w.weekStart))
  return rows.flatMap((row, i) => {
    const session = sessions[i]
    if (!session || !alive(session) || session.finishedAt === null) return []
    return [{
      exerciseId,
      routineExerciseId: row.routineExerciseId,
      gymId: session.gymId,
      startedAt: session.startedAt,
      isNormal: !session.isBadDay && !deloads.has(session.weekStart),
      sets: sets.filter((s) => s.sessionExerciseId === row.id).sort(byPosition)
        .map(({ type, weightKg, reps }) => ({ type, weightKg, reps })),
    }]
  })
}

async function getSessionExercise(db: GymmyDb, session: Session | undefined, routineExerciseId: string) {
  if (!session) return undefined
  return db.sessionExercises.where({ sessionId: session.id })
    .filter((e) => alive(e) && e.routineExerciseId === routineExerciseId).first()
}

const getSets = async (db: GymmyDb, sessionExerciseId: string): Promise<WorkoutSet[]> =>
  (await db.sets.where({ sessionExerciseId }).filter(alive).toArray()).sort(byPosition)

/** Lo que se ve al entrar a un ejercicio: lo ya cargado hoy o, si no hay nada, el prellenado. */
export async function getExercise(db: GymmyDb, routineExerciseId: string): Promise<ExerciseState | undefined> {
  const planned = await db.routineExercises.get(routineExerciseId)
  if (!planned) return undefined
  const [exercise, day] = await Promise.all([db.exercises.get(planned.exerciseId), db.routineDays.get(planned.routineDayId)])
  const routine = day && (await db.routines.get(day.routineId))
  if (!exercise || !day || !routine) return undefined

  const filled = prefill({
    ...planned,
    routineExerciseId,
    equipment: exercise.equipment,
    gymId: routine.gymId,
    history: await getHistory(db, exercise.id),
  })
  const current = await getSessionExercise(db, await getOpenSession(db), routineExerciseId)
  const sets: SetState[] = current
    ? (await getSets(db, current.id)).map(({ id, type, weightKg, reps, completedAt }) => ({ id, type, weightKg, reps, completedAt }))
    : filled.sets.map((s) => ({ ...s, id: null, completedAt: null }))

  return { planned, exercise, day, restSeconds: planned.restSeconds ?? exercise.defaultRestSeconds, prefill: filled, sets }
}

/**
 * Único camino para modificar series. Lee y escribe en la misma transacción:
 * dos toques rápidos se aplican uno después del otro y ninguno se pierde.
 * El primer cambio del día crea el entrenamiento.
 */
export async function changeSets(
  db: GymmyDb,
  routineExerciseId: string,
  change: (sets: SetState[]) => SetState[],
  now = new Date(),
): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    const state = await getExercise(db, routineExerciseId)
    if (!state) return
    const session = (await getOpenSession(db)) ?? (await startSession(db, state.day, now))
    let row = await getSessionExercise(db, session, routineExerciseId)
    if (!row) {
      const { exerciseId, sets, repsMin, repsMax } = state.planned
      row = {
        ...newRow(now), sessionId: session.id, routineExerciseId, exerciseId, sets, repsMin, repsMax,
        restSeconds: state.restSeconds,
        position: await db.sessionExercises.where({ sessionId: session.id }).count(),
      }
      await db.sessionExercises.add(row)
    }

    const before = await getSets(db, row.id)
    const after = change(state.sets)
    const at = now.toISOString()
    const kept = new Set(after.map((s) => s.id))
    const removed = before.filter((s) => !kept.has(s.id)).map((s) => ({ ...s, deletedAt: at, updatedAt: at }))
    const saved = after.map((set, position): WorkoutSet => {
      const old = before.find((s) => s.id === set.id)
      const { type, weightKg, reps, completedAt } = set
      return { ...(old ?? newRow(now)), sessionExerciseId: row.id, position, type, weightKg, reps, completedAt, updatedAt: at }
    })
    await db.sets.bulkPut([...removed, ...saved])
  })
}

/** Registro de la semana, con una copia del plan (ADR 0005). Lo crea si no existe. */
async function ensureWeek(db: GymmyDb, now: Date): Promise<TrainingWeek | undefined> {
  const existing = await db.trainingWeeks.where({ weekStart: weekStart(now) }).filter(alive).first()
  if (existing) return existing
  const active = await getActiveRoutine(db)
  if (!active) return undefined
  const week: TrainingWeek = {
    ...newRow(now), weekStart: weekStart(now), routineId: active.routine.id, isDeload: false,
    plan: active.days.map((d) => ({
      dayId: d.id, dayName: d.name,
      exercises: d.exercises.map(({ id, exerciseId, sets, repsMin, repsMax }) => ({ routineExerciseId: id, exerciseId, sets, repsMin, repsMax })),
    })),
  }
  await db.trainingWeeks.add(week)
  return week
}

/** RF-22: el prellenado y el progreso ignoran las semanas de descarga. */
export async function setDeload(db: GymmyDb, isDeload: boolean, now = new Date()): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    const week = await ensureWeek(db, now)
    if (week) await db.trainingWeeks.update(week.id, { isDeload, updatedAt: now.toISOString() })
  })
}

/** RF-22: igual que la descarga, pero para el entrenamiento abierto. */
export async function setBadDay(db: GymmyDb, isBadDay: boolean, now = new Date()): Promise<void> {
  const session = await getOpenSession(db)
  if (session) await db.sessions.update(session.id, { isBadDay, updatedAt: now.toISOString() })
}

export async function startSession(db: GymmyDb, day: RoutineDay, now: Date): Promise<Session> {
  const routine = await db.routines.get(day.routineId)
  await ensureWeek(db, now)
  const session: Session = {
    ...newRow(now), weekStart: weekStart(now), date: localDate(now), gymId: routine!.gymId, routineDayId: day.id, dayName: day.name,
    startedAt: now.toISOString(), finishedAt: null, isBadDay: false, restStartedAt: null, restEndsAt: null, notes: '',
  }
  await db.sessions.add(session)
  return session
}

async function getCompletedTimes(db: GymmyDb, sessionId: string): Promise<string[]> {
  const rows = await db.sessionExercises.where({ sessionId }).filter(alive).toArray()
  const sets = await db.sets.where('sessionExerciseId').anyOf(rows.map((r) => r.id)).filter(alive).toArray()
  return sets.flatMap((s) => s.completedAt ?? [])
}

/** Termina el entrenamiento abierto. Si no tiene series hechas, lo descarta. */
export async function finishSession(db: GymmyDb, now = new Date(), finishedAt = now.toISOString()): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    const session = await getOpenSession(db)
    if (!session) return
    const hasSets = (await getCompletedTimes(db, session.id)).length > 0
    await db.sessions.update(session.id, {
      finishedAt, restStartedAt: null, restEndsAt: null, updatedAt: now.toISOString(), deletedAt: hasSets ? null : now.toISOString(),
    })
  })
}

/** Saca un ejercicio del entrenamiento abierto, si no tiene series hechas. */
export async function removeFromSession(db: GymmyDb, routineExerciseId: string, now = new Date()): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    const row = await getSessionExercise(db, await getOpenSession(db), routineExerciseId)
    if (!row) return
    const sets = await getSets(db, row.id)
    if (sets.some((s) => s.completedAt !== null)) return
    const at = now.toISOString()
    await db.sets.bulkPut(sets.map((s) => ({ ...s, deletedAt: at, updatedAt: at })))
    await db.sessionExercises.update(row.id, { deletedAt: at, updatedAt: at })
    const others = await db.sessionExercises.where({ sessionId: row.sessionId }).filter(alive).count()
    if (others === 0) await finishSession(db, now)
  })
}

/** Cambia el día de un entrenamiento sin series hechas, conservando los pendientes sumados. */
export async function changeSessionDay(db: GymmyDb, dayId: string, now = new Date()): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    const session = await getOpenSession(db)
    const day = await db.routineDays.get(dayId)
    if (!session || !day || session.routineDayId === dayId || (await getCompletedTimes(db, session.id)).length > 0) return
    const oldDay = await db.routineExercises.where({ routineDayId: session.routineDayId }).primaryKeys()
    for (const id of oldDay) await removeFromSession(db, id, now)
    const updatedAt = now.toISOString()
    await db.sessions.update(session.id, { routineDayId: day.id, dayName: day.name, updatedAt })
  })
}

export async function startRest(db: GymmyDb, seconds: number, now = new Date()): Promise<void> {
  const session = await getOpenSession(db)
  if (!session) return
  const at = now.toISOString()
  await db.sessions.update(session.id, {
    restStartedAt: at, restEndsAt: new Date(now.getTime() + seconds * 1000).toISOString(), updatedAt: at,
  })
}

export async function clearRest(db: GymmyDb, now = new Date()): Promise<void> {
  const session = await getOpenSession(db)
  if (session) await db.sessions.update(session.id, { restStartedAt: null, restEndsAt: null, updatedAt: now.toISOString() })
}

/** RN-10. Se llama al abrir la app y al volver a ella. */
export async function closeStaleSession(db: GymmyDb, now = new Date()): Promise<void> {
  const session = await getOpenSession(db)
  if (!session) return
  const result = autoClose(session.startedAt, await getCompletedTimes(db, session.id), now)
  if (result.action === 'keep') return
  await finishSession(db, now, result.action === 'finish' ? result.at : undefined)
}

import { autoClose } from '../domain/auto-close'
import { prefill, type Prefill } from '../domain/prefill'
import { toPlan } from '../domain/routine-edits'
import { type SupersetMember, supersetTurn, toBlocks } from '../domain/supersets'
import type { PastExercise, SetValues } from '../domain/types'
import { localDate, weekStart } from '../domain/week'
import { alive, byPosition, type Exercise, type GymmyDb, newRow, type RoutineDay, type RoutineExercise, type Session, type SessionExercise, type TrainingWeek, type WorkoutSet } from './schema'
import { SETTINGS_ID } from './seed'

/** Una serie en pantalla. Sin `id` si todavía es solo una propuesta del prellenado. */
export interface SetState extends SetValues {
  id: string | null
  completedAt: string | null
}

export interface ExerciseState {
  planned: RoutineExercise
  /** El que se hace hoy: el planeado o su reemplazo. */
  exercise: Exercise
  /** El planeado, si hoy se reemplazó por otro (RF-26). */
  replaced: Exercise | null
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
  if (!routine || !alive(routine)) return undefined
  const days = (await db.routineDays.where({ routineId: routine.id }).filter(alive).toArray()).sort(byPosition)
  const all = await db.routineExercises.where('routineDayId').anyOf(days.map((d) => d.id)).filter(alive).toArray()
  return {
    routine,
    days: days.map((day) => ({ ...day, exercises: all.filter((e) => e.routineDayId === day.id).sort(byPosition) })),
  }
}

export async function getHistory(db: GymmyDb, exerciseId: string): Promise<PastExercise[]> {
  const rows = await db.sessionExercises.where({ exerciseId }).filter(alive).toArray()
  const [sessions, sets, weeks] = await Promise.all([
    db.sessions.bulkGet(rows.map((r) => r.sessionId)),
    // Una búsqueda por fila: con años de historial, un solo `anyOf` es mucho más lento.
    Promise.all(rows.map((r) => db.sets.where({ sessionExerciseId: r.id }).filter((s) => alive(s) && s.completedAt !== null).toArray())).then((all) => all.flat()),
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
        .map(({ type, weightKg, reps, toFailure }) => ({ type, weightKg, reps, toFailure })),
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
  if (!planned || !alive(planned)) return undefined
  const current = await getSessionExercise(db, await getOpenSession(db), routineExerciseId)
  const exerciseId = current?.exerciseId ?? planned.exerciseId
  const isReplaced = exerciseId !== planned.exerciseId
  const [exercise, original, day] = await Promise.all([
    db.exercises.get(exerciseId), db.exercises.get(planned.exerciseId), db.routineDays.get(planned.routineDayId),
  ])
  const routine = day && (await db.routines.get(day.routineId))
  // Fuera de la rutina activa, el entrenamiento quedaría abierto sin verse en Hoy.
  const settings = await db.settings.get(SETTINGS_ID)
  if (!exercise || !day || !alive(day) || !routine || routine.id !== settings?.activeRoutineId) return undefined

  const filled = prefill({
    ...planned,
    exerciseId,
    // El peso inicial es del planeado: para el reemplazo no sirve ni de referencia.
    initialWeightKg: isReplaced ? null : planned.initialWeightKg,
    routineExerciseId,
    equipment: exercise.equipment,
    weightStepKg: exercise.weightStepKg,
    gymId: routine.gymId,
    history: await getHistory(db, exercise.id),
  })
  const sets: SetState[] = current
    ? (await getSets(db, current.id)).map(({ id, type, weightKg, reps, toFailure, completedAt }) => ({ id, type, weightKg, reps, toFailure, completedAt }))
    : filled.sets.map((s) => ({ ...s, id: null, completedAt: null }))

  return {
    planned, exercise, day, sets,
    replaced: isReplaced ? original ?? null : null,
    restSeconds: planned.restSeconds ?? exercise.defaultRestSeconds,
    prefill: filled,
  }
}

/**
 * Fila del ejercicio en el entrenamiento abierto. Crea la fila y el entrenamiento si no existen.
 * Uno sin series hechas pasa al día del ejercicio: manda lo que se está haciendo, no lo que se tocó antes.
 */
async function ensureSessionExercise(db: GymmyDb, state: ExerciseState, now: Date, followsDay = true): Promise<SessionExercise> {
  const { id: routineExerciseId, exerciseId, sets, repsMin, repsMax } = state.planned
  const existing = await getSessionExercise(db, await getOpenSession(db), routineExerciseId)
  if (existing) return existing
  if (followsDay) await changeSessionDay(db, state.day.id, now)
  const session = (await getOpenSession(db)) ?? (await startSession(db, state.day, now))
  const row: SessionExercise = {
    ...newRow(now), sessionId: session.id, routineExerciseId, exerciseId, sets, repsMin, repsMax,
    restSeconds: state.restSeconds,
    position: await db.sessionExercises.where({ sessionId: session.id }).count(),
  }
  await db.sessionExercises.add(row)
  return row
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
  /** Falso al sumar un pendiente: se hace en el entrenamiento de otro día. */
  followsDay = true,
): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    const state = await getExercise(db, routineExerciseId)
    if (!state) return
    const row = await ensureSessionExercise(db, state, now, followsDay)
    const before = await getSets(db, row.id)
    const after = change(state.sets)
    const at = now.toISOString()
    const kept = new Set(after.map((s) => s.id))
    const removed = before.filter((s) => !kept.has(s.id)).map((s) => ({ ...s, deletedAt: at, updatedAt: at }))
    const saved = after.map((set, position): WorkoutSet => {
      const old = before.find((s) => s.id === set.id)
      const { type, weightKg, reps, toFailure, completedAt } = set
      return {
        ...(old ?? newRow(now)), sessionExerciseId: row.id, position, type, weightKg, reps, completedAt, updatedAt: at,
        ...(toFailure !== undefined && { toFailure }),
      }
    })
    await db.sets.bulkPut([...removed, ...saved])
  })
}

export interface Superset {
  members: (SupersetMember & { name: string })[]
  /** A quién le toca ahora. `null` si ya se completaron todas las series. */
  turnId: string | null
  /** Descanso al completar la vuelta: el mayor del bloque. */
  restSeconds: number
}

/**
 * RF-08: la superserie de un ejercicio, con lo hecho hoy. `null` si va solo.
 * Un pendiente recuperado (RN-09) solo se agrupa con los de su bloque que
 * también se sumaron a este entrenamiento.
 */
export async function getSuperset(db: GymmyDb, routineExerciseId: string, now = new Date()): Promise<Superset | null> {
  const planned = await db.routineExercises.get(routineExerciseId)
  if (!planned || planned.supersetGroup === null) return null
  const { routineDayId } = planned
  const siblings = (await db.routineExercises.where({ routineDayId }).filter(alive).toArray()).sort(byPosition)
  const block = toBlocks(siblings).find((b) => b.some((e) => e.id === routineExerciseId))
  if (!block || block.length < 2) return null

  const open = await getOpenSession(db)
  const inSession = new Set(open ? (await getSessionExercises(db, [open.id])).map((r) => r.routineExerciseId) : [])
  const isOtherDay = open !== undefined && open.routineDayId !== routineDayId
  const recovered = isOtherDay ? new Set<string | null>() : await getRecovered(db, routineDayId, open?.weekStart ?? weekStart(now))
  const today = block.filter((e) => e.id === routineExerciseId || inSession.has(e.id) || (!isOtherDay && !recovered.has(e.id)))
  if (today.length < 2) return null

  const states = await Promise.all(today.map((e) => getExercise(db, e.id)))
  const members = states.flatMap((s) => (s ? [{ id: s.planned.id, name: s.exercise.name, restSeconds: s.restSeconds, sets: s.sets }] : []))
  return { members, turnId: supersetTurn(members), restSeconds: Math.max(...members.map((m) => m.restSeconds)) }
}

/** Filas de uno o varios entrenamientos. */
export const getSessionExercises = (db: GymmyDb, sessionIds: string[]) =>
  db.sessionExercises.where('sessionId').anyOf(sessionIds).filter(alive).toArray()

/** Ejercicios de un día que ya se hicieron esta semana dentro del entrenamiento de otro. */
async function getRecovered(db: GymmyDb, routineDayId: string, week: string): Promise<Set<string | null>> {
  const others = await db.sessions.where({ weekStart: week }).filter((s) => alive(s) && s.routineDayId !== routineDayId).primaryKeys()
  const rows = await getSessionExercises(db, others)
  const sets = await db.sets.where('sessionExerciseId').anyOf(rows.map((r) => r.id)).filter((s) => alive(s) && s.completedAt !== null).toArray()
  const withSets = new Set(sets.map((s) => s.sessionExerciseId))
  return new Set(rows.filter((r) => withSets.has(r.id)).map((r) => r.routineExerciseId))
}

/**
 * RF-26: cambia el ejercicio solo en el entrenamiento de hoy. Conserva el
 * `routineExerciseId`, y por eso completa lo planeado sin tocar la rutina.
 * Con series hechas no hace nada. Para deshacer, se pasa el ejercicio planeado.
 */
export async function replaceExercise(db: GymmyDb, routineExerciseId: string, exerciseId: string, now = new Date()): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    const [state, exercise] = await Promise.all([getExercise(db, routineExerciseId), db.exercises.get(exerciseId)])
    if (!state || !exercise || state.exercise.id === exerciseId || state.sets.some((s) => s.completedAt !== null)) return
    const row = await ensureSessionExercise(db, state, now)
    await db.sessionExercises.update(row.id, {
      exerciseId, restSeconds: state.planned.restSeconds ?? exercise.defaultRestSeconds, updatedAt: now.toISOString(),
    })
    const fresh = await getExercise(db, routineExerciseId)
    await changeSets(db, routineExerciseId, () => fresh!.prefill.sets.map((s) => ({ ...s, id: null, completedAt: null })), now)
  })
}

/** Si el entrenamiento abierto, o el que se empiece ahora, cae en una semana de descarga. */
export async function isDeloadWeek(db: GymmyDb, now = new Date()): Promise<boolean> {
  const week = (await getOpenSession(db))?.weekStart ?? weekStart(now)
  return (await db.trainingWeeks.where({ weekStart: week }).filter(alive).first())?.isDeload ?? false
}

/** Registro de la semana, con una copia del plan (ADR 0005). Lo crea si no existe. */
async function ensureWeek(db: GymmyDb, now: Date): Promise<TrainingWeek | undefined> {
  const existing = await db.trainingWeeks.where({ weekStart: weekStart(now) }).filter(alive).first()
  if (existing) return existing
  const active = await getActiveRoutine(db)
  if (!active) return undefined
  const week: TrainingWeek = {
    ...newRow(now), weekStart: weekStart(now), routineId: active.routine.id, isDeload: false,
    plan: toPlan(active.days),
  }
  await db.trainingWeeks.add(week)
  return week
}

/** Registro de una semana pasada. Copia el plan que se estaba siguiendo en `from`, no el de la rutina de hoy (RN-12). */
export async function ensurePastWeek(db: GymmyDb, from: string, to: string, now: Date): Promise<TrainingWeek | undefined> {
  const existing = await db.trainingWeeks.where({ weekStart: to }).filter(alive).first()
  if (existing) return existing
  const original = await db.trainingWeeks.where({ weekStart: from }).filter(alive).first()
  if (!original) return undefined
  const week: TrainingWeek = { ...newRow(now), weekStart: to, routineId: original.routineId, isDeload: false, plan: original.plan }
  await db.trainingWeeks.add(week)
  return week
}

/** Registro de cualquier semana, con el plan de la anterior más cercana o, si es la primera, con el de la siguiente. */
export async function ensureWeekOf(db: GymmyDb, monday: string, now: Date): Promise<TrainingWeek | undefined> {
  if (monday === weekStart(now)) return ensureWeek(db, now)
  const weeks = await db.trainingWeeks.filter(alive).sortBy('weekStart')
  const nearest = weeks.findLast((w) => w.weekStart <= monday) ?? weeks[0] ?? await ensureWeek(db, now)
  return nearest && ensurePastWeek(db, nearest.weekStart, monday, now)
}

/** RN-16: pausar la semana en curso, o una pasada que cortó la racha. */
export async function setPaused(db: GymmyDb, monday: string, isPaused: boolean, now = new Date()): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    const week = await ensureWeekOf(db, monday, now)
    if (week) await db.trainingWeeks.update(week.id, { isPaused, updatedAt: now.toISOString() })
  })
}

/** RF-22: el prellenado y el progreso ignoran las semanas de descarga. */
export async function setDeload(db: GymmyDb, isDeload: boolean, now = new Date()): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    const week = await ensureWeek(db, now)
    if (week) await db.trainingWeeks.update(week.id, { isDeload, updatedAt: now.toISOString() })
  })
}

export type WeekKind = 'normal' | 'deload' | 'paused'

/** Cómo cuenta la semana en curso y, si se está entrenando, el día. */
export async function getWeekKind(db: GymmyDb, now = new Date()): Promise<{ kind: WeekKind; isBadDay: boolean; isTraining: boolean }> {
  const week = await db.trainingWeeks.where({ weekStart: weekStart(now) }).filter(alive).first()
  const open = await getOpenSession(db)
  return {
    kind: week?.isPaused ? 'paused' : week?.isDeload ? 'deload' : 'normal',
    isBadDay: open?.isBadDay ?? false,
    isTraining: open !== undefined && (await hasDoneSets(db, open.id)),
  }
}

/** Una sola opción a la vez: elegir una saca la otra. */
export async function setWeekKind(db: GymmyDb, kind: WeekKind, now = new Date()): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    await setDeload(db, kind === 'deload', now)
    await setPaused(db, weekStart(now), kind === 'paused', now)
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

/** Si el entrenamiento ya tiene alguna serie hecha. */
export const hasDoneSets = async (db: GymmyDb, sessionId: string): Promise<boolean> => (await getCompletedTimes(db, sessionId)).length > 0

/** Termina el entrenamiento abierto y devuelve su id. Si no tiene series hechas, lo descarta y devuelve `null`. */
export async function finishSession(db: GymmyDb, now = new Date(), finishedAt = now.toISOString()): Promise<string | null> {
  return db.transaction('rw', db.tables, async () => {
    const session = await getOpenSession(db)
    if (!session) return null
    const hasSets = await hasDoneSets(db, session.id)
    await db.sessions.update(session.id, {
      finishedAt, restStartedAt: null, restEndsAt: null, updatedAt: now.toISOString(), deletedAt: hasSets ? null : now.toISOString(),
    })
    return hasSets ? session.id : null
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
  const session = await getOpenSession(db)
  if (session && !(await hasDoneSets(db, session.id))) await moveSession(db, dayId, now)
}

/** Pasa el entrenamiento abierto a otro día. Lo que ya se hizo sigue en su ejercicio, como si se hubiera sumado. */
export async function moveSession(db: GymmyDb, dayId: string, now = new Date()): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    const session = await getOpenSession(db)
    const day = await db.routineDays.get(dayId)
    if (!session || !day || session.routineDayId === dayId) return
    const oldDay = await db.routineExercises.where({ routineDayId: session.routineDayId }).primaryKeys()
    for (const id of oldDay) await removeFromSession(db, id, now)
    const updatedAt = now.toISOString()
    await db.sessions.update(session.id, { routineDayId: day.id, dayName: day.name, updatedAt })
  })
}

/**
 * Descarta el entrenamiento abierto si no tiene nada propio: ni series hechas, ni pesos
 * corregidos, ni ejercicios sumados o reemplazados. Devuelve si lo descartó.
 */
export async function discardUntouched(db: GymmyDb, now = new Date()): Promise<boolean> {
  const session = await getOpenSession(db)
  if (!session || session.isBadDay || (await hasDoneSets(db, session.id))) return false
  for (const row of await getSessionExercises(db, [session.id])) {
    const state = row.routineExerciseId ? await getExercise(db, row.routineExerciseId) : undefined
    const proposed = state?.prefill.sets ?? []
    const isSame = state?.sets.length === proposed.length &&
      state.sets.every((s, i) => s.type === proposed[i]!.type && s.weightKg === proposed[i]!.weightKg && s.reps === proposed[i]!.reps)
    if (!state || state.replaced || state.day.id !== session.routineDayId || !isSame) return false
  }
  await finishSession(db, now)
  return true
}

/** `from` es cuándo empezó: antes que `now` si se retoma uno que ya estaba corriendo. */
export async function startRest(db: GymmyDb, seconds: number, now = new Date(), from = now): Promise<void> {
  const session = await getOpenSession(db)
  if (!session) return
  await db.sessions.update(session.id, {
    restStartedAt: from.toISOString(), restEndsAt: new Date(from.getTime() + seconds * 1000).toISOString(), updatedAt: now.toISOString(),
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

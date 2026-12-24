import { findGaps } from '../domain/completion'
import { canConfirm } from '../domain/set-edits'
import type { SetValues } from '../domain/types'
import { localDate, parseLocalDate, weekStart } from '../domain/week'
import { alive, byPosition, type GymmyDb, newRow, type Session, type SessionExercise, type WorkoutSet } from './schema'
import { ensurePastWeek, getOpenSession } from './workouts'

export interface PastSet extends SetValues {
  id: string
}

export interface PastWorkoutExercise {
  id: string
  /** Lugar que ocupa en la rutina. `null` si no viene de una. */
  routineExerciseId: string | null
  name: string
  isUnilateral: boolean
  isBodyweight: boolean
  sets: PastSet[]
  /** Valores propuestos al agregar una serie: los de la última efectiva o, si no se hizo ninguna, lo que quedó sin confirmar. */
  nextSet: { weightKg: number | null; reps: number | null }
}

/** Un entrenamiento terminado. Solo trae las series hechas. */
export interface PastWorkout {
  id: string
  weekStart: string
  date: string
  routineDayId: string
  dayName: string
  minutes: number
  isBadDay: boolean
  /** La descarga se marca en la semana, no en el entrenamiento. */
  isDeload: boolean
  exercises: PastWorkoutExercise[]
}

const isPast = (session: Session | undefined): session is Session =>
  session !== undefined && alive(session) && session.finishedAt !== null

/** Todos los entrenamientos terminados, del más nuevo al más viejo. */
export async function getWorkouts(db: GymmyDb): Promise<PastWorkout[]> {
  const sessions = (await db.sessions.orderBy('startedAt').reverse().toArray()).filter(isPast)
  // Se usa casi todo: leer las tablas enteras es más rápido que buscar miles de claves.
  const [rows, sets] = await Promise.all([db.sessionExercises.toArray(), db.sets.toArray()])
  return assemble(db, sessions, rows, sets)
}

/** Fecha del entrenamiento en curso, si ya tiene alguna serie hecha. */
export async function getOngoingDate(db: GymmyDb): Promise<string | null> {
  const open = await getOpenSession(db)
  if (!open) return null
  const { sets } = await getContents(db, open.id)
  return sets.some((s) => s.completedAt !== null) ? open.date : null
}

/** Los entrenamientos en los que faltó algo de lo planeado, por id. */
export const getGaps = async (db: GymmyDb, workouts: PastWorkout[]) => findGaps(workouts, await db.trainingWeeks.filter(alive).toArray())

export async function getWorkout(db: GymmyDb, id: string): Promise<PastWorkout | undefined> {
  const session = await db.sessions.get(id)
  if (!isPast(session)) return undefined
  const { rows, sets } = await getContents(db, id)
  return (await assemble(db, [session], rows, sets))[0]
}

async function getContents(db: GymmyDb, sessionId: string) {
  const rows = await db.sessionExercises.where({ sessionId }).filter(alive).toArray()
  const sets = await db.sets.where('sessionExerciseId').anyOf(rows.map((r) => r.id)).filter(alive).toArray()
  return { rows, sets }
}

async function assemble(db: GymmyDb, sessions: Session[], rows: SessionExercise[], sets: WorkoutSet[]): Promise<PastWorkout[]> {
  const [exercises, weeks] = await Promise.all([db.exercises.toArray(), db.trainingWeeks.filter((w) => alive(w) && w.isDeload).toArray()])
  const catalog = new Map(exercises.map((e) => [e.id, e]))
  const deloads = new Set(weeks.map((w) => w.weekStart))
  const rowsBySession = Map.groupBy(rows.filter(alive).sort(byPosition), (r) => r.sessionId)
  const setsByRow = Map.groupBy(sets.filter(alive).sort(byPosition), (s) => s.sessionExerciseId)

  return sessions.map((session) => ({
    id: session.id,
    weekStart: session.weekStart,
    date: session.date,
    routineDayId: session.routineDayId,
    dayName: session.dayName,
    minutes: Math.round((Date.parse(session.finishedAt!) - Date.parse(session.startedAt)) / 60_000),
    isBadDay: session.isBadDay,
    isDeload: deloads.has(session.weekStart),
    exercises: (rowsBySession.get(session.id) ?? []).map((row) => {
      const all = setsByRow.get(row.id) ?? []
      const done = all.filter((s) => s.completedAt !== null)
      const base = done.findLast((s) => s.type === 'working') ?? all.find((s) => s.type === 'working')
      const exercise = catalog.get(row.exerciseId)
      return {
        id: row.id,
        routineExerciseId: row.routineExerciseId,
        name: exercise?.name ?? 'Ejercicio',
        isUnilateral: exercise?.isUnilateral ?? false,
        isBodyweight: exercise?.equipment === 'bodyweight',
        sets: done.map(({ id, type, weightKg, reps, toFailure }) => ({ id, type, weightKg, reps, toFailure })),
        nextSet: { weightKg: base?.weightKg ?? null, reps: base?.reps ?? null },
      }
    }),
  }))
}

/** Corrige un valor de una serie hecha. Ignora los que no son válidos: una serie hecha no puede quedar sin peso o sin reps. */
export async function correctSet(
  db: GymmyDb, id: string, patch: { weightKg: number } | { reps: number }, now = new Date(),
): Promise<void> {
  if (!canConfirm({ type: 'working', weightKg: 0, reps: 1, ...patch })) return
  await db.sets.update(id, { ...patch, updatedAt: now.toISOString() })
}

export const setPastFailure = async (db: GymmyDb, id: string, toFailure: boolean, now = new Date()): Promise<void> => {
  await db.sets.update(id, { toFailure, updatedAt: now.toISOString() })
}

/** Agrega una serie efectiva ya hecha al final del ejercicio. */
export async function addDoneSet(
  db: GymmyDb, sessionExerciseId: string, values: { weightKg: number | null; reps: number | null }, now = new Date(),
): Promise<void> {
  if (!canConfirm({ type: 'working', ...values })) return
  await db.transaction('rw', db.tables, async () => {
    const row = await db.sessionExercises.get(sessionExerciseId)
    const session = row && (await db.sessions.get(row.sessionId))
    if (!row || !alive(row) || !isPast(session)) return
    const sets = (await db.sets.where({ sessionExerciseId }).filter(alive).toArray()).sort(byPosition)
    await db.sets.add({
      ...newRow(now), ...values, sessionExerciseId, type: 'working',
      position: (sets.at(-1)?.position ?? -1) + 1,
      // La hora de aquel día, no la de la corrección: `completedAt` da el orden real en que se entrenó.
      completedAt: sets.findLast((s) => s.completedAt !== null)?.completedAt ?? session.finishedAt,
    })
  })
}

export async function removeSet(db: GymmyDb, id: string, now = new Date()): Promise<void> {
  const at = now.toISOString()
  await db.sets.update(id, { deletedAt: at, updatedAt: at })
}

export async function removeExercise(db: GymmyDb, sessionExerciseId: string, now = new Date()): Promise<void> {
  const change = { deletedAt: now.toISOString(), updatedAt: now.toISOString() }
  await db.transaction('rw', db.sessionExercises, db.sets, async () => {
    await db.sets.where({ sessionExerciseId }).filter(alive).modify(change)
    await db.sessionExercises.update(sessionExerciseId, change)
  })
}

export async function deleteWorkout(db: GymmyDb, id: string, now = new Date()): Promise<void> {
  await db.transaction('rw', db.sessions, db.sessionExercises, db.sets, async () => {
    const rows = await db.sessionExercises.where({ sessionId: id }).filter(alive).primaryKeys()
    for (const row of rows) await removeExercise(db, row, now)
    await db.sessions.update(id, { deletedAt: now.toISOString(), updatedAt: now.toISOString() })
  })
}

/** Como `setBadDay`, pero para un entrenamiento terminado. */
export async function setPastBadDay(db: GymmyDb, id: string, isBadDay: boolean, now = new Date()): Promise<void> {
  await db.sessions.update(id, { isBadDay, updatedAt: now.toISOString() })
}

export type ScheduleError = 'invalid_date' | 'invalid_minutes' | 'future'

/**
 * Cambia la fecha, la duración o ambas. La hora del día se conserva y todas las
 * horas se mueven juntas. Si no se puede, devuelve el motivo y no escribe nada.
 */
export async function reschedule(
  db: GymmyDb, id: string, change: { date: string; minutes: number | null }, now = new Date(),
): Promise<ScheduleError | null> {
  return db.transaction('rw', db.tables, async () => {
    const session = await db.sessions.get(id)
    if (!isPast(session)) return null
    const day = parseLocalDate(change.date)
    // La comparación descarta fechas como 31/2, que `Date` convierte en 3/3.
    if (localDate(day) !== change.date || change.date < '2000-01-01') return 'invalid_date'

    const start = new Date(session.startedAt)
    // Se cuentan días de calendario y no de 24 horas, por los cambios de horario.
    const days = Math.round((day.getTime() - parseLocalDate(localDate(start)).getTime()) / 86_400_000)
    const move = (iso: string) => {
      const date = new Date(iso)
      date.setDate(date.getDate() + days)
      return date.toISOString()
    }

    const startedAt = move(session.startedAt)
    let finishedAt = move(session.finishedAt!)
    const current = Math.round((Date.parse(finishedAt) - Date.parse(startedAt)) / 60_000)
    // Sin cambios en la duración, se conservan los segundos.
    if (change.minutes !== current) {
      const { minutes } = change
      if (minutes === null || !Number.isInteger(minutes) || minutes < 1 || minutes > 24 * 60) return 'invalid_minutes'
      finishedAt = new Date(Date.parse(startedAt) + minutes * 60_000).toISOString()
    }
    if (Date.parse(finishedAt) > now.getTime()) return 'future'

    const updatedAt = now.toISOString()
    const { sets } = await getContents(db, id)
    const moved = sets.flatMap((set) => {
      if (set.completedAt === null) return []
      const completedAt = move(set.completedAt)
      // Con una duración más corta, ninguna serie puede quedar después del final.
      return [{ ...set, completedAt: completedAt > finishedAt ? finishedAt : completedAt, updatedAt }]
    })
    await db.sets.bulkPut(moved)
    const week = weekStart(day)
    await ensurePastWeek(db, session.weekStart, week, now)
    await db.sessions.update(id, { date: change.date, weekStart: week, startedAt, finishedAt, updatedAt })
    return null
  })
}

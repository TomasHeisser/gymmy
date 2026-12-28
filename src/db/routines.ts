import {
  checkExercise, checkName, checkPrescription, EditError, type ExerciseValues, fitOpenSets, moveExercise, moveItem, type PrescriptionDraft,
  normalizeText, type Step, tidyGroups, toggleLink, toPlan,
} from '../domain/routine-edits'
import { planWarmups } from '../domain/set-edits'
import { weekStart } from '../domain/week'
import { alive, byPosition, type Exercise, type Gym, type GymmyDb, newRow, type Routine, type RoutineDay, type RoutineExercise } from './schema'
import { SETTINGS_ID } from './seed'
import { changeSets, finishSession, getActiveRoutine, getOpenSession, removeFromSession, replaceExercise } from './workouts'

export interface RoutineSummary {
  id: string
  name: string
  gymName: string
  /** Nombres, en orden. */
  days: string[]
  isActive: boolean
}

export type PlannedExercise = RoutineExercise & { exercise: Exercise }
export type DayView = RoutineDay & { exercises: PlannedExercise[] }

export interface RoutineView {
  routine: Routine
  isActive: boolean
  gyms: Gym[]
  days: DayView[]
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'es')

// Lectura

const getDays = async (db: GymmyDb, routineId: string) =>
  (await db.routineDays.where({ routineId }).filter(alive).toArray()).sort(byPosition)

const getDayExercises = async (db: GymmyDb, routineDayId: string) =>
  (await db.routineExercises.where({ routineDayId }).filter(alive).toArray()).sort(byPosition)

const getActiveId = async (db: GymmyDb) => (await db.settings.get(SETTINGS_ID))?.activeRoutineId

export async function getRoutines(db: GymmyDb): Promise<RoutineSummary[]> {
  const [routines, days, gyms, activeId] = await Promise.all([
    db.routines.filter(alive).toArray(), db.routineDays.filter(alive).toArray(), db.gyms.toArray(), getActiveId(db),
  ])
  return routines
    .map(({ id, name, gymId }) => ({
      id, name,
      gymName: gyms.find((g) => g.id === gymId)?.name ?? '',
      days: days.filter((d) => d.routineId === id).sort(byPosition).map((d) => d.name),
      isActive: id === activeId,
    }))
    .sort((a, b) => Number(b.isActive) - Number(a.isActive) || byName(a, b))
}

/** `null` si no existe o se borró. */
export async function getRoutine(db: GymmyDb, id: string): Promise<RoutineView | null> {
  const routine = await db.routines.get(id)
  if (!routine || !alive(routine)) return null
  const [days, gyms, activeId] = await Promise.all([getDays(db, id), db.gyms.filter(alive).toArray(), getActiveId(db)])
  const planned = await Promise.all(days.map((d) => getDayExercises(db, d.id)))
  const exercises = new Map((await db.exercises.toArray()).map((e) => [e.id, e]))
  return {
    routine,
    isActive: id === activeId,
    gyms: gyms.sort(byName),
    days: days.map((day, i) => ({
      ...day,
      exercises: planned[i]!.flatMap((p) => {
        const exercise = exercises.get(p.exerciseId)
        return exercise ? [{ ...p, exercise }] : []
      }),
    })),
  }
}

export const getCatalog = async (db: GymmyDb): Promise<Exercise[]> => (await db.exercises.filter(alive).toArray()).sort(byName)

/** Verdadero si tiene alguna serie hecha en un entrenamiento que no se descartó. */
export async function hasHistory(db: GymmyDb, exerciseId: string): Promise<boolean> {
  const rows = await db.sessionExercises.where({ exerciseId }).filter(alive).toArray()
  const sessions = await db.sessions.bulkGet(rows.map((r) => r.sessionId))
  const valid = rows.filter((_, i) => sessions[i] && alive(sessions[i])).map((r) => r.id)
  const done = await db.sets.where('sessionExerciseId').anyOf(valid).filter((s) => alive(s) && s.completedAt !== null).first()
  return done !== undefined
}

// Escritura

/** Toda edición pasa por acá: al terminar, la semana en curso copia el plan de la rutina activa. */
function edit<T>(db: GymmyDb, now: Date, change: (at: string) => Promise<T>): Promise<T> {
  return db.transaction('rw', db.tables, async () => {
    const result = await change(now.toISOString())
    await syncCurrentWeek(db, now)
    return result
  })
}

/** Las semanas anteriores no se tocan (RN-12) y las futuras todavía no existen. */
async function syncCurrentWeek(db: GymmyDb, now: Date): Promise<void> {
  const week = await db.trainingWeeks.where({ weekStart: weekStart(now) }).filter(alive).first()
  const active = week && (await getActiveRoutine(db))
  if (!active) return
  const plan = toPlan(active.days)
  if (week.routineId === active.routine.id && JSON.stringify(week.plan) === JSON.stringify(plan)) return
  await db.trainingWeeks.update(week.id, { routineId: active.routine.id, plan, updatedAt: now.toISOString() })
}

async function find<T extends { deletedAt: string | null }>(row: Promise<T | undefined>): Promise<T> {
  const found = await row
  if (!found || found.deletedAt !== null) throw new EditError('Ya no existe. Volvé atrás y probá de nuevo.')
  return found
}

/** Filas que cambiaron de posición o de contenido, listas para guardar. */
const renumber = <T extends { position: number; updatedAt: string }>(before: T[], after: T[], at: string): T[] =>
  after.flatMap((row, position) => (row.position === position && before.includes(row) ? [] : [{ ...row, position, updatedAt: at }]))

async function saveExercises(db: GymmyDb, before: RoutineExercise[], after: RoutineExercise[], at: string): Promise<void> {
  await db.routineExercises.bulkPut(renumber(before, tidyGroups(after), at))
}

/** Rutinas */

export function createRoutine(db: GymmyDb, name: string, now = new Date()): Promise<string> {
  return edit(db, now, async () => {
    const active = await db.routines.get((await getActiveId(db)) ?? '')
    const gymId = active?.gymId ?? (await db.gyms.filter(alive).first())?.id
    if (!gymId) throw new EditError('Falta un gimnasio.')
    const routine: Routine = { ...newRow(now), name: checkName(name), gymId }
    await db.routines.add(routine)
    await db.routineDays.add({ ...newRow(now), routineId: routine.id, name: 'Día 1', position: 0, plannedWeekday: null })
    return routine.id
  })
}

export function renameRoutine(db: GymmyDb, id: string, name: string, now = new Date()): Promise<void> {
  return edit(db, now, async (updatedAt) => {
    await find(db.routines.get(id))
    await db.routines.update(id, { name: checkName(name), updatedAt })
  })
}

/** El entrenamiento abierto acompaña: todavía no es historial. */
export function setRoutineGym(db: GymmyDb, id: string, gymId: string, now = new Date()): Promise<void> {
  return edit(db, now, async (updatedAt) => {
    await find(db.routines.get(id))
    await find(db.gyms.get(gymId))
    await db.routines.update(id, { gymId, updatedAt })
    const open = await getOpenSession(db)
    const day = open && (await db.routineDays.get(open.routineDayId))
    if (day?.routineId === id) await db.sessions.update(open!.id, { gymId, updatedAt })
  })
}

/** Ids nuevos: el prellenado sigue por el caso 2 de RN-01, que busca por ejercicio. */
export function duplicateRoutine(db: GymmyDb, id: string, now = new Date()): Promise<string> {
  return edit(db, now, async () => {
    const source = await find(db.routines.get(id))
    const routine: Routine = { ...source, ...newRow(now), name: `${source.name} (copia)` }
    await db.routines.add(routine)
    for (const sourceDay of await getDays(db, id)) {
      const day: RoutineDay = { ...sourceDay, ...newRow(now), routineId: routine.id }
      await db.routineDays.add(day)
      const groups = new Map<string, string>()
      const exercises = (await getDayExercises(db, sourceDay.id)).map((e): RoutineExercise => {
        const group = e.supersetGroup
        if (group !== null && !groups.has(group)) groups.set(group, crypto.randomUUID())
        return { ...e, ...newRow(now), routineDayId: day.id, supersetGroup: group === null ? null : groups.get(group)! }
      })
      await db.routineExercises.bulkAdd(exercises)
    }
    return routine.id
  })
}

async function countExercises(db: GymmyDb, routineId: string): Promise<number> {
  const days = await getDays(db, routineId)
  return db.routineExercises.where('routineDayId').anyOf(days.map((d) => d.id)).filter(alive).count()
}

export function activateRoutine(db: GymmyDb, id: string, now = new Date()): Promise<void> {
  return edit(db, now, async (updatedAt) => {
    await find(db.routines.get(id))
    if ((await countExercises(db, id)) === 0) throw new EditError('Agregale al menos un ejercicio antes de activarla.')
    const open = await getOpenSession(db)
    const day = open && (await db.routineDays.get(open.routineDayId))
    if (open && day?.routineId !== id) await releaseOpenSession(db, () => true, now)
    await db.settings.update(SETTINGS_ID, { activeRoutineId: id, updatedAt })
  })
}

export function deleteRoutine(db: GymmyDb, id: string, now = new Date()): Promise<void> {
  return edit(db, now, async (at) => {
    if ((await getActiveId(db)) === id) throw new EditError('Es la rutina activa. Activá otra y después borrala.')
    await find(db.routines.get(id))
    for (const day of await getDays(db, id)) await deleteDayRows(db, day, now)
    await db.routines.update(id, { deletedAt: at, updatedAt: at })
  })
}

/** Gimnasios */

async function checkGymName(db: GymmyDb, name: string, ownId?: string): Promise<string> {
  const clean = checkName(name)
  const same = await db.gyms.filter((g) => alive(g) && g.id !== ownId && normalizeText(g.name) === normalizeText(clean)).first()
  if (same) throw new EditError('Ya hay un gimnasio con ese nombre.')
  return clean
}

export function createGym(db: GymmyDb, name: string, now = new Date()): Promise<string> {
  return edit(db, now, async () => {
    const gym: Gym = { ...newRow(now), name: await checkGymName(db, name) }
    await db.gyms.add(gym)
    return gym.id
  })
}

export function renameGym(db: GymmyDb, id: string, name: string, now = new Date()): Promise<void> {
  return edit(db, now, async (updatedAt) => {
    await find(db.gyms.get(id))
    await db.gyms.update(id, { name: await checkGymName(db, name, id), updatedAt })
  })
}

/** Días */

export function addDay(db: GymmyDb, routineId: string, name: string, now = new Date()): Promise<string> {
  return edit(db, now, async () => {
    await find(db.routines.get(routineId))
    const position = ((await getDays(db, routineId)).at(-1)?.position ?? -1) + 1
    const day: RoutineDay = { ...newRow(now), routineId, name: checkName(name), position, plannedWeekday: null }
    await db.routineDays.add(day)
    return day.id
  })
}

export function updateDay(db: GymmyDb, id: string, values: Pick<RoutineDay, 'name' | 'plannedWeekday'>, now = new Date()): Promise<void> {
  return edit(db, now, async (updatedAt) => {
    await find(db.routineDays.get(id))
    const name = checkName(values.name)
    await db.routineDays.update(id, { name, plannedWeekday: values.plannedWeekday, updatedAt })
    const open = await getOpenSession(db)
    if (open?.routineDayId === id) await db.sessions.update(open.id, { dayName: name, updatedAt })
  })
}

export function moveDay(db: GymmyDb, id: string, step: Step, now = new Date()): Promise<void> {
  return edit(db, now, async (at) => {
    const days = await getDays(db, (await find(db.routineDays.get(id))).routineId)
    await db.routineDays.bulkPut(renumber(days, moveItem(days, days.findIndex((d) => d.id === id), step), at))
  })
}

export function deleteDay(db: GymmyDb, id: string, now = new Date()): Promise<void> {
  return edit(db, now, async (at) => {
    const day = await find(db.routineDays.get(id))
    const days = await getDays(db, day.routineId)
    await deleteDayRows(db, day, now)
    await db.routineDays.bulkPut(renumber(days, days.filter((d) => d.id !== id), at))
    await checkActiveNotEmpty(db, day.routineId)
  })
}

async function deleteDayRows(db: GymmyDb, day: RoutineDay, now: Date): Promise<void> {
  const exercises = await getDayExercises(db, day.id)
  const ids = new Set([day.id, ...exercises.map((e) => e.id)])
  await releaseOpenSession(db, (id) => ids.has(id), now)
  const at = now.toISOString()
  await db.routineExercises.bulkPut(exercises.map((e) => ({ ...e, deletedAt: at, updatedAt: at })))
  await db.routineDays.update(day.id, { deletedAt: at, updatedAt: at })
}

/** Sin ejercicios, Hoy no tendría nada para mostrar. El error deshace la transacción. */
async function checkActiveNotEmpty(db: GymmyDb, routineId: string): Promise<void> {
  if (routineId === (await getActiveId(db)) && (await countExercises(db, routineId)) === 0) {
    throw new EditError('La rutina activa necesita al menos un ejercicio. Agregá otro antes de borrar este.')
  }
}

/**
 * Hoy solo muestra días y ejercicios que existen en la rutina activa. Antes de
 * sacar uno hay que soltarlo del entrenamiento abierto: con series hechas no se
 * puede; sin series hechas, se descarta lo que estaba a medio cargar.
 */
async function releaseOpenSession(db: GymmyDb, isRemoved: (id: string) => boolean, now: Date): Promise<void> {
  const open = await getOpenSession(db)
  if (!open) return
  const rows = await db.sessionExercises.where({ sessionId: open.id }).filter(alive).toArray()
  const sets = await db.sets.where('sessionExerciseId').anyOf(rows.map((r) => r.id)).filter(alive).toArray()
  const done = new Set(sets.filter((s) => s.completedAt !== null).map((s) => s.sessionExerciseId))
  const removedDay = isRemoved(open.routineDayId)
  const removedRows = rows.filter((r) => r.routineExerciseId !== null && isRemoved(r.routineExerciseId))

  if (removedDay ? done.size > 0 : removedRows.some((r) => done.has(r.id))) {
    throw new EditError('Tiene series hechas en el entrenamiento en curso. Finalizalo en Hoy y probá de nuevo.')
  }
  if (removedDay) await finishSession(db, now)
  else for (const row of removedRows) await removeFromSession(db, row.routineExerciseId!, now)
}

/** Ejercicios de un día */

export function addExerciseToDay(db: GymmyDb, routineDayId: string, exerciseId: string, now = new Date()): Promise<string> {
  return edit(db, now, async () => {
    await find(db.routineDays.get(routineDayId))
    await find(db.exercises.get(exerciseId))
    const planned: RoutineExercise = {
      ...newRow(now), routineDayId, exerciseId,
      position: ((await getDayExercises(db, routineDayId)).at(-1)?.position ?? -1) + 1,
      sets: 3, repsMin: 8, repsMax: 12, restSeconds: null, initialWeightKg: null, supersetGroup: null,
    }
    await db.routineExercises.add(planned)
    return planned.id
  })
}

export type PlannedValues = PrescriptionDraft & Pick<RoutineExercise, 'restSeconds' | 'initialWeightKg' | 'failureGoal' | 'warmupSets'>

export function updatePlanned(db: GymmyDb, id: string, values: PlannedValues, now = new Date()): Promise<void> {
  return edit(db, now, async (updatedAt) => {
    const planned = await find(db.routineExercises.get(id))
    const { repsBySet, ...prescription } = checkPrescription(values)
    const { restSeconds, initialWeightKg, failureGoal, warmupSets } = values
    // Los opcionales solo se guardan si se usan o se dejan de usar: así las demás filas no cambian de forma.
    const optional = {
      ...((repsBySet || planned.repsBySet) && { repsBySet: repsBySet ?? null }),
      ...((failureGoal || planned.failureGoal) && { failureGoal: failureGoal ?? null }),
      ...((warmupSets || planned.warmupSets) && { warmupSets: warmupSets ?? null }),
    }
    await db.routineExercises.update(id, { ...prescription, ...optional, restSeconds, initialWeightKg, updatedAt })

    // Si está en el entrenamiento abierto, sus series tienen que coincidir o nunca figuraría completo.
    const open = await getOpenSession(db)
    const row = open && (await db.sessionExercises.where({ sessionId: open.id }).filter((r) => alive(r) && r.routineExerciseId === id).first())
    if (!row) return
    const [exercise, today] = await Promise.all([db.exercises.get(planned.exerciseId), db.exercises.get(row.exerciseId)])
    await db.sessionExercises.update(row.id, { ...prescription, restSeconds: restSeconds ?? exercise?.defaultRestSeconds ?? row.restSeconds, updatedAt })
    const changesWarmups = (warmupSets ?? null) !== (planned.warmupSets ?? null)
    await changeSets(db, id, (sets) => {
      const fitted = fitOpenSets(sets, prescription.sets)
      if (!today || !changesWarmups || fitted.some((s) => s.completedAt !== null)) return fitted
      return planWarmups(fitted, warmupSets ?? 0, today.weightStepKg).map((s) => ({ id: null, completedAt: null, ...s }))
    }, now)
  })
}

/** Conserva el id: de él depende el prellenado (RN-01). */
export function movePlanned(db: GymmyDb, id: string, step: Step, now = new Date()): Promise<void> {
  return edit(db, now, async (at) => {
    const all = await getDayExercises(db, (await find(db.routineExercises.get(id))).routineDayId)
    await saveExercises(db, all, moveExercise(all, id, step), at)
  })
}

/** RF-08: une o separa un ejercicio y el siguiente. */
export function toggleSuperset(db: GymmyDb, id: string, now = new Date()): Promise<void> {
  return edit(db, now, async (at) => {
    const all = await getDayExercises(db, (await find(db.routineExercises.get(id))).routineDayId)
    await saveExercises(db, all, toggleLink(all, id, crypto.randomUUID()), at)
  })
}

/**
 * RF-34: pone otro ejercicio en el mismo lugar. Conserva el id de lo planeado, así que
 * lo hecho en la semana sigue contando; el historial apunta al ejercicio y no cambia.
 */
export function swapPlanned(db: GymmyDb, id: string, exerciseId: string, now = new Date()): Promise<void> {
  return edit(db, now, async (updatedAt) => {
    const planned = await find(db.routineExercises.get(id))
    await find(db.exercises.get(exerciseId))
    if (planned.exerciseId === exerciseId) return
    // El peso inicial era del anterior.
    await db.routineExercises.update(id, { exerciseId, initialWeightKg: null, updatedAt })
    // Si ya estaba en el entrenamiento abierto, sin series hechas, también cambia ahí.
    await replaceExercise(db, id, exerciseId, now)
  })
}

export function removePlanned(db: GymmyDb, id: string, now = new Date()): Promise<void> {
  return edit(db, now, async (at) => {
    const planned = await find(db.routineExercises.get(id))
    const day = await find(db.routineDays.get(planned.routineDayId))
    const all = await getDayExercises(db, day.id)
    await releaseOpenSession(db, (removed) => removed === id, now)
    await db.routineExercises.update(id, { deletedAt: at, updatedAt: at })
    await saveExercises(db, all, all.filter((e) => e.id !== id), at)
    await checkActiveNotEmpty(db, day.routineId)
  })
}

/** Catálogo */

/** En Hoy se ve solo el nombre: repetido, no se sabría cuál es cuál. */
async function checkCatalog(db: GymmyDb, values: ExerciseValues, ownId?: string) {
  const clean = checkExercise(values)
  const same = await db.exercises.filter((e) => alive(e) && e.id !== ownId && normalizeText(e.name) === normalizeText(clean.name)).first()
  if (same) throw new EditError('Ya hay un ejercicio con ese nombre. Sumale el equipo o la variante.')
  return clean
}

export function createExercise(db: GymmyDb, values: ExerciseValues, now = new Date()): Promise<string> {
  return edit(db, now, async () => {
    const clean = await checkCatalog(db, values)
    const gone = await db.exercises
      .filter((e) => !alive(e) && e.equipment === clean.equipment && normalizeText(e.name) === normalizeText(clean.name)).first()
    // Volver a crear uno borrado lo recupera, con su historial.
    const exercise: Exercise = { ...newRow(now, gone?.id), createdAt: gone?.createdAt ?? now.toISOString(), ...clean }
    await db.exercises.put(exercise)
    return exercise.id
  })
}

/** Nombres de las rutinas que usan un ejercicio. */
export async function getRoutinesWith(db: GymmyDb, exerciseId: string): Promise<string[]> {
  const planned = await db.routineExercises.filter((e) => alive(e) && e.exerciseId === exerciseId).toArray()
  const days = (await db.routineDays.bulkGet(planned.map((e) => e.routineDayId))).filter((d) => d !== undefined && alive(d))
  const routines = await db.routines.bulkGet([...new Set(days.map((d) => d!.routineId))])
  return routines.flatMap((r) => (r && alive(r) ? [r.name] : [])).sort((a, b) => a.localeCompare(b, 'es'))
}

/** Lo ya entrenado no se toca: el historial lo sigue encontrando por su id (RN-12). */
export function deleteExercise(db: GymmyDb, id: string, now = new Date()): Promise<void> {
  return edit(db, now, async (at) => {
    await find(db.exercises.get(id))
    const [routine] = await getRoutinesWith(db, id)
    if (routine !== undefined) throw new EditError(`Está en la rutina «${routine}». Sacalo de ahí y después borralo.`)
    await db.exercises.update(id, { deletedAt: at, updatedAt: at })
  })
}

export function updateExercise(db: GymmyDb, id: string, values: ExerciseValues, now = new Date()): Promise<void> {
  return edit(db, now, async (updatedAt) => {
    await find(db.exercises.get(id))
    await db.exercises.update(id, { ...(await checkCatalog(db, values, id)), updatedAt })
  })
}

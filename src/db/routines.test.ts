import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { setCompleted } from './complete-set'
import { addWarmup, setFailure } from '../domain/set-edits'
import {
  activateRoutine, addDay, addExerciseToDay, createExercise, createGym, createRoutine, deleteDay, deleteExercise, deleteRoutine, duplicateRoutine, getCatalog,
  getRoutine, getRoutines, hasHistory, moveDay, movePlanned, removePlanned, renameGym, renameRoutine, setRoutineGym, toggleSuperset, updateDay, updateExercise, updatePlanned,
} from './routines'
import { GymmyDb } from './schema'
import { seedIfEmpty } from './seed'
import { getToday } from './today'
import { addPending, getWeek } from './week'
import { changeSets, finishSession, getExercise, getOpenSession, setDeload } from './workouts'

const monday = new Date(2026, 11, 21, 18)
const after = (hours: number) => new Date(monday.getTime() + hours * 3_600_000)
const tuesday = after(24)
const SEED = 'seed-routine'
const HACK = 'seed-day-1-hack'
const RDL = 'seed-day-1-rdl'
const LEG_EXT = 'seed-day-1-legExt'
let db: GymmyDb

/** Confirma las primeras `count` series. */
const train = (id: string, at: Date, count = 99, weightKg = 50) =>
  changeSets(db, id, (sets) => sets.map((s, i) => ({ ...s, weightKg, reps: 10, completedAt: i < count ? at.toISOString() : null })), at)

const dayIds = async (id: string) => (await getRoutine(db, id))!.days.map((d) => d.id)
const exercisesOf = async (routineId: string, day = 0) => (await getRoutine(db, routineId))!.days[day]!.exercises
const plan = async (weekStart: string) => (await db.trainingWeeks.where({ weekStart }).first())!
const log = async () => JSON.stringify([await db.sessions.toArray(), await db.sessionExercises.toArray(), await db.sets.toArray()])

beforeEach(async () => {
  db = new GymmyDb(`test-${crypto.randomUUID()}`)
  await seedIfEmpty(db, monday)
})

describe('rutinas', () => {
  it('lista con días, gimnasio y cuál está activa', async () => {
    const id = await createRoutine(db, ' Full body ')
    expect(await getRoutines(db)).toEqual([
      { id: SEED, name: 'UL PPL', gymName: 'Mi gimnasio', days: ['Lower', 'Upper', 'Leg', 'Push', 'Pull'], isActive: true },
      { id, name: 'Full body', gymName: 'Mi gimnasio', days: [expect.any(String)], isActive: false },
    ])
    await renameRoutine(db, id, 'Cuerpo completo')
    expect((await getRoutine(db, id))?.routine.name).toBe('Cuerpo completo')
    await expect(renameRoutine(db, id, ' ')).rejects.toThrow('Falta el nombre')
  })

  it('no borra la activa', async () => {
    await expect(deleteRoutine(db, SEED)).rejects.toThrow('Es la rutina activa')
    expect(await getRoutine(db, SEED)).not.toBeNull()
  })

  it('no activa una rutina sin ejercicios ni deja vacía la activa', async () => {
    const id = await createRoutine(db, 'Nueva')
    await expect(activateRoutine(db, id)).rejects.toThrow('al menos un ejercicio')
    const [dayId] = await dayIds(id)
    const planned = await addExerciseToDay(db, dayId!, 'seed-ex-hack')
    await activateRoutine(db, id)
    await expect(removePlanned(db, planned)).rejects.toThrow('al menos un ejercicio')
    await expect(deleteDay(db, dayId!)).rejects.toThrow('al menos un ejercicio')
    // El error deshizo todo.
    expect(await exercisesOf(id)).toHaveLength(1)
  })

  it('la rutina inicial se edita y se borra sin que reviva', async () => {
    const copy = await duplicateRoutine(db, SEED)
    await activateRoutine(db, copy)
    await deleteRoutine(db, SEED)
    await seedIfEmpty(db)
    expect((await getRoutines(db)).map((r) => r.id)).toEqual([copy])
    expect(await getRoutine(db, SEED)).toBeNull()
    // Borrado lógico, también en días y ejercicios.
    expect((await db.routines.get(SEED))?.deletedAt).not.toBeNull()
    expect((await db.routineDays.get('seed-day-1'))?.deletedAt).not.toBeNull()
    expect((await db.routineExercises.get(HACK))?.deletedAt).not.toBeNull()
  })

  it('un día o ejercicio inicial borrado tampoco revive', async () => {
    await deleteDay(db, 'seed-day-2')
    await removePlanned(db, HACK)
    await seedIfEmpty(db)
    expect(await dayIds(SEED)).toEqual(['seed-day-1', 'seed-day-3', 'seed-day-4', 'seed-day-5'])
    expect((await exercisesOf(SEED)).map((e) => e.id)).not.toContain(HACK)
  })

  it('duplicar crea ids nuevos y conserva superseries, y el prellenado sigue por el caso 2', async () => {
    await train(HACK, monday, 99, 80)
    await finishSession(db, after(1))
    await toggleSuperset(db, HACK)
    const copy = await duplicateRoutine(db, SEED)
    const [source, copied] = [await getRoutine(db, SEED), await getRoutine(db, copy)]
    const ids = (r: typeof source) => r!.days.flatMap((d) => [d.id, ...d.exercises.map((e) => e.id)])
    expect(ids(copied).filter((id) => ids(source).includes(id))).toEqual([])
    expect(ids(copied)).toHaveLength(ids(source).length)

    await activateRoutine(db, copy)
    const [first, second, third] = copied!.days[0]!.exercises
    expect(first!.supersetGroup).not.toBeNull()
    expect(first!.supersetGroup).toBe(second!.supersetGroup)
    expect(first!.supersetGroup).not.toBe(source!.days[0]!.exercises[0]!.supersetGroup)
    expect(third!.supersetGroup).toBeNull()
    const state = await getExercise(db, first!.id)
    expect(state?.prefill.source).toBe('other_day')
    expect(state?.sets[0]?.weightKg).toBe(80)
  })
})

describe('días y ejercicios', () => {
  it('agrega, renombra, planea y reordena días', async () => {
    const id = await addDay(db, SEED, 'Brazos')
    await updateDay(db, id, { name: 'Brazos y core', plannedWeekday: 7 })
    await moveDay(db, id, -1)
    const days = (await getRoutine(db, SEED))!.days
    expect(days.map((d) => d.name)).toEqual(['Lower', 'Upper', 'Leg', 'Push', 'Brazos y core', 'Pull'])
    expect(days.map((d) => d.position)).toEqual([0, 1, 2, 3, 4, 5])
    expect(days[4]?.plannedWeekday).toBe(7)
    await expect(updateDay(db, id, { name: '', plannedWeekday: null })).rejects.toThrow('Falta el nombre')
  })

  it('RN-01: mover un ejercicio conserva el id y su prellenado', async () => {
    await train(HACK, monday, 99, 80)
    await finishSession(db, after(1))
    await movePlanned(db, HACK, 1, tuesday)
    const list = await exercisesOf(SEED)
    expect(list.slice(0, 2).map((e) => e.id)).toEqual([RDL, HACK])
    expect(list.map((e) => e.position)).toEqual(list.map((_, i) => i))
    expect((await getExercise(db, HACK))?.prefill.source).toBe('same_day')
  })

  it('RF-08: quitar uno de una superserie de dos la disuelve', async () => {
    await toggleSuperset(db, HACK)
    await removePlanned(db, HACK)
    expect((await exercisesOf(SEED)).every((e) => e.supersetGroup === null)).toBe(true)
  })

  it('RF-08: mover no parte una superserie', async () => {
    await toggleSuperset(db, RDL)
    await movePlanned(db, HACK, 1)
    const list = await exercisesOf(SEED)
    expect(list.slice(0, 3).map((e) => e.id)).toEqual([RDL, LEG_EXT, HACK])
    expect(list[0]!.supersetGroup).toBe(list[1]!.supersetGroup)
  })

  it('valida y guarda la prescripción', async () => {
    const values = { sets: 4, repsMin: 5, repsMax: 8, restSeconds: 90, initialWeightKg: 42.5 }
    await updatePlanned(db, HACK, values)
    expect(await db.routineExercises.get(HACK)).toMatchObject(values)
    await expect(updatePlanned(db, HACK, { ...values, repsMin: 9 })).rejects.toThrow('mínimas')
    expect(await db.routineExercises.get(HACK)).toMatchObject(values)
  })
})

describe('al fallo en la rutina', () => {
  const values = { sets: 3, repsMin: 6, repsMax: 10, restSeconds: null, initialWeightKg: 100 }
  const marks = async () => (await getExercise(db, HACK))!.sets.map((s) => s.toFailure)
  const complete = async (...indexes: number[]) => { for (const i of indexes) await setCompleted(db, HACK, i, true, monday) }

  it('se ve en Hoy y, si nunca se usó, no se guarda nada', async () => {
    await updatePlanned(db, HACK, values, monday)
    expect(await db.routineExercises.get(HACK)).not.toHaveProperty('failureGoal')
    await updatePlanned(db, HACK, { ...values, failureGoal: 'last' }, monday)
    expect((await getToday(db, null, monday))?.day?.exercises[0]).toMatchObject({ failureGoal: 'last' })
    await updatePlanned(db, HACK, values, monday)
    expect(await db.routineExercises.get(HACK)).toMatchObject({ failureGoal: null })
  })

  it('al confirmar marca lo planeado', async () => {
    await updatePlanned(db, HACK, { ...values, failureGoal: 'last' }, monday)
    await complete(0, 1, 2)
    expect(await marks()).toEqual([undefined, undefined, true])
  })

  it('sacar la marca vale solo por hoy y no vuelve al corregir la serie', async () => {
    await updatePlanned(db, HACK, { ...values, failureGoal: 'all' }, monday)
    await complete(0, 1, 2)
    await changeSets(db, HACK, (sets) => setFailure(sets, 2, false), monday)
    await setCompleted(db, HACK, 2, false, monday)
    await complete(2)
    expect(await marks()).toEqual([true, true, false])
    expect(await db.routineExercises.get(HACK)).toMatchObject({ failureGoal: 'all' })
  })

  it('en una semana de descarga no marca nada', async () => {
    await updatePlanned(db, HACK, { ...values, failureGoal: 'all' }, monday)
    await setDeload(db, true, monday)
    await complete(0, 1, 2)
    expect(await marks()).toEqual([undefined, undefined, undefined])
  })

  it('una serie agregada en pleno entrenamiento no copia la marca de la anterior', async () => {
    await updatePlanned(db, HACK, { ...values, failureGoal: 'last' }, monday)
    await complete(0, 1, 2)
    await updatePlanned(db, HACK, { ...values, sets: 4, failureGoal: 'last' }, monday)
    expect(await marks()).toEqual([undefined, undefined, true, undefined])
  })
})

describe('aproximación en la rutina', () => {
  const values = { sets: 3, repsMin: 6, repsMax: 10, restSeconds: null, initialWeightKg: 100 }
  const kilos = async () => (await getExercise(db, HACK))!.sets.map((s) => s.weightKg)

  it('aparece sola, no cuenta como serie y vuelve la semana siguiente con el peso nuevo', async () => {
    await updatePlanned(db, HACK, { ...values, warmupSets: 1 }, monday)
    expect(await kilos()).toEqual([75, 100, 100, 100])
    await setCompleted(db, HACK, 0, true, monday)
    expect((await getOpenSession(db))?.restEndsAt).toBe(new Date(monday.getTime() + 90_000).toISOString())
    expect((await getToday(db, null, monday))?.day?.exercises[0]?.done).toBe(0)
    await changeSets(db, HACK, (sets) => sets.map((s) => ({ ...s, weightKg: s.type === 'warmup' ? 75 : 120, completedAt: monday.toISOString() })), monday)
    await finishSession(db, after(1))
    expect(await kilos()).toEqual([90, 120, 120, 120])
  })

  it('cambiarla en pleno entrenamiento la ajusta, si el ejercicio no empezó', async () => {
    await train(HACK, monday, 0)
    await updatePlanned(db, HACK, { ...values, warmupSets: 2 }, monday)
    expect(await kilos()).toEqual([25, 37.5, 50, 50, 50])
    await setCompleted(db, HACK, 0, true, monday)
    await updatePlanned(db, HACK, values, monday)
    expect(await kilos()).toEqual([25, 37.5, 50, 50, 50])
    expect(await db.routineExercises.get(HACK)).toMatchObject({ warmupSets: null })
  })

  it('cambiar otra cosa no saca la que se agregó con el botón', async () => {
    await changeSets(db, HACK, (sets) => addWarmup(sets.map((s) => ({ ...s, weightKg: 100 })), 5), monday)
    await updatePlanned(db, HACK, { ...values, repsMax: 12 }, monday)
    expect(await kilos()).toEqual([75, 100, 100, 100])
  })
})

describe('reps por serie', () => {
  const values = { sets: 4, repsMin: 6, repsMax: 10, repsBySet: [12, 11, 11, 10], restSeconds: null, initialWeightKg: null }
  const saved = () => db.routineExercises.get(HACK)

  it('se guardan y el rango sale de ellas', async () => {
    await updatePlanned(db, HACK, values, monday)
    expect(await saved()).toMatchObject({ sets: 4, repsMin: 10, repsMax: 12, repsBySet: [12, 11, 11, 10] })
    expect((await getToday(db, null, monday))?.day?.exercises[0]).toMatchObject({ repsBySet: [12, 11, 11, 10] })
  })

  it('recorta las que sobran y pide las que faltan', async () => {
    await updatePlanned(db, HACK, { ...values, sets: 2 }, monday)
    expect(await saved()).toMatchObject({ sets: 2, repsBySet: [12, 11] })
    await expect(updatePlanned(db, HACK, { ...values, repsBySet: [12, null, 11, 10] }, monday)).rejects.toThrow('cada serie')
  })

  it('al volver al rango se limpian; si nunca se usaron, no se guarda nada', async () => {
    await updatePlanned(db, HACK, { ...values, repsBySet: null }, monday)
    expect(await saved()).not.toHaveProperty('repsBySet')
    await updatePlanned(db, HACK, values, monday)
    await updatePlanned(db, HACK, { ...values, repsBySet: null }, monday)
    expect(await saved()).toMatchObject({ repsMin: 6, repsMax: 10, repsBySet: null })
  })

  it('el entrenamiento abierto no recibe un campo que no tiene', async () => {
    await train(HACK, monday, 0)
    await updatePlanned(db, HACK, values, monday)
    const row = await db.sessionExercises.toCollection().first()
    expect(row).toMatchObject({ sets: 4, repsMin: 10, repsMax: 12 })
    expect(row).not.toHaveProperty('repsBySet')
  })
})

describe('RN-12 y el plan de la semana', () => {
  it('ninguna edición cambia lo ya entrenado', async () => {
    await train(HACK, monday)
    await finishSession(db, after(1))
    const before = await log()

    await updatePlanned(db, HACK, { sets: 5, repsMin: 1, repsMax: 3, restSeconds: 60, initialWeightKg: 1 }, tuesday)
    await updateDay(db, 'seed-day-1', { name: 'Otro', plannedWeekday: null }, tuesday)
    await setRoutineGym(db, SEED, await createGym(db, 'Otro gimnasio', tuesday), tuesday)
    await movePlanned(db, HACK, 1, tuesday)
    await toggleSuperset(db, HACK, tuesday)
    await removePlanned(db, HACK, tuesday)
    await deleteDay(db, 'seed-day-1', tuesday)
    await activateRoutine(db, await duplicateRoutine(db, SEED, tuesday), tuesday)
    await deleteRoutine(db, SEED, tuesday)
    expect(await log()).toBe(before)
  })

  it('la semana en curso acompaña los cambios y las anteriores quedan fijas', async () => {
    await train(HACK, monday)
    await finishSession(db, after(1))
    const past = JSON.stringify(await plan('2026-12-21'))
    const nextWeek = after(7 * 24)
    await setDeload(db, true, nextWeek)

    await updatePlanned(db, HACK, { sets: 5, repsMin: 4, repsMax: 6, restSeconds: null, initialWeightKg: null }, nextWeek)
    await deleteDay(db, 'seed-day-2', nextWeek)
    const current = await plan('2026-12-28')
    expect(current.plan.map((d) => d.dayName)).toEqual(['Lower', 'Leg', 'Push', 'Pull'])
    expect(current.plan[0]?.exercises[0]).toEqual({ routineExerciseId: HACK, exerciseId: 'seed-ex-hack', sets: 5, repsMin: 4, repsMax: 6 })
    expect(current.isDeload).toBe(true)
    expect(JSON.stringify(await plan('2026-12-21'))).toBe(past)
  })

  it('no crea la semana si todavía no existe', async () => {
    await movePlanned(db, HACK, 1, monday)
    expect(await db.trainingWeeks.count()).toBe(0)
  })

  it('editar una rutina que no está activa no toca la semana', async () => {
    await setDeload(db, false, monday)
    const before = JSON.stringify(await plan('2026-12-21'))
    const copy = await duplicateRoutine(db, SEED, tuesday)
    await removePlanned(db, (await exercisesOf(copy))[0]!.id, tuesday)
    expect(JSON.stringify(await plan('2026-12-21'))).toBe(before)
  })

  it('activar otra a mitad de semana pasa el plan y conserva los entrenamientos', async () => {
    await train(HACK, monday)
    await finishSession(db, after(1))
    const copy = await duplicateRoutine(db, SEED, tuesday)
    await activateRoutine(db, copy, tuesday)
    const week = await plan('2026-12-21')
    expect(week.routineId).toBe(copy)
    expect(week.plan.map((d) => d.dayId)).toEqual(await dayIds(copy))
    expect(await db.trainingWeeks.count()).toBe(1)
    expect(await db.sessions.filter((s) => s.deletedAt === null).count()).toBe(1)
    expect((await getToday(db, null, tuesday))?.day?.name).toBe('Lower')
  })
})

describe('entrenamiento abierto', () => {
  const UPPER = 'seed-day-2-tRow'

  it('no deja sacar lo que tiene series hechas', async () => {
    await train(HACK, monday, 1)
    const before = await log()
    const copy = await duplicateRoutine(db, SEED, monday)
    await expect(removePlanned(db, HACK, monday)).rejects.toThrow('Finalizalo')
    await expect(deleteDay(db, 'seed-day-1', monday)).rejects.toThrow('Finalizalo')
    await expect(activateRoutine(db, copy, monday)).rejects.toThrow('Finalizalo')
    expect(await log()).toBe(before)
    expect(await getToday(db, null, monday)).toMatchObject({ inProgress: true, day: { id: 'seed-day-1' } })

    // Otro ejercicio y otro día se pueden sacar igual.
    await removePlanned(db, RDL, monday)
    await deleteDay(db, 'seed-day-2', monday)
    expect(await log()).toBe(before)

    await finishSession(db, after(1))
    await removePlanned(db, HACK, after(1))
    await activateRoutine(db, copy, after(1))
  })

  it('protege también un pendiente recuperado en otro día', async () => {
    await train(RDL, monday)
    await finishSession(db, after(1))
    await addPending(db, HACK, null, tuesday)
    await train(HACK, tuesday, 1)
    await expect(removePlanned(db, HACK, tuesday)).rejects.toThrow('Finalizalo')
    await expect(deleteDay(db, 'seed-day-1', tuesday)).rejects.toThrow('Finalizalo')
  })

  it('sin series hechas, descarta lo que estaba a medio cargar', async () => {
    await train(HACK, monday, 0)
    await train(RDL, monday, 0)
    await removePlanned(db, HACK, monday)
    expect(await getOpenSession(db)).toBeDefined()
    await deleteDay(db, 'seed-day-1', monday)
    expect(await getOpenSession(db)).toBeUndefined()
    expect((await getToday(db, null, monday))?.day?.name).toBe('Upper')

    await train(UPPER, monday, 0)
    await activateRoutine(db, await duplicateRoutine(db, SEED, monday), monday)
    expect(await getOpenSession(db)).toBeUndefined()
  })

  it('cambiar la cantidad de series ajusta las que faltan', async () => {
    await train(HACK, monday, 2)
    const values = { repsMin: 6, repsMax: 10, restSeconds: 60, initialWeightKg: null }
    await updatePlanned(db, HACK, { ...values, sets: 4 }, monday)
    expect((await getExercise(db, HACK))?.sets.map((s) => s.completedAt !== null)).toEqual([true, true, false, false])
    expect(await db.sessionExercises.toCollection().first()).toMatchObject({ sets: 4, restSeconds: 60 })
    await updatePlanned(db, HACK, { ...values, sets: 1 }, monday)
    expect((await getExercise(db, HACK))?.sets.map((s) => s.completedAt !== null)).toEqual([true, true])
  })

  it('editar otro ejercicio no abre un entrenamiento', async () => {
    await updatePlanned(db, HACK, { sets: 4, repsMin: 6, repsMax: 10, restSeconds: null, initialWeightKg: null }, monday)
    expect(await db.sessions.count()).toBe(0)
  })

  it('acompaña el nombre del día y el gimnasio', async () => {
    await train(HACK, monday, 1)
    await updateDay(db, 'seed-day-1', { name: 'Piernas A', plannedWeekday: 1 }, monday)
    const gym = await createGym(db, 'De viaje', monday)
    await setRoutineGym(db, SEED, gym, monday)
    expect(await getOpenSession(db)).toMatchObject({ dayName: 'Piernas A', gymId: gym })
  })
})

describe('catálogo y gimnasios', () => {
  const values = {
    name: 'Sentadilla frontal', equipment: 'barbell', primaryMuscle: 'quads', secondaryMuscles: ['glutes'], isUnilateral: false,
    usesTwoDumbbells: false, weightStepKg: 5, defaultRestSeconds: 180, notes: '',
  } satisfies Parameters<typeof createExercise>[1]

  it('crea y edita sin repetir nombres', async () => {
    const id = await createExercise(db, values)
    await updateExercise(db, id, { ...values, notes: 'Barra alta' })
    expect((await getCatalog(db)).find((e) => e.id === id)).toMatchObject({ ...values, notes: 'Barra alta' })
    await expect(createExercise(db, { ...values, name: 'SENTADILLA frontal' })).rejects.toThrow('ese nombre')
  })

  it('sabe si un ejercicio tiene historial', async () => {
    expect(await hasHistory(db, 'seed-ex-hack')).toBe(false)
    await train(HACK, monday, 0)
    expect(await hasHistory(db, 'seed-ex-hack')).toBe(false)
    await train(HACK, monday, 1)
    expect(await hasHistory(db, 'seed-ex-hack')).toBe(true)
  })

  it('no borra un ejercicio que está en una rutina', async () => {
    const [{ exerciseId } = { exerciseId: '' }] = await exercisesOf(SEED)
    await expect(deleteExercise(db, exerciseId)).rejects.toThrow('Está en la rutina «UL PPL»')
    expect((await getCatalog(db)).some((e) => e.id === exerciseId)).toBe(true)
  })

  it('borrar un ejercicio conserva lo entrenado, y crearlo de nuevo lo recupera', async () => {
    const [{ exerciseId, exercise } = (() => { throw new Error() })()] = await exercisesOf(SEED)
    await train(HACK, monday)
    await finishSession(db, after(1))
    await removePlanned(db, HACK, tuesday)
    const before = await log()
    await deleteExercise(db, exerciseId, tuesday)
    expect((await getCatalog(db)).some((e) => e.id === exerciseId)).toBe(false)
    expect(await log()).toBe(before)
    expect(await hasHistory(db, exerciseId)).toBe(true)

    const { name, equipment, primaryMuscle, secondaryMuscles, isUnilateral, usesTwoDumbbells, weightStepKg, defaultRestSeconds, notes } = exercise
    const values = { name, equipment, primaryMuscle, secondaryMuscles, isUnilateral, usesTwoDumbbells, weightStepKg, defaultRestSeconds, notes }
    expect(await createExercise(db, { ...values, equipment: 'smith' }, after(48))).not.toBe(exerciseId)
    await deleteExercise(db, (await getCatalog(db)).find((e) => e.name === name)!.id, after(49))
    expect(await createExercise(db, values, after(50))).toBe(exerciseId)
    expect((await getCatalog(db)).find((e) => e.id === exerciseId)).toMatchObject({ name, deletedAt: null })
  })

  it('un ejercicio agregado aparece en la semana', async () => {
    const id = await addExerciseToDay(db, 'seed-day-2', await createExercise(db, values))
    expect((await getToday(db, 'seed-day-2', monday))?.day?.exercises.at(-1)).toMatchObject({ id, name: values.name })
    expect((await getWeek(db, monday))?.days[1]?.missing).toBe(8)
  })

  it('renombra un gimnasio sin repetirlo', async () => {
    await createGym(db, 'Centro')
    await expect(renameGym(db, 'seed-gym', 'centro')).rejects.toThrow('ese nombre')
    await renameGym(db, 'seed-gym', 'Barrio')
    expect((await getRoutines(db))[0]?.gymName).toBe('Barrio')
  })
})

describe('Hoy y Semana después de editar la rutina', () => {
  it('si el día elegido se borró, vuelve al que toca', async () => {
    const [first, second] = await dayIds(SEED)
    await deleteDay(db, second!, monday)
    expect((await getToday(db, second!, monday))?.day?.id).toBe(first)
  })

  it('sumar un pendiente con el día elegido borrado empieza el que toca', async () => {
    const [, second, third] = await dayIds(SEED)
    await train(HACK, monday)
    await finishSession(db, monday)
    await deleteDay(db, second!, tuesday)
    await addPending(db, RDL, second!, tuesday)
    expect((await getOpenSession(db))?.routineDayId).toBe(third)
  })

  it('un ejercicio quitado o de una rutina inactiva no se puede entrenar', async () => {
    await removePlanned(db, HACK, monday)
    expect(await getExercise(db, HACK)).toBeUndefined()
    await train(HACK, monday)
    expect(await getOpenSession(db)).toBeUndefined()

    const copy = await duplicateRoutine(db, SEED, monday)
    const [exercise] = await exercisesOf(copy)
    expect(await getExercise(db, exercise!.id)).toBeUndefined()
    await activateRoutine(db, copy, monday)
    expect(await getExercise(db, exercise!.id)).toBeDefined()
    expect(await getExercise(db, RDL)).toBeUndefined()
  })

  it('un día sin ejercicios nunca es el que toca', async () => {
    const empty = await addDay(db, SEED, 'Vacío', monday)
    for (let i = 0; i < 5; i++) await moveDay(db, empty, -1, monday)
    expect((await dayIds(SEED))[0]).toBe(empty)
    expect((await getToday(db, null, monday))?.day?.id).not.toBe(empty)
    expect((await getWeek(db, monday))?.days.some((d) => d.id === empty)).toBe(false)
  })
})

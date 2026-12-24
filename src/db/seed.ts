import { normalizeText } from '../domain/routine-edits'
import type { Equipment, Muscle } from '../domain/types'
import { alive, type Exercise, type GymmyDb, newRow, type RoutineDay, type RoutineExercise } from './schema'

export const SETTINGS_ID = 'settings'
export const SEED_ROUTINE_ID = 'seed-routine'

type Extra = Partial<Pick<Exercise, 'isUnilateral' | 'usesTwoDumbbells'>>
type Entry = [name: string, equipment: Equipment, primary: Muscle, secondary: Muscle[], restMinutes: number, extra?: Extra]

const CATALOG = {
  hack: ['Hack squat', 'machine', 'quads', ['glutes'], 3],
  rdl: ['Peso muerto rumano', 'barbell', 'hamstrings', ['glutes'], 3],
  legExt: ['Extensión de cuádriceps', 'machine', 'quads', [], 2.5],
  legCurl: ['Curl femoral camilla', 'machine', 'hamstrings', [], 2.5],
  adductor: ['Aductores máquina', 'machine', 'adductors', [], 2.5],
  calfHack: ['Gemelos en hack', 'machine', 'calves', [], 2.5],
  crunch: ['Crunch en polea', 'cable', 'abs', [], 2.5],
  inclineSmith: ['Press inclinado Smith', 'smith', 'chest', ['front_delts', 'triceps'], 3],
  neutralPull: ['Jalón neutro triángulo', 'cable', 'lats', ['biceps', 'upper_back'], 3],
  cableFly: ['Cruce de poleas bajo a alto', 'cable', 'chest', [], 2.5],
  tRow: ['Remo T pecho apoyado', 'machine', 'upper_back', ['lats', 'biceps'], 3],
  lateral: ['Vuelos laterales polea', 'cable', 'side_delts', [], 2.5],
  bayesian: ['Curl bayesiano polea', 'cable', 'biceps', [], 2.5],
  ohCable: ['Extensión tríceps sobre cabeza polea', 'cable', 'triceps', [], 2.5],
  legPress: ['Prensa', 'machine', 'quads', ['glutes'], 3],
  hipThrust: ['Hip thrust en polea', 'cable', 'glutes', ['hamstrings'], 3],
  bulgarian: ['Sentadilla búlgara Smith', 'smith', 'quads', ['glutes'], 3, { isUnilateral: true }],
  calfPress: ['Gemelos en prensa', 'machine', 'calves', [], 2.5],
  woodchop: ['Leñador en polea', 'cable', 'abs', [], 2.5, { isUnilateral: true }],
  dbPress: ['Press plano mancuernas', 'dumbbell', 'chest', ['front_delts', 'triceps'], 3, { usesTwoDumbbells: true }],
  shoulderPress: ['Press militar máquina', 'machine', 'front_delts', ['triceps'], 3],
  inclineDb: ['Press inclinado mancuernas', 'dumbbell', 'chest', ['front_delts', 'triceps'], 3, { usesTwoDumbbells: true }],
  pecDeck: ['Pec deck', 'machine', 'chest', [], 2.5],
  ohDb: ['Extensión tríceps sobre cabeza mancuerna', 'dumbbell', 'triceps', [], 2.5],
  pushdown: ['Pushdown con soga', 'cable', 'triceps', [], 2.5],
  widePull: ['Jalón al pecho abierto', 'cable', 'lats', ['biceps', 'upper_back'], 3],
  oneArmRow: ['Remo 1 brazo máquina', 'machine', 'lats', ['upper_back', 'biceps'], 3, { isUnilateral: true }],
  pullover: ['Pullover en polea soga', 'cable', 'lats', [], 2.5],
  kelso: ['Kelso en remo T', 'machine', 'upper_back', [], 2.5],
  reverseDeck: ['Pec deck invertido', 'machine', 'rear_delts', ['upper_back'], 2.5],
  shrug: ['Encogimientos', 'dumbbell', 'upper_back', [], 2.5, { usesTwoDumbbells: true }],
  preacher: ['Curl predicador máquina', 'machine', 'biceps', [], 2.5],
  hammer: ['Curl martillo', 'dumbbell', 'biceps', ['forearms'], 2.5, { usesTwoDumbbells: true }],
  // No están en la rutina inicial: solo amplían el catálogo.
  inclineBarbell: ['Press inclinado con barra', 'barbell', 'chest', ['front_delts', 'triceps'], 3],
  declineBarbell: ['Press declinado con barra', 'barbell', 'chest', ['triceps'], 3],
  dbFly: ['Aperturas con mancuernas', 'dumbbell', 'chest', [], 2.5, { usesTwoDumbbells: true }],
  dip: ['Fondos', 'bodyweight', 'chest', ['triceps', 'front_delts'], 3],
  pullUp: ['Dominadas pronas', 'bodyweight', 'lats', ['upper_back', 'biceps'], 3],
  chinUp: ['Dominadas supinas', 'bodyweight', 'lats', ['biceps'], 3],
  cableCross: ['Cruce de poleas', 'cable', 'chest', [], 2.5],
  bench: ['Press plano con barra', 'barbell', 'chest', ['front_delts', 'triceps'], 3],
  benchSmith: ['Press plano Smith', 'smith', 'chest', ['front_delts', 'triceps'], 3],
  chestPress: ['Press de pecho en máquina', 'machine', 'chest', ['front_delts', 'triceps'], 3],
  pushUp: ['Flexiones', 'bodyweight', 'chest', ['front_delts', 'triceps'], 2.5],
  deadlift: ['Peso muerto', 'barbell', 'glutes', ['hamstrings', 'upper_back'], 3],
  barbellRow: ['Remo con barra', 'barbell', 'upper_back', ['lats', 'biceps'], 3],
  dbRow: ['Remo con mancuerna', 'dumbbell', 'lats', ['upper_back', 'biceps'], 3, { isUnilateral: true }],
  seatedRow: ['Remo sentado en polea', 'cable', 'upper_back', ['lats', 'biceps'], 3],
  underhandPull: ['Jalón supino', 'cable', 'lats', ['biceps'], 3],
  hyperext: ['Hiperextensiones', 'bodyweight', 'glutes', ['hamstrings'], 2.5],
  barbellPress: ['Press militar con barra', 'barbell', 'front_delts', ['triceps'], 3],
  dbShoulder: ['Press de hombros con mancuernas', 'dumbbell', 'front_delts', ['triceps'], 3, { usesTwoDumbbells: true }],
  dbLateral: ['Vuelos laterales con mancuernas', 'dumbbell', 'side_delts', [], 2.5, { usesTwoDumbbells: true }],
  machineLateral: ['Vuelos laterales en máquina', 'machine', 'side_delts', [], 2.5],
  facePull: ['Face pull', 'cable', 'rear_delts', ['upper_back'], 2.5],
  rearFly: ['Vuelos posteriores con mancuernas', 'dumbbell', 'rear_delts', ['upper_back'], 2.5, { usesTwoDumbbells: true }],
  barbellCurl: ['Curl con barra', 'barbell', 'biceps', ['forearms'], 2.5],
  dbCurl: ['Curl con mancuernas', 'dumbbell', 'biceps', ['forearms'], 2.5, { usesTwoDumbbells: true }],
  inclineCurl: ['Curl inclinado con mancuernas', 'dumbbell', 'biceps', [], 2.5, { usesTwoDumbbells: true }],
  cableCurl: ['Curl en polea', 'cable', 'biceps', [], 2.5],
  concentration: ['Curl concentrado', 'dumbbell', 'biceps', [], 2.5, { isUnilateral: true }],
  frenchPress: ['Press francés', 'barbell', 'triceps', [], 2.5],
  barPushdown: ['Pushdown con barra', 'cable', 'triceps', [], 2.5],
  closeGrip: ['Press cerrado con barra', 'barbell', 'triceps', ['chest', 'front_delts'], 3],
  benchDip: ['Fondos en banco', 'bodyweight', 'triceps', ['front_delts'], 2.5],
  seatedCurl: ['Curl femoral sentado', 'machine', 'hamstrings', [], 2.5],
  smithSquat: ['Sentadilla Smith', 'smith', 'quads', ['glutes'], 3],
  bulgarianDb: ['Sentadilla búlgara con mancuernas', 'dumbbell', 'quads', ['glutes'], 3, { isUnilateral: true, usesTwoDumbbells: true }],
  lunge: ['Estocadas con mancuernas', 'dumbbell', 'quads', ['glutes'], 3, { isUnilateral: true, usesTwoDumbbells: true }],
  barHipThrust: ['Hip thrust con barra', 'barbell', 'glutes', ['hamstrings'], 3],
  abductor: ['Abductores máquina', 'machine', 'glutes', [], 2.5],
  kickback: ['Patada de glúteo en polea', 'cable', 'glutes', [], 2.5, { isUnilateral: true }],
  standingCalf: ['Gemelos de pie en máquina', 'machine', 'calves', [], 2.5],
  seatedCalf: ['Gemelos sentado en máquina', 'machine', 'calves', [], 2.5],
  legRaise: ['Elevación de piernas', 'bodyweight', 'abs', [], 2.5],
  abWheel: ['Rueda abdominal', 'bodyweight', 'abs', [], 2.5],
  squat: ['Sentadilla con barra', 'barbell', 'quads', ['glutes'], 3],
  ezCurl: ['Curl de bíceps con barra W', 'barbell', 'biceps', ['forearms'], 2.5],
} satisfies Record<string, Entry>

type Key = keyof typeof CATALOG
type Planned = [key: Key, sets: number, repsMin: number, repsMax: number]

const DAYS: [name: string, weekday: number, exercises: Planned[]][] = [
  ['Lower', 1, [['hack', 3, 6, 10], ['rdl', 3, 6, 10], ['legExt', 3, 10, 15], ['legCurl', 3, 10, 12], ['adductor', 2, 10, 15], ['calfHack', 4, 8, 12], ['crunch', 3, 10, 15]]],
  ['Upper', 2, [['inclineSmith', 3, 6, 10], ['neutralPull', 3, 8, 12], ['cableFly', 2, 10, 15], ['tRow', 3, 8, 12], ['lateral', 3, 12, 20], ['bayesian', 2, 10, 15], ['ohCable', 2, 10, 15]]],
  ['Pierna', 4, [['legCurl', 3, 8, 12], ['legPress', 3, 8, 12], ['hipThrust', 3, 8, 12], ['bulgarian', 2, 8, 12], ['legExt', 2, 12, 15], ['calfPress', 4, 10, 15], ['crunch', 2, 10, 15], ['woodchop', 2, 10, 12]]],
  ['Empuje', 5, [['dbPress', 3, 6, 10], ['shoulderPress', 3, 6, 10], ['inclineDb', 2, 8, 12], ['pecDeck', 3, 10, 15], ['lateral', 3, 12, 20], ['ohDb', 3, 10, 12], ['pushdown', 2, 10, 15]]],
  ['Tirón', 6, [['widePull', 3, 6, 10], ['oneArmRow', 3, 8, 12], ['pullover', 2, 10, 15], ['kelso', 2, 10, 12], ['reverseDeck', 3, 12, 20], ['shrug', 2, 10, 15], ['preacher', 3, 8, 12], ['hammer', 2, 10, 12], ['crunch', 3, 10, 15]]],
]

const catalogRows = (now: Date): Exercise[] => (Object.entries(CATALOG) as [Key, Entry][]).map(
  ([key, [name, equipment, primaryMuscle, secondaryMuscles, restMinutes, extra]]) => ({
    ...newRow(now, `seed-ex-${key}`),
    name, equipment, primaryMuscle, secondaryMuscles,
    isUnilateral: false, usesTwoDumbbells: false, ...extra,
    weightStepKg: 2.5, defaultRestSeconds: restMinutes * 60, notes: '',
  }),
)

/** Nombre anterior de los que cambiaron. El id es el mismo, así que conservan su historial. */
const OLD_NAMES: Partial<Record<Key, string>> = { cableFly: 'Cruce de poleas', pullUp: 'Dominadas', rearFly: 'Pájaros con mancuernas' }
/** Después de esta fecha, un nombre viejo es porque alguien lo eligió. */
const RENAME_UNTIL = '2027-01-15T00:00:00.000Z'

/**
 * No alcanza con hacerlo una vez, al actualizar: si se reinstala la app, la nube
 * puede traer el nombre viejo.
 */
async function renameOld(db: GymmyDb): Promise<void> {
  for (const [key, oldName] of Object.entries(OLD_NAMES) as [Key, string][]) {
    const exercise = await db.exercises.get(`seed-ex-${key}`)
    if (exercise?.name !== oldName || exercise.updatedAt >= RENAME_UNTIL) continue
    const [name] = CATALOG[key]
    const taken = await db.exercises.filter((e) => alive(e) && normalizeText(e.name) === normalizeText(name)).count()
    if (taken > 0) continue
    // Un milisegundo: los dos dispositivos llegan a la misma versión (ver `schema.ts`).
    await db.exercises.update(exercise.id, { name, updatedAt: new Date(Date.parse(exercise.updatedAt) + 1).toISOString() })
  }
}

/**
 * Suma los ejercicios que trae una versión nueva de la app. Los borrados siguen
 * guardados con su fecha de borrado, así que no vuelven. Si ya creaste uno con
 * el mismo nombre, queda el tuyo.
 */
export async function addNewExercises(db: GymmyDb, now = new Date()): Promise<void> {
  await db.transaction('rw', db.exercises, async () => {
    // Primero: el nombre que se libera lo usa uno de los nuevos.
    await renameOld(db)
    const existing = await db.exercises.toArray()
    const ids = new Set(existing.map((e) => e.id))
    const names = new Set(existing.filter(alive).map((e) => normalizeText(e.name)))
    await db.exercises.bulkAdd(catalogRows(now).filter((e) => !ids.has(e.id) && !names.has(normalizeText(e.name))))
  })
}

/**
 * Carga la rutina inicial la primera vez. Los ids son fijos para que el iPhone
 * y la Mac no dupliquen el catálogo cuando exista la sincronización.
 */
export async function seedIfEmpty(db: GymmyDb, now = new Date()): Promise<void> {
  await db.transaction('rw', [db.settings, db.gyms, db.exercises, db.routines, db.routineDays, db.routineExercises], async () => {
    if (await db.settings.get(SETTINGS_ID)) return

    const exercises = catalogRows(now)
    const days: RoutineDay[] = DAYS.map(([name, plannedWeekday], i) => ({
      ...newRow(now, `seed-day-${i + 1}`), routineId: SEED_ROUTINE_ID, name, position: i, plannedWeekday,
    }))
    const planned: RoutineExercise[] = DAYS.flatMap(([, , list], d) =>
      list.map(([key, sets, repsMin, repsMax], i) => ({
        ...newRow(now, `seed-day-${d + 1}-${key}`),
        routineDayId: `seed-day-${d + 1}`, exerciseId: `seed-ex-${key}`, position: i,
        sets, repsMin, repsMax, restSeconds: null, initialWeightKg: null, supersetGroup: null,
      })),
    )

    await db.gyms.add({ ...newRow(now, 'seed-gym'), name: 'Mi gimnasio' })
    await db.exercises.bulkAdd(exercises)
    await db.routines.add({ ...newRow(now, SEED_ROUTINE_ID), name: 'UL PPL', gymId: 'seed-gym' })
    await db.routineDays.bulkAdd(days)
    await db.routineExercises.bulkAdd(planned)
    await db.settings.add({ ...newRow(now, SETTINGS_ID), activeRoutineId: SEED_ROUTINE_ID, keepScreenOn: false })
  })
}

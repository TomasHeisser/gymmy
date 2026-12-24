import Dexie, { type EntityTable } from 'dexie'
import type { Equipment, FailureGoal, Muscle, SetType, WarmupSets } from '../domain/types'

/** Campos comunes que necesita la sincronización (ADR 0003). */
export interface Base {
  id: string
  createdAt: string
  updatedAt: string
  /** Borrado lógico: el borrado también tiene que llegar al otro dispositivo. */
  deletedAt: string | null
}

export interface Gym extends Base {
  name: string
}

export interface Exercise extends Base {
  name: string
  equipment: Equipment
  primaryMuscle: Muscle
  secondaryMuscles: Muscle[]
  isUnilateral: boolean
  usesTwoDumbbells: boolean
  weightStepKg: number
  defaultRestSeconds: number
  notes: string
}

export interface Routine extends Base {
  name: string
  gymId: string
}

export interface RoutineDay extends Base {
  routineId: string
  name: string
  position: number
  plannedWeekday: number | null
}

export interface RoutineExercise extends Base {
  routineDayId: string
  exerciseId: string
  position: number
  sets: number
  repsMin: number
  repsMax: number
  /**
   * Opcional: las filas viejas no lo tienen y no hace falta migrarlas. Con valor,
   * `sets`, `repsMin` y `repsMax` salen de acá.
   */
  repsBySet?: number[] | null
  /** Opcional: sin valor, ninguna serie se planea hasta el fallo. */
  failureGoal?: FailureGoal | null
  /** Opcional: sin valor, no se planea ninguna aproximación. */
  warmupSets?: WarmupSets | null
  restSeconds: number | null
  initialWeightKg: number | null
  /** Mismo valor = misma superserie, dentro de un día. `null` si va solo. */
  supersetGroup: string | null
}

export interface TrainingWeek extends Base {
  weekStart: string
  routineId: string
  isDeload: boolean
  /** Opcional: las semanas viejas no lo tienen y no hace falta migrarlas. */
  isPaused?: boolean
  plan: { dayId: string; dayName: string; exercises: PlanCopy[] }[]
}

export interface PlanCopy {
  routineExerciseId: string
  exerciseId: string
  sets: number
  repsMin: number
  repsMax: number
}

export interface Session extends Base {
  weekStart: string
  date: string
  gymId: string
  routineDayId: string
  dayName: string
  startedAt: string
  finishedAt: string | null
  isBadDay: boolean
  /** Horas de inicio y fin del descanso, no segundos restantes (ADR 0001). */
  restStartedAt: string | null
  restEndsAt: string | null
  notes: string
}

export interface SessionExercise extends Base {
  sessionId: string
  exerciseId: string
  routineExerciseId: string | null
  position: number
  sets: number
  repsMin: number
  repsMax: number
  restSeconds: number
}

export interface WorkoutSet extends Base {
  sessionExerciseId: string
  position: number
  type: SetType
  weightKg: number | null
  reps: number | null
  /** Opcional: las series viejas no lo tienen y no hace falta migrarlas. */
  toFailure?: boolean
  completedAt: string | null
}

export interface Settings extends Base {
  activeRoutineId: string
  keepScreenOn: boolean
}

export type Sex = 'male' | 'female'
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'high' | 'very_high'
export type Goal = 'bulk' | 'maintain' | 'cut'

/** Una sola fila, con id PROFILE_ID. */
export interface Profile extends Base {
  heightCm: number
  birthDate: string
  sex: Sex
  activityLevel: ActivityLevel
  goal: Goal
  /** Kcal por día que corrigen el gasto estimado. Opcional: los perfiles viejos no lo tienen. */
  calorieAdjustment?: number
}

export const PROFILE_ID = 'profile'

export interface BodyWeight extends Base {
  date: string
  weightKg: number
}

export interface BodyMeasurement extends Base {
  date: string
  type: string
  valueCm: number
}

export class GymmyDb extends Dexie {
  gyms!: EntityTable<Gym, 'id'>
  exercises!: EntityTable<Exercise, 'id'>
  routines!: EntityTable<Routine, 'id'>
  routineDays!: EntityTable<RoutineDay, 'id'>
  routineExercises!: EntityTable<RoutineExercise, 'id'>
  trainingWeeks!: EntityTable<TrainingWeek, 'id'>
  sessions!: EntityTable<Session, 'id'>
  sessionExercises!: EntityTable<SessionExercise, 'id'>
  sets!: EntityTable<WorkoutSet, 'id'>
  settings!: EntityTable<Settings, 'id'>
  profile!: EntityTable<Profile, 'id'>
  bodyWeights!: EntityTable<BodyWeight, 'id'>
  bodyMeasurements!: EntityTable<BodyMeasurement, 'id'>

  constructor(name = 'gymmy') {
    super(name)
    // Solo se declaran los índices, no todos los campos.
    // Para cambiar esto se agrega version(2); version(1) no se edita.
    this.version(1).stores({
      gyms: 'id',
      exercises: 'id',
      routines: 'id',
      routineDays: 'id, routineId',
      routineExercises: 'id, routineDayId',
      trainingWeeks: 'id, weekStart',
      sessions: 'id, weekStart, startedAt',
      sessionExercises: 'id, sessionId, exerciseId',
      sets: 'id, sessionExerciseId',
      settings: 'id',
    })
    this.version(2)
      .stores({ profile: 'id', bodyWeights: 'id, date', bodyMeasurements: 'id, date' })
      .upgrade((tx) => tx.table('routineExercises').toCollection().modify({ supersetGroup: null }))
    // El descanso de los músculos chicos pasó de 2:00 a 2:30.
    this.version(3).stores({}).upgrade((tx) =>
      tx.table<Exercise>('exercises').filter((e) => e.defaultRestSeconds === 120).modify((e) => {
        e.defaultRestSeconds = 150
        // Un milisegundo y no la hora actual: así los dos dispositivos llegan a la misma
        // versión, y no se pisa un cambio más nuevo hecho en el otro.
        e.updatedAt = new Date(Date.parse(e.updatedAt) + 1).toISOString()
      }))
  }
}

export const db = new GymmyDb()

export function newRow(now: Date, id: string = crypto.randomUUID()): Base {
  const at = now.toISOString()
  return { id, createdAt: at, updatedAt: at, deletedAt: null }
}

export const alive = (row: Base) => row.deletedAt === null
export const byPosition = (a: { position: number }, b: { position: number }) => a.position - b.position

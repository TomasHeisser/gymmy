/** Tipos del dominio. Ver docs/modelo-de-datos.md. */

export type Equipment = 'barbell' | 'dumbbell' | 'machine' | 'smith' | 'cable' | 'bodyweight'

export type Muscle =
  | 'chest'
  | 'lats'
  | 'upper_back'
  | 'front_delts'
  | 'side_delts'
  | 'rear_delts'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'adductors'
  | 'calves'
  | 'abs'

export type SetType = 'warmup' | 'working' | 'drop'

/** Qué series efectivas se planean hasta el fallo. */
export type FailureGoal = 'last' | 'all'

/** Cuántas series de aproximación se planean (RN-18). */
export type WarmupSets = 1 | 2

/** Peso y reps de una serie. `null` = todavía sin dato. */
export interface SetValues {
  type: SetType
  weightKg: number | null
  reps: number | null
  /** Se hizo hasta el fallo. Opcional: solo está si alguna vez se marcó. */
  toFailure?: boolean
}

export interface Prescription {
  sets: number
  repsMin: number
  repsMax: number
  /** Objetivo de cada serie, como 12-11-11-10. Sin esto, vale el rango para todas. */
  repsBySet?: number[] | null
}

/** Un ejercicio ya entrenado, con lo necesario para aplicar las reglas. */
export interface PastExercise {
  exerciseId: string
  routineExerciseId: string | null
  gymId: string
  startedAt: string
  /** Falso si fue un día malo o una semana de descarga. */
  isNormal: boolean
  /** Solo series confirmadas, en orden. */
  sets: SetValues[]
}

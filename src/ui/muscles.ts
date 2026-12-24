import type { Muscle } from '../domain/types'

/** En orden anatómico: las filas no cambian de lugar entre una semana y otra. */
export const MUSCLES: Record<Muscle, string> = {
  chest: 'Pecho',
  lats: 'Dorsales',
  upper_back: 'Espalda alta',
  front_delts: 'Deltoides anterior',
  side_delts: 'Deltoides lateral',
  rear_delts: 'Deltoides posterior',
  biceps: 'Bíceps',
  triceps: 'Tríceps',
  forearms: 'Antebrazo',
  quads: 'Cuádriceps',
  hamstrings: 'Isquios',
  glutes: 'Glúteos',
  adductors: 'Aductores',
  calves: 'Gemelos',
  abs: 'Abdominales',
}

/** Para elegir ejercicios: 15 músculos no entran en una fila de botones. */
export const MUSCLE_GROUPS = {
  chest: { label: 'Pecho', muscles: ['chest'] },
  back: { label: 'Espalda', muscles: ['lats', 'upper_back'] },
  shoulders: { label: 'Hombros', muscles: ['front_delts', 'side_delts', 'rear_delts'] },
  arms: { label: 'Brazos', muscles: ['biceps', 'triceps', 'forearms'] },
  legs: { label: 'Piernas', muscles: ['quads', 'hamstrings', 'glutes', 'adductors', 'calves'] },
  abs: { label: 'Abdomen', muscles: ['abs'] },
} satisfies Record<string, { label: string; muscles: Muscle[] }>

export type MuscleGroup = keyof typeof MUSCLE_GROUPS

/** «Hombros» para los tres deltoides. */
export const groupLabel = (muscle: Muscle) =>
  Object.values(MUSCLE_GROUPS).find((g) => (g.muscles as Muscle[]).includes(muscle))?.label ?? ''

export const isInGroup = (muscle: Muscle, group: MuscleGroup | null) =>
  group === null || (MUSCLE_GROUPS[group].muscles as Muscle[]).includes(muscle)

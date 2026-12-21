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

import type { Equipment, Muscle } from '../../domain/types'
import { formatWeekday } from '../../ui/format'

export const EQUIPMENT: Record<Equipment, string> = {
  barbell: 'Barra',
  dumbbell: 'Mancuernas',
  machine: 'Máquina',
  smith: 'Smith',
  cable: 'Polea',
  bodyweight: 'Peso corporal',
}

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

export const entries = <K extends string>(labels: Record<K, string>) => Object.entries(labels) as [K, string][]

/** 1 = lunes. El 1/1/2024 fue lunes. */
export const weekdayName = (weekday: number) => formatWeekday(new Date(2024, 0, weekday))

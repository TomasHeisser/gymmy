import type { Equipment } from '../../domain/types'
import { formatWeekday } from '../../ui/format'

export const EQUIPMENT: Record<Equipment, string> = {
  barbell: 'Barra',
  dumbbell: 'Mancuernas',
  machine: 'Máquina',
  smith: 'Smith',
  cable: 'Polea',
  bodyweight: 'Peso corporal',
}

export const entries = <K extends string>(labels: Record<K, string>) => Object.entries(labels) as [K, string][]

/** 1 = lunes. El 1/1/2024 fue lunes. */
export const weekdayName = (weekday: number) => formatWeekday(new Date(2024, 0, weekday))

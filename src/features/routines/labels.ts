import type { Equipment } from '../../domain/types'
import type { Exercise } from '../../db/schema'
import { formatWeekday } from '../../ui/format'
import { groupLabel, MUSCLES } from '../../ui/muscles'

export const EQUIPMENT: Record<Equipment, string> = {
  barbell: 'Barra',
  dumbbell: 'Mancuernas',
  machine: 'Máquina',
  smith: 'Smith',
  cable: 'Polea',
  bodyweight: 'Peso corporal',
}

/** Otros nombres con los que se busca el mismo ejercicio. */
const ALIASES: Record<string, string> = {
  'seed-ex-cableFly': 'aperturas en polea low high',
  'seed-ex-cableCross': 'aperturas en polea crossover',
  'seed-ex-lateral': 'elevaciones laterales',
  'seed-ex-pushdown': 'extensión de tríceps en polea',
  'seed-ex-rdl': 'rdl',
  'seed-ex-shrug': 'trapecio',
  'seed-ex-dip': 'paralelas',
  'seed-ex-pullUp': 'pull ups barra fija tradicional',
  'seed-ex-chinUp': 'chin ups barra fija',
  'seed-ex-ezCurl': 'bíceps barra z',
  'seed-ex-bench': 'press de banca bench press',
  'seed-ex-pushUp': 'lagartijas push ups',
  'seed-ex-deadlift': 'convencional deadlift',
  'seed-ex-underhandPull': 'agarre inverso',
  'seed-ex-hyperext': 'lumbares espalda baja',
  'seed-ex-barbellPress': 'press de hombros',
  'seed-ex-dbShoulder': 'press militar',
  'seed-ex-dbLateral': 'elevaciones laterales',
  'seed-ex-machineLateral': 'elevaciones laterales',
  'seed-ex-facePull': 'tirón a la cara',
  'seed-ex-rearFly': 'pájaros elevaciones posteriores',
  'seed-ex-frenchPress': 'rompecráneos extensión de tríceps acostado',
  'seed-ex-barPushdown': 'extensión de tríceps en polea',
  'seed-ex-lunge': 'zancadas',
  'seed-ex-kickback': 'extensión de cadera',
  'seed-ex-abWheel': 'ab wheel',
}

export const searchText = (e: Exercise) => `${e.name} ${ALIASES[e.id] ?? ''} ${EQUIPMENT[e.equipment]} ${MUSCLES[e.primaryMuscle]} ${groupLabel(e.primaryMuscle)}`

export const entries = <K extends string>(labels: Record<K, string>) => Object.entries(labels) as [K, string][]

/** 1 = lunes. El 1/1/2024 fue lunes. */
export const weekdayName = (weekday: number) => formatWeekday(new Date(2024, 0, weekday))

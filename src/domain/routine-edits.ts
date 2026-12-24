import { isGymSpecific } from './prefill'
import { toBlocks } from './supersets'
import type { Equipment, Muscle, Prescription, SetType } from './types'

/** Una edición que no se puede hacer, con un mensaje pensado para mostrar. */
export class EditError extends Error {}

export type Step = -1 | 1

/** Nulo mientras el campo está vacío en pantalla. */
export type Draft<T> = { [K in keyof T]: T[K] | null }

export type PrescriptionDraft = Draft<Omit<Prescription, 'repsBySet'>> & { repsBySet?: (number | null)[] | null }

/** Ajusta la lista a la cantidad de series. Las nuevas copian la última. */
export const resizeTargets = (targets: (number | null)[], sets: number) =>
  Array.from({ length: sets }, (_, i) => (i < targets.length ? targets[i]! : targets.at(-1) ?? null))

export interface ExerciseValues {
  name: string
  equipment: Equipment
  primaryMuscle: Muscle
  secondaryMuscles: Muscle[]
  isUnilateral: boolean
  usesTwoDumbbells: boolean
  weightStepKg: number | null
  defaultRestSeconds: number
  notes: string
}

export const MAX_SETS = 10
const MAX_REPS = 100

const isBetween = (value: number | null, min: number, max: number): value is number =>
  value !== null && Number.isInteger(value) && value >= min && value <= max

export function checkName(name: string): string {
  const clean = name.trim()
  if (clean === '') throw new EditError('Falta el nombre.')
  return clean
}

export function checkPrescription({ sets, repsMin, repsMax, repsBySet }: PrescriptionDraft): Prescription {
  if (!isBetween(sets, 1, MAX_SETS)) throw new EditError(`Las series van de 1 a ${MAX_SETS}.`)
  if (repsBySet) {
    const targets = repsBySet.slice(0, sets).flatMap((reps) => (isBetween(reps, 1, MAX_REPS) ? [reps] : []))
    if (targets.length !== sets) throw new EditError(`Completá las reps de cada serie, de 1 a ${MAX_REPS}.`)
    return { sets, repsMin: Math.min(...targets), repsMax: Math.max(...targets), repsBySet: targets }
  }
  if (!isBetween(repsMin, 1, MAX_REPS) || !isBetween(repsMax, 1, MAX_REPS)) throw new EditError(`Las reps van de 1 a ${MAX_REPS}.`)
  if (repsMin > repsMax) throw new EditError('Las reps mínimas no pueden superar a las máximas.')
  return { sets, repsMin, repsMax }
}

/** Limpia las combinaciones que no tienen sentido, además de validar. */
export function checkExercise(values: ExerciseValues) {
  const { weightStepKg } = values
  const name = checkName(values.name)
  if (weightStepKg === null || weightStepKg <= 0) throw new EditError('El incremento de peso tiene que ser mayor que 0.')
  return {
    ...values,
    name,
    weightStepKg,
    secondaryMuscles: values.secondaryMuscles.filter((m) => m !== values.primaryMuscle),
    usesTwoDumbbells: values.equipment === 'dumbbell' && values.usesTwoDumbbells,
    notes: values.notes.trim(),
  }
}

/** Sin tildes ni mayúsculas. */
export const normalizeText = (text: string) =>
  text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()

/** Verdadero si están todas las palabras buscadas, en cualquier orden. */
export function matchesSearch(text: string, query: string): boolean {
  const target = normalizeText(text)
  return normalizeText(query).split(/\s+/).every((word) => target.includes(word))
}

/** Copia de los días para `trainingWeeks.plan` (ADR 0005). */
export function toPlan(days: { id: string; name: string; exercises: (Prescription & { id: string; exerciseId: string })[] }[]) {
  return days.map((d) => ({
    dayId: d.id,
    dayName: d.name,
    exercises: d.exercises.map(({ id, exerciseId, sets, repsMin, repsMax }) => ({ routineExerciseId: id, exerciseId, sets, repsMin, repsMax })),
  }))
}

/** Intercambia con el vecino. En los extremos no cambia nada. */
export function moveItem<T>(items: T[], index: number, step: Step): T[] {
  const item = items[index]
  const other = items[index + step]
  if (item === undefined || other === undefined) return items
  return items.with(index, other).with(index + step, item)
}

interface Grouped {
  id: string
  supersetGroup: string | null
}

export const isLinked = (a: Grouped | undefined, b: Grouped | undefined): boolean =>
  a !== undefined && b !== undefined && a.supersetGroup !== null && a.supersetGroup === b.supersetGroup

/** Disuelve los grupos de uno solo y los pedazos de un grupo partido. */
export function tidyGroups<T extends Grouped>(items: T[]): T[] {
  const seen = new Set<string>()
  return toBlocks(items).flatMap((block) => {
    const group = block[0]!.supersetGroup
    if (group === null) return block
    if (block.length > 1 && !seen.has(group)) {
      seen.add(group)
      return block
    }
    return block.map((item) => ({ ...item, supersetGroup: null }))
  })
}

/**
 * Dentro de una superserie cambia el orden interno; desde sus extremos se mueve
 * la superserie entera. Un ejercicio suelto la saltea completa. Así nunca se parte.
 */
export function moveExercise<T extends Grouped>(items: T[], id: string, step: Step): T[] {
  const blocks = toBlocks(items)
  const at = blocks.findIndex((block) => block.some((item) => item.id === id))
  const block = blocks[at]
  if (!block) return items
  const inside = block.findIndex((item) => item.id === id)
  if (block[inside + step]) return blocks.with(at, moveItem(block, inside, step)).flat()
  return moveItem(blocks, at, step).flat()
}

/** RF-08: une o separa un ejercicio y el que le sigue. */
export function toggleLink<T extends Grouped>(items: T[], id: string, newGroup: string): T[] {
  const index = items.findIndex((item) => item.id === id)
  const a = items[index]
  const b = items[index + 1]
  if (!a || !b) return items
  if (isLinked(a, b)) {
    return tidyGroups(items.map((item, i) => (i > index && isLinked(a, item) ? { ...item, supersetGroup: newGroup } : item)))
  }
  const supersetGroup = a.supersetGroup ?? b.supersetGroup ?? newGroup
  return items.map((item) => (item === a || item === b || isLinked(a, item) || isLinked(b, item) ? { ...item, supersetGroup } : item))
}

interface OpenSet {
  id: string | null
  type: SetType
  completedAt: string | null
}

/**
 * Ajusta las series de un entrenamiento abierto a una cantidad nueva. Nunca saca
 * una serie hecha: si ya hay más que las planeadas, quedan.
 */
export function fitOpenSets<T extends OpenSet>(sets: T[], planned: number): T[] {
  // Cada efectiva va con los drops que la siguen.
  const blocks: T[][] = []
  for (const set of sets) {
    const block = blocks.at(-1)
    if (block && set.type === 'drop') block.push(set)
    else blocks.push([set])
  }
  const isWorking = (block: T[]) => block[0]!.type === 'working'
  let count = blocks.filter(isWorking).length
  for (let i = blocks.length - 1; i >= 0 && count > planned; i--) {
    if (!isWorking(blocks[i]!) || blocks[i]!.some((s) => s.completedAt !== null)) continue
    blocks.splice(i, 1)
    count--
  }
  const last = blocks.findLast(isWorking)?.[0]
  for (; last && count < planned; count++) blocks.push([{ ...last, id: null, completedAt: null, toFailure: undefined }])
  return blocks.flat()
}

export type HistoryEffect = 'gym' | 'equipment' | 'volume'

/**
 * Qué cambia en la lectura de lo ya entrenado al editar un ejercicio. Los
 * registros quedan igual, pero estos datos se calculan con el ejercicio actual.
 */
export function historyEffects(
  before: Pick<ExerciseValues, 'equipment' | 'isUnilateral' | 'usesTwoDumbbells'>,
  after: Pick<ExerciseValues, 'equipment' | 'isUnilateral' | 'usesTwoDumbbells'>,
): HistoryEffect[] {
  const twoDumbbells = (v: typeof before) => v.equipment === 'dumbbell' && v.usesTwoDumbbells
  const effects: HistoryEffect[] = []
  if (before.equipment !== after.equipment) effects.push('equipment')
  if (isGymSpecific(before.equipment) !== isGymSpecific(after.equipment)) effects.push('gym')
  if (before.isUnilateral !== after.isUnilateral || twoDumbbells(before) !== twoDumbbells(after)) effects.push('volume')
  return effects
}

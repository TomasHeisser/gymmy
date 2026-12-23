import type { SetValues } from './types'

interface EditableSet extends SetValues {
  id: string | null
  completedAt: string | null
}

const isOpenWorking = (s: EditableSet) => s.type === 'working' && s.completedAt === null

export const canConfirm = (s: SetValues) => s.weightKg !== null && s.reps !== null && s.reps > 0

/** Hora de la primera serie ya hecha después de esta. Si hay una, volver a confirmar esta es corregirla. */
export const laterDoneAt = (sets: Pick<EditableSet, 'completedAt'>[], index: number): string | null =>
  sets.slice(index + 1).find((s) => s.completedAt !== null)?.completedAt ?? null

/**
 * Confirma o desmarca. Al confirmar, completa las series vacías que siguen: la primera vez se escribe una sola.
 * Una corrección no puede quedar con una hora posterior a la serie que sigue.
 */
export function toggleSet<T extends EditableSet>(sets: T[], index: number, at: string): T[] {
  const target = sets[index]
  if (!target) return sets
  if (target.completedAt !== null) return sets.map((s, i) => (i === index ? { ...s, completedAt: null } : s))
  if (!canConfirm(target)) return sets
  return sets.map((s, i) => {
    if (i === index) return { ...s, completedAt: laterDoneAt(sets, index) ?? at }
    if (i > index && target.type === 'working' && isOpenWorking(s)) {
      return { ...s, weightKg: s.weightKg ?? target.weightKg, reps: s.reps ?? target.reps }
    }
    return s
  })
}

/** Una serie confirmada no puede quedar sin peso o sin reps: ese cambio se ignora. */
export function editSet<T extends EditableSet>(sets: T[], index: number, patch: Partial<Pick<SetValues, 'weightKg' | 'reps'>>): T[] {
  return sets.map((s, i) => {
    if (i !== index) return s
    const edited = { ...s, ...patch }
    return s.completedAt !== null && !canConfirm(edited) ? s : edited
  })
}

/** RN-04 con reps por serie: sube lo mismo en todas y conserva la diferencia de peso entre ellas. */
export function raiseEach<T extends EditableSet>(sets: T[], stepKg: number, targets: number[]): T[] {
  let nth = 0
  return shiftWeights(sets, stepKg).map((s) => {
    if (s.type !== 'working') return s
    const reps = targets[nth++] ?? s.reps
    return s.completedAt === null ? { ...s, reps } : s
  })
}

/** Suma o resta a las efectivas sin confirmar. Nunca baja de 0. */
export function shiftWeights<T extends EditableSet>(sets: T[], deltaKg: number): T[] {
  return sets.map((s) => (isOpenWorking(s) && s.weightKg !== null ? { ...s, weightKg: Math.max(0, s.weightKg + deltaKg) } : s))
}

/** RN-04: aplica la sugerencia; las reps vuelven al mínimo del rango. */
export function applySuggestion<T extends EditableSet>(sets: T[], weightKg: number, repsMin: number): T[] {
  return sets.map((s) => (isOpenWorking(s) ? { ...s, weightKg, reps: repsMin } : s))
}

const share = (weightKg: number | null, part: number, stepKg: number) =>
  weightKg === null ? null : Math.round((weightKg * part) / stepKg) * stepKg

const extra = (type: 'warmup' | 'drop', weightKg: number | null, reps: number | null) =>
  ({ id: null, type, weightKg, reps, completedAt: null })

/**
 * RN-18: agrega antes de las efectivas una serie al 50 % y otra al 80 %. Con poco
 * peso el redondeo las iguala entre sí o con la efectiva: ahí alcanza con la primera.
 */
export function addWarmup(sets: EditableSet[], stepKg: number): EditableSet[] {
  if (sets.some((s) => s.type === 'warmup')) return sets
  const weightKg = sets[0]?.weightKg ?? null
  const [light, heavy] = [share(weightKg, 0.5, stepKg), share(weightKg, 0.8, stepKg)]
  const isStep = weightKg === null || (heavy! > light! && heavy! < weightKg)
  return [extra('warmup', light, 8), ...(isStep ? [extra('warmup', heavy, 4)] : []), ...sets]
}

/** Agrega un drop después de la última serie hecha o, si no hay, al final. */
export function addDrop(sets: EditableSet[], stepKg: number): EditableSet[] {
  const lastDone = sets.findLastIndex((s) => s.completedAt !== null && s.type !== 'warmup')
  const after = lastDone === -1 ? sets.length - 1 : lastDone
  const base = sets[after]
  return sets.toSpliced(after + 1, 0, extra('drop', share(base?.weightKg ?? null, 0.5, stepKg), base?.reps ?? null))
}

/** Después de confirmar: hay descanso salvo que siga un drop, que va sin pausa. */
export function needsRest(sets: Pick<EditableSet, 'type' | 'completedAt'>[], index: number): boolean {
  const next = sets[index + 1]
  return !(next?.type === 'drop' && next.completedAt === null)
}

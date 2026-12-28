import type { FailureGoal, SetValues } from './types'

interface EditableSet extends SetValues {
  id: string | null
  completedAt: string | null
}

const isOpenWorking = (s: EditableSet) => s.type === 'working' && s.completedAt === null

export const canConfirm = (s: SetValues) => s.weightKg !== null && s.reps !== null && s.reps > 0

/** Dos toques seguidos en el mismo círculo son uno: el segundo no puede deshacer al primero. */
const REPEATED_TAP_MS = 500

export interface Tap {
  index: number
  at: number
}

export const isRepeatedTap = (last: Tap | null, tap: Tap): boolean =>
  last !== null && last.index === tap.index && tap.at - last.at < REPEATED_TAP_MS

/** Hora de la primera serie ya hecha después de esta. Si hay una, volver a confirmar esta es corregirla. */
export const laterDoneAt = (sets: Pick<EditableSet, 'completedAt'>[], index: number): string | null =>
  sets.slice(index + 1).find((s) => s.completedAt !== null)?.completedAt ?? null

/**
 * Confirma o desmarca. Al confirmar, completa las series vacías que siguen: la primera vez se escribe una sola.
 * También las que están en 0, que es como arrancan los ejercicios con peso corporal.
 * Una corrección no puede quedar con una hora posterior a la serie que sigue.
 */
export function toggleSet<T extends EditableSet>(sets: T[], index: number, at: string, isFirstTime = false): T[] {
  const target = sets[index]
  if (!target) return sets
  if (target.completedAt !== null) return sets.map((s, i) => (i === index ? { ...s, completedAt: null } : s))
  if (!canConfirm(target)) return sets
  return sets.map((s, i) => {
    if (i === index) return { ...s, completedAt: laterDoneAt(sets, index) ?? at }
    if (i > index && target.type === 'working' && isOpenWorking(s)) {
      return { ...s, weightKg: (isFirstTime && s.weightKg === 0 ? null : s.weightKg) ?? target.weightKg, reps: s.reps ?? target.reps }
    }
    return s
  })
}

/** La que se puede marcar al fallo: la última hecha, sin contar aproximaciones. -1 si no hay. */
export const lastDoneIndex = (sets: Pick<EditableSet, 'type' | 'completedAt'>[]) =>
  sets.findLastIndex((s) => s.completedAt !== null && s.type !== 'warmup')

export const setFailure = <T extends EditableSet>(sets: T[], index: number, toFailure: boolean): T[] =>
  sets.map((s, i) => (i === index ? { ...s, toFailure } : s))

/** Si la rutina pide hacer esta serie hasta el fallo. «La última» cuenta solo las efectivas. */
export const isFailurePlanned = (sets: Pick<SetValues, 'type'>[], index: number, goal: FailureGoal | null | undefined): boolean =>
  sets[index]?.type === 'working' && (goal === 'all' || (goal === 'last' && index === sets.findLastIndex((s) => s.type === 'working')))

/** Al confirmarla, la serie planeada queda marcada. Si ya se dijo que no llegó, se respeta. */
export const applyFailureGoal = <T extends EditableSet>(sets: T[], index: number, goal: FailureGoal | null | undefined): T[] =>
  sets[index]?.completedAt != null && sets[index].toFailure === undefined && isFailurePlanned(sets, index, goal) ? setFailure(sets, index, true) : sets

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
  return sets.map((s) => {
    if (s.type !== 'working') return s
    const reps = targets[nth++] ?? s.reps
    return s.completedAt === null ? { ...s, weightKg: s.weightKg === null ? null : s.weightKg + stepKg, reps } : s
  })
}

/** Suma o resta a las efectivas sin confirmar. Nunca cruza el 0: el lastre no pasa a ser ayuda, ni al revés. */
export function shiftWeights<T extends EditableSet>(sets: T[], deltaKg: number, isAssisted = false): T[] {
  return sets.map((s) => {
    if (!isOpenWorking(s) || s.weightKg === null) return s
    // En una serie sin peso no hay signo: decide lo que esté elegido.
    const limit = s.weightKg < 0 || (s.weightKg === 0 && isAssisted) ? Math.min : Math.max
    return { ...s, weightKg: limit(0, s.weightKg + deltaKg) }
  })
}

/** Hay ayuda si alguna serie la tiene: puede haber otras sin nada. */
export const hasAssistance = (sets: Pick<SetValues, 'weightKg'>[]) => sets.some((s) => s.weightKg !== null && s.weightKg < 0)

/** Pasa de lastre a ayuda, o al revés, lo que falta confirmar. */
export function setAssistance<T extends EditableSet>(sets: T[], isAssisted: boolean): T[] {
  return sets.map((s) => {
    if (s.completedAt !== null || !s.weightKg) return s
    const size = Math.abs(s.weightKg)
    return { ...s, weightKg: isAssisted ? -size : size }
  })
}

/** RN-04: aplica la sugerencia; las reps vuelven al mínimo del rango. */
export function applySuggestion<T extends EditableSet>(sets: T[], weightKg: number, repsMin: number): T[] {
  return sets.map((s) => (isOpenWorking(s) ? { ...s, weightKg, reps: repsMin } : s))
}

/** Deshace la sugerencia: las efectivas sin confirmar vuelven al peso y las reps que traían. */
export function resetOpen<T extends EditableSet>(sets: T[], reference: SetValues[]): T[] {
  const original = reference.filter((s) => s.type === 'working')
  let nth = 0
  return sets.map((s) => {
    if (s.type !== 'working') return s
    const { weightKg, reps } = original[nth++] ?? s
    return s.completedAt === null ? { ...s, weightKg, reps } : s
  })
}

/** Una parte del peso. Con ayuda, más liviano es más ayuda: el 80 % de −20 es −24, no −16. */
const share = (weightKg: number | null, part: number, stepKg: number) =>
  weightKg === null ? null : Math.round((weightKg - Math.abs(weightKg) * (1 - part)) / stepKg) * stepKg || 0

const extra = (type: 'warmup' | 'drop', weightKg: number | null, reps: number | null): EditableSet =>
  ({ id: null, type, weightKg, reps, completedAt: null })

const LIGHT = { part: 0.5, reps: 8 }
const HEAVY = { part: 0.75, reps: 5 }

/** Siempre más liviana que la efectiva, salvo que no haya un escalón más abajo. */
function warmupWeight(weightKg: number | null, part: number, stepKg: number): number | null {
  const kilos = share(weightKg, part, stepKg)
  if (kilos === null || weightKg === null || kilos < weightKg) return kilos
  return weightKg < 0 || weightKg > stepKg ? weightKg - stepKg : weightKg
}

const baseWeight = (sets: SetValues[]) => sets.find((s) => s.type === 'working')?.weightKg ?? null

/**
 * RN-18: la aproximación que falta. Primero la pesada, que sirve sola; después la
 * liviana, que va antes. `null` si ya están las dos o si el redondeo las iguala.
 */
function missingWarmup(sets: SetValues[], stepKg: number): SetValues | null {
  const base = baseWeight(sets)
  const [first, ...others] = sets.filter((s) => s.type === 'warmup')
  if (!first) return { type: 'warmup', weightKg: warmupWeight(base, HEAVY.part, stepKg), reps: HEAVY.reps }
  const light = warmupWeight(base, LIGHT.part, stepKg)
  const isStep = light === null || first.weightKg === null || light < first.weightKg
  return others.length === 0 && isStep ? { type: 'warmup', weightKg: light, reps: LIGHT.reps } : null
}

/** Reemplaza las aproximaciones por las que pide la rutina, con el peso de hoy. */
export function planWarmups<T extends SetValues>(sets: T[], count: number, stepKg: number): (T | SetValues)[] {
  let result: (T | SetValues)[] = sets.filter((s) => s.type !== 'warmup')
  for (let i = 0; i < count; i++) {
    const next = missingWarmup(result, stepKg)
    if (next) result = [next, ...result]
  }
  return result
}

/** La que agregaría el botón. Con el ejercicio empezado ya no tiene sentido. */
export function nextWarmup(sets: EditableSet[], stepKg: number): EditableSet | null {
  const next = sets.some((s) => s.completedAt !== null) ? null : missingWarmup(sets, stepKg)
  return next && { ...next, id: null, completedAt: null }
}

/** Si cambió el peso de la primera efectiva, ajusta las aproximaciones. Las corregidas a mano y las hechas no se tocan. */
export function followWarmups<T extends EditableSet>(before: T[], after: T[], stepKg: number): T[] {
  const [from, to] = [baseWeight(before), baseWeight(after)]
  if (from === to || before.length !== after.length) return after
  const lastWarmup = after.findLastIndex((s) => s.type === 'warmup')
  return after.map((set, i) => {
    if (set.type !== 'warmup' || set.completedAt !== null) return set
    // Sin peso, o con muy poco, las dos valen lo mismo: ahí decide el lugar.
    const parts = i === lastWarmup ? [HEAVY.part, LIGHT.part] : [LIGHT.part, HEAVY.part]
    const part = parts.find((p) => warmupWeight(from, p, stepKg) === before[i]?.weightKg)
    return part === undefined ? set : { ...set, weightKg: warmupWeight(to, part, stepKg) }
  })
}

export function addWarmup(sets: EditableSet[], stepKg: number): EditableSet[] {
  const next = nextWarmup(sets, stepKg)
  return next ? [next, ...sets] : sets
}

/** Agrega un drop después de la última serie hecha o, si no hay, al final. */
export function addDrop(sets: EditableSet[], stepKg: number): EditableSet[] {
  const lastDone = lastDoneIndex(sets)
  const after = lastDone === -1 ? sets.length - 1 : lastDone
  const base = sets[after]
  return sets.toSpliced(after + 1, 0, extra('drop', share(base?.weightKg ?? null, 0.5, stepKg), base?.reps ?? null))
}

/** Después de confirmar: hay descanso salvo que siga un drop, que va sin pausa. */
export function needsRest(sets: Pick<EditableSet, 'type' | 'completedAt'>[], index: number): boolean {
  const next = sets[index + 1]
  return !(next?.type === 'drop' && next.completedAt === null)
}

/** RN-18: una aproximación no cansa como una efectiva. */
export const WARMUP_REST_SECONDS = 90

/** Segundos de descanso después de confirmar una serie, sin contar superseries. */
export function restAfter(sets: Pick<EditableSet, 'type' | 'completedAt'>[], index: number, restSeconds: number): number {
  if (!needsRest(sets, index)) return 0
  return sets[index]?.type === 'warmup' ? Math.min(WARMUP_REST_SECONDS, restSeconds) : restSeconds
}

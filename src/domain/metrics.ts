import { doneExercises } from './completion'
import { isGymSpecific } from './prefill'
import type { Equipment, Muscle, SetValues } from './types'
import { localDate } from './week'

/** Métricas de progreso (RF-40 a RF-45). Entran hechos, sale un resumen; no se guarda nada. */

export interface MetricExercise {
  id: string
  name: string
  equipment: Equipment
  primaryMuscle: Muscle
  secondaryMuscles: Muscle[]
  isUnilateral: boolean
  usesTwoDumbbells: boolean
}

export interface DoneExercise {
  exerciseId: string
  routineExerciseId: string | null
  /** Solo series confirmadas, en orden. */
  sets: SetValues[]
}

/** Un entrenamiento con al menos una serie confirmada. */
export interface DoneWorkout {
  id: string
  date: string
  weekStart: string
  startedAt: string
  gymId: string
  routineDayId: string
  isFinished: boolean
  isBadDay: boolean
  isDeload: boolean
  exercises: DoneExercise[]
}

export interface PlanDay {
  dayId: string
  exercises: { routineExerciseId: string }[]
}

export interface WeekRecord {
  weekStart: string
  routineId: string
  isDeload: boolean
  isPaused?: boolean
  plan: PlanDay[]
}

export interface BodyWeightEntry {
  date: string
  weightKg: number
}

export interface MetricsInput {
  exercises: MetricExercise[]
  workouts: DoneWorkout[]
  weeks: WeekRecord[]
  bodyWeights: BodyWeightEntry[]
}

/** Con más reps, Epley se aleja de la realidad. */
export const RELIABLE_REPS = 12
/** Pasado este tiempo, un ejercicio deja de generar avisos. */
export const ACTIVE_DAYS = 28
/** RN-11. */
export const STALL_WORKOUTS = 3
/** Menos de tres puntos no son una tendencia. */
export const TREND_WORKOUTS = 3
/** Un cambio menor se muestra como estable: una rep más en una serie de 10 ya mueve un 2,5 %. */
const STEADY_PCT = 1

type Counted = SetValues & { weightKg: number; reps: number }

const isCounted = (set: SetValues): set is Counted => set.weightKg !== null && set.reps !== null && set.reps > 0
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
export const average = (values: number[]) => (values.length === 0 ? null : sum(values) / values.length)

function groupBy<T, K>(items: T[], keyOf: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>()
  for (const item of items) {
    const group = groups.get(keyOf(item))
    if (group) group.push(item)
    else groups.set(keyOf(item), [item])
  }
  return groups
}

/** Suma días a una fecha local, sin pasar por UTC. */
export function addDays(date: string, days: number): string {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number)
  return localDate(new Date(year, month - 1, day + days))
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
}

/** 1RM estimado, a dos decimales para que 100 × 6 y 90 × 10 empaten exactamente en 120. */
export const epley = (weightKg: number, reps: number) => Math.round(weightKg * (1 + reps / 30) * 100) / 100

/** Último peso corporal registrado hasta esa fecha. `entries` va ordenado por fecha. */
export function bodyWeightOn(entries: BodyWeightEntry[], date: string): number | null {
  return entries.findLast((e) => e.date <= date)?.weightKg ?? null
}

type LoadTraits = Pick<MetricExercise, 'equipment' | 'isUnilateral' | 'usesTwoDumbbells'>

/** Peso que se mueve: la ayuda resta. `null` si depende de un peso corporal que no se conoce. */
function loadOf(exercise: LoadTraits, weightKg: number, bodyWeightKg: number | null): number | null {
  if (exercise.equipment !== 'bodyweight') return weightKg
  return bodyWeightKg === null ? null : Math.max(0, bodyWeightKg + weightKg)
}

/**
 * RN-06. Sin peso corporal conocido suma solo el lastre: es un mínimo cierto,
 * no una estimación, y quien lo muestra tiene que avisar que es parcial.
 */
export function setVolume(exercise: LoadTraits, set: SetValues, bodyWeightKg: number | null): number {
  if (set.type === 'warmup' || !isCounted(set)) return 0
  const load = loadOf(exercise, set.weightKg, bodyWeightKg) ?? Math.max(0, set.weightKg)
  return load * set.reps * (exercise.usesTwoDumbbells ? 2 : 1) * (exercise.isUnilateral ? 2 : 1)
}

export type WorkoutStatus = 'normal' | 'bad_day' | 'deload'

/** `toFailure` solo se muestra: ningún cálculo la usa (RF-53). */
export interface LiftedSet {
  weightKg: number
  reps: number
  toFailure?: boolean
}

export interface TrackPoint {
  workoutId: string
  date: string
  weekStart: string
  status: WorkoutStatus
  /** Mejor serie efectiva: la de mayor 1RM estimado. */
  best: LiftedSet | null
  /** `null` si no hubo series efectivas o falta el peso corporal. */
  e1rm: number | null
  volumeKg: number
  isPartial: boolean
  working: LiftedSet[]
}

/** Historial comparable de un ejercicio: separado por gimnasio si el equipo lo exige (RN-02). */
export interface Track {
  key: string
  exercise: MetricExercise
  gymId: string | null
  points: TrackPoint[]
}

const byStart = (a: DoneWorkout, b: DoneWorkout) => a.startedAt.localeCompare(b.startedAt)
const statusOf = (w: DoneWorkout): WorkoutStatus => (w.isDeload ? 'deload' : w.isBadDay ? 'bad_day' : 'normal')

/** Un entrenamiento abierto no entra: su mejor serie puede no haber llegado. */
export function buildTracks({ exercises, workouts, bodyWeights }: MetricsInput): Track[] {
  const catalog = new Map(exercises.map((e) => [e.id, e]))
  const tracks = new Map<string, Track>()
  for (const workout of workouts.filter((w) => w.isFinished).sort(byStart)) {
    const bodyWeightKg = bodyWeightOn(bodyWeights, workout.date)
    // Un ejercicio recuperado puede repetirse en el mismo entrenamiento: es un solo punto.
    const setsByExercise = new Map<string, SetValues[]>()
    for (const { exerciseId, sets } of workout.exercises) {
      setsByExercise.set(exerciseId, [...(setsByExercise.get(exerciseId) ?? []), ...sets])
    }
    for (const [exerciseId, sets] of setsByExercise) {
      const exercise = catalog.get(exerciseId)
      const counted = sets.filter(isCounted).filter((s) => s.type !== 'warmup')
      if (!exercise || counted.length === 0) continue
      const gymId = isGymSpecific(exercise.equipment) ? workout.gymId : null
      const key = `${exerciseId}|${gymId ?? ''}`
      const track = tracks.get(key) ?? { key, exercise, gymId, points: [] }
      tracks.set(key, track)
      track.points.push(toPoint(workout, exercise, counted, bodyWeightKg))
    }
  }
  return [...tracks.values()]
}

function toPoint(workout: DoneWorkout, exercise: MetricExercise, sets: Counted[], bodyWeightKg: number | null): TrackPoint {
  const working = sets.filter((s) => s.type === 'working').map(({ weightKg, reps, toFailure }): LiftedSet => ({ weightKg, reps, ...(toFailure && { toFailure }) }))
  const estimate = (s: LiftedSet) => {
    const load = loadOf(exercise, s.weightKg, bodyWeightKg)
    return load === null || load <= 0 ? null : epley(load, s.reps)
  }
  const best = working.toSorted((a, b) => (estimate(b) ?? 0) - (estimate(a) ?? 0) || b.weightKg - a.weightKg || b.reps - a.reps)[0] ?? null
  return {
    workoutId: workout.id, date: workout.date, weekStart: workout.weekStart, status: statusOf(workout),
    best, e1rm: best && estimate(best),
    volumeKg: sum(sets.map((s) => setVolume(exercise, s, bodyWeightKg))),
    isPartial: exercise.equipment === 'bodyweight' && bodyWeightKg === null,
    working,
  }
}

export function isActive(track: Track, today: string): boolean {
  const last = track.points.at(-1)
  return last !== undefined && daysBetween(last.date, today) <= ACTIVE_DAYS
}

type RatedPoint = TrackPoint & { e1rm: number }

/** Los únicos puntos que hablan de progreso: normales y con 1RM estimado. */
export const ratedPoints = (points: TrackPoint[]) =>
  points.filter((p): p is RatedPoint => p.status === 'normal' && p.e1rm !== null)

export interface Stall {
  isStalled: boolean
  /** Entrenamientos normales seguidos sin superar el mejor anterior. */
  workoutsSinceBest: number
  bestE1rm: number | null
}

/** RN-11. Igualar el mejor no es superarlo. */
export function findStall(points: TrackPoint[]): Stall {
  let bestE1rm: number | null = null
  let workoutsSinceBest = 0
  for (const { e1rm } of ratedPoints(points)) {
    if (bestE1rm === null || e1rm > bestE1rm) {
      bestE1rm = e1rm
      workoutsSinceBest = 0
    } else workoutsSinceBest++
  }
  return { isStalled: workoutsSinceBest >= STALL_WORKOUTS, workoutsSinceBest, bestE1rm }
}

export type Trend =
  | { kind: 'insufficient'; missing: number }
  | { kind: 'up' | 'steady' | 'down'; changePct: number; workoutsPerSide: number }

/** Promedio de los últimos entrenamientos (hasta 3) contra los anteriores. */
export function findTrend(points: TrackPoint[]): Trend {
  const values = ratedPoints(points).slice(-6).map((p) => p.e1rm)
  if (values.length < TREND_WORKOUTS) return { kind: 'insufficient', missing: TREND_WORKOUTS - values.length }
  const side = Math.floor(values.length / 2)
  const changePct = percentChange(average(values.slice(0, side))!, average(values.slice(-side))!)
  const kind = changePct >= STEADY_PCT ? 'up' : changePct <= -STEADY_PCT ? 'down' : 'steady'
  return { kind, changePct, workoutsPerSide: side }
}

const percentChange = (from: number, to: number) => ((to - from) / from) * 100

export interface PersonalRecord extends LiftedSet {
  date: string
}

export interface PersonalRecords {
  weight: PersonalRecord | null
  e1rm: (PersonalRecord & { e1rm: number }) | null
  /** Más reps logradas con cada peso, del más pesado al más liviano. */
  repsByWeight: PersonalRecord[]
}

/** Solo entrenamientos normales. Ante un empate queda la primera vez que se logró. */
export function findRecords(points: TrackPoint[]): PersonalRecords {
  const byWeight = new Map<number, PersonalRecord>()
  let e1rm: PersonalRecords['e1rm'] = null
  for (const point of points) {
    if (point.status !== 'normal') continue
    for (const lifted of point.working) {
      if (lifted.reps > (byWeight.get(lifted.weightKg)?.reps ?? 0)) byWeight.set(lifted.weightKg, { ...lifted, date: point.date })
    }
    if (point.best && point.e1rm !== null && point.e1rm > (e1rm?.e1rm ?? 0)) e1rm = { ...point.best, e1rm: point.e1rm, date: point.date }
  }
  const repsByWeight = [...byWeight.values()].sort((a, b) => b.weightKg - a.weightKg)
  return { weight: repsByWeight[0] ?? null, e1rm, repsByWeight }
}

export interface MuscleLoad {
  /** RN-07: primario 1, secundario 0,5. */
  sets: number
  /** Solo del primario: así la suma de los músculos da el total. */
  volumeKg: number
}

export interface WeekMetrics {
  weekStart: string
  routineId: string | null
  isCurrent: boolean
  isDeload: boolean
  isPaused: boolean
  workouts: number
  /** Fechas con entrenamiento: dos el mismo día cuentan una vez. */
  trainedDays: number
  /** `null` si no hay un plan con el cual comparar. */
  adherence: { done: number; planned: number; isInferred: boolean } | null
  /** Ejercicios hechos contra los del plan. `null` igual que `adherence`. */
  exercises: { done: number; planned: number } | null
  volumeKg: number
  isPartial: boolean
  workingSets: number
  muscles: Map<Muscle, MuscleLoad>
}

/**
 * Una fila por semana, desde el primer registro hasta hoy, sin saltear las
 * vacías: omitirlas inflaría la adherencia. Si la semana vacía tiene registro
 * (por ejemplo, porque su entrenamiento se movió a otra), se mide con su plan;
 * si no dejó ninguno, con el de la última semana conocida.
 * La semana en curso usa `currentPlan`, porque su plan todavía puede cambiar.
 */
export function buildWeeks(input: MetricsInput, currentWeek: string, currentPlan: PlanDay[] | null): WeekMetrics[] {
  const records = new Map(input.weeks.map((w) => [w.weekStart, w]))
  const workoutsByWeek = groupBy(input.workouts, (w) => w.weekStart)
  const catalog = new Map(input.exercises.map((e) => [e.id, e]))
  const first = [...workoutsByWeek.keys(), ...records.keys()].sort()[0]
  if (!first) return []

  const result: WeekMetrics[] = []
  let known: WeekRecord | undefined
  for (let weekStart = first; weekStart <= currentWeek; weekStart = addDays(weekStart, 7)) {
    const record = records.get(weekStart)
    known = record ?? known
    const workouts = workoutsByWeek.get(weekStart) ?? []
    const isCurrent = weekStart === currentWeek
    // Con entrenamientos pero sin registro no se sabe qué se había planeado.
    const plan = (isCurrent && currentPlan) || record?.plan || (workouts.length === 0 ? known?.plan : undefined)
    result.push({
      weekStart, isCurrent, isDeload: record?.isDeload ?? false, isPaused: record?.isPaused ?? false,
      routineId: (record ?? (workouts.length === 0 ? known : undefined))?.routineId ?? null,
      workouts: workouts.length,
      trainedDays: new Set(workouts.map((w) => w.date)).size,
      adherence: plan ? { ...countDays(plan, workouts), isInferred: !record && !isCurrent } : null,
      exercises: plan ? countExercises(plan, workouts) : null,
      ...sumWeek(workouts, catalog, input.bodyWeights),
    })
  }
  return result
}

/**
 * RN-09: un día está hecho si se entrenó o si todos sus ejercicios se
 * recuperaron en otros. Repetir un día no suma, así nunca se pasa del 100 %.
 */
function countDays(plan: PlanDay[], workouts: DoneWorkout[]) {
  const trained = new Set(workouts.map((w) => w.routineDayId))
  const exercises = doneExercises(workouts)
  const days = plan.filter((d) => d.exercises.length > 0)
  const done = days.filter((d) => trained.has(d.dayId) || d.exercises.every((e) => exercises.has(e.routineExerciseId)))
  return { done: done.length, planned: days.length }
}

function countExercises(plan: PlanDay[], workouts: DoneWorkout[]) {
  const done = doneExercises(workouts)
  const planned = plan.flatMap((d) => d.exercises)
  return { done: planned.filter((e) => done.has(e.routineExerciseId)).length, planned: planned.length }
}

function sumWeek(workouts: DoneWorkout[], catalog: Map<string, MetricExercise>, bodyWeights: BodyWeightEntry[]) {
  const muscles = new Map<Muscle, MuscleLoad>()
  const add = (muscle: Muscle, sets: number, volumeKg: number) => {
    const load = muscles.get(muscle) ?? { sets: 0, volumeKg: 0 }
    muscles.set(muscle, { sets: load.sets + sets, volumeKg: load.volumeKg + volumeKg })
  }
  let volumeKg = 0
  let workingSets = 0
  let isPartial = false
  for (const workout of workouts) {
    const bodyWeightKg = bodyWeightOn(bodyWeights, workout.date)
    for (const { exerciseId, sets } of workout.exercises) {
      const exercise = catalog.get(exerciseId)
      if (!exercise) continue
      const volume = sum(sets.map((s) => setVolume(exercise, s, bodyWeightKg)))
      const working = sets.filter((s) => s.type === 'working' && isCounted(s)).length
      volumeKg += volume
      workingSets += working
      isPartial ||= exercise.equipment === 'bodyweight' && bodyWeightKg === null
      add(exercise.primaryMuscle, working, volume)
      for (const muscle of exercise.secondaryMuscles) add(muscle, working / 2, 0)
    }
  }
  return { volumeKg, workingSets, isPartial, muscles }
}

export interface Streak {
  /** Días entrenados desde la última semana que cortó la racha. */
  days: number
  /** Días que faltan para que la semana en curso no la corte al terminar. */
  missing: number
  /** Días hechos y planeados de la semana en curso. Cuenta el de hoy desde la primera serie, igual que `missing`. */
  week: { done: number; planned: number } | null
  /** Semana en curso en pausa. */
  isPaused: boolean
  /** Lunes de la semana que la cortó, mientras pausarla alcance para recuperarla. */
  cutBy: string | null
}

/**
 * RN-16: suma cada día entrenado, en cualquier orden. Descansar o faltar no la
 * corta: solo vuelve a cero al terminar una semana con dos o más días sin hacer.
 * Una semana en pausa no la corta, y lo que se entrene en ella suma igual.
 */
export function countStreak(weeks: WeekMetrics[]): Streak {
  const missingIn = ({ adherence, workouts, isPaused }: WeekMetrics) =>
    // Sin un plan con el cual comparar, alcanza con haber entrenado.
    isPaused ? 0 : adherence ? Math.max(0, Math.max(1, adherence.planned - 1) - adherence.done) : workouts > 0 ? 0 : 1
  const current = weeks.at(-1)
  const past = weeks.filter((w) => !w.isCurrent)
  const missing = current?.isCurrent ? missingIn(current) : 0
  const broken = past.findLastIndex((w) => missingIn(w) > 0)
  const since = past.slice(broken + 1)
  const counted = [...since, ...weeks.filter((w) => w.isCurrent)]
  const isRecoverable = since.every((w) => w.isPaused) && past.slice(0, broken + 1).some((w) => w.trainedDays > 0)
  return {
    days: sum(counted.map((w) => w.trainedDays)), missing,
    week: current?.isCurrent && current.adherence ? { done: current.adherence.done, planned: current.adherence.planned } : null,
    isPaused: current?.isCurrent === true && current.isPaused,
    cutBy: isRecoverable ? past[broken]?.weekStart ?? null : null,
  }
}

/** Semanas que sirven de referencia: terminadas, con entrenamientos, sin descarga ni pausa. */
const isTypical = (w: WeekMetrics) => !w.isCurrent && !w.isDeload && !w.isPaused && w.workouts > 0

export interface WeeksSummary {
  /** Semanas terminadas, sin pausa y con un plan para comparar. */
  weeks: number
  emptyWeeks: number
  done: number
  planned: number
  averageVolumeKg: number | null
  averageSets: number | null
}

/** La adherencia cuenta todas las semanas terminadas que no estén en pausa; los promedios, solo las típicas. */
export function summarizeWeeks(weeks: WeekMetrics[]): WeeksSummary {
  const measured = weeks.filter((w) => !w.isCurrent && !w.isPaused && w.adherence !== null)
  const typical = weeks.filter(isTypical)
  return {
    weeks: measured.length,
    emptyWeeks: measured.filter((w) => w.workouts === 0).length,
    done: sum(measured.map((w) => w.adherence!.done)),
    planned: sum(measured.map((w) => w.adherence!.planned)),
    averageVolumeKg: average(typical.map((w) => w.volumeKg)),
    averageSets: average(typical.map((w) => w.workingSets)),
  }
}

/** Una semana contra el promedio de hasta 4 semanas típicas anteriores. */
export function compareWeek(weeks: WeekMetrics[], weekStart: string) {
  const week = weeks.find((w) => w.weekStart === weekStart)
  const before = weeks.filter((w) => w.weekStart < weekStart && isTypical(w)).slice(-4)
  const muscles = new Set([week, ...before].flatMap((w) => [...(w?.muscles.keys() ?? [])]))
  return {
    referenceWeeks: before.length,
    averageVolumeKg: average(before.map((w) => w.volumeKg)),
    muscles: [...muscles]
      .map((muscle) => ({
        muscle,
        sets: week?.muscles.get(muscle)?.sets ?? 0,
        volumeKg: week?.muscles.get(muscle)?.volumeKg ?? 0,
        averageSets: average(before.map((w) => w.muscles.get(muscle)?.sets ?? 0)),
      }))
      .filter((m) => m.sets > 0 || m.volumeKg > 0 || (m.averageSets ?? 0) > 0),
  }
}

/** Mínimo de semanas típicas para promediar una rutina. */
export const COMPARE_WEEKS = 4
const COMPARE_WORKOUTS = 4
const COMPARE_DAYS = 14

export interface RoutineSummary extends WeeksSummary {
  routineId: string
  from: string
  to: string
  typicalWeeks: number
}

/** De la más reciente a la más vieja. Cada semana pertenece a la rutina de su registro. */
export function summarizeRoutines(weeks: WeekMetrics[]): RoutineSummary[] {
  return [...groupBy(weeks.filter((w) => w.routineId !== null && !w.isCurrent), (w) => w.routineId!)]
    .map(([routineId, own]) => ({
      ...summarizeWeeks(own), routineId, typicalWeeks: own.filter(isTypical).length,
      from: own[0]!.weekStart, to: addDays(own.at(-1)!.weekStart, 6),
    }))
    .sort((a, b) => b.to.localeCompare(a.to))
}

export interface SharedProgress {
  /** Historiales con datos suficientes en las dos rutinas. */
  shared: { track: Track; a: number; b: number }[]
  medianA: number | null
  medianB: number | null
}

/**
 * Compara el ritmo dentro de cada rutina (% de 1RM estimado cada 4 semanas), no
 * los pesos: quien va segunda siempre levanta más solo por venir después.
 * La mediana evita que un ejercicio raro defina el resultado.
 */
export function compareProgress(tracks: Track[], weeks: WeekMetrics[], routineA: string, routineB: string): SharedProgress {
  const routineByWeek = new Map(weeks.map((w) => [w.weekStart, w.routineId]))
  const shared = tracks.flatMap((track) => {
    const inRoutine = (id: string) => ratedPoints(track.points).filter((p) => routineByWeek.get(p.weekStart) === id)
    const a = monthlyRate(inRoutine(routineA))
    const b = monthlyRate(inRoutine(routineB))
    return a === null || b === null ? [] : [{ track, a, b }]
  })
  return { shared, medianA: median(shared.map((s) => s.a)), medianB: median(shared.map((s) => s.b)) }
}

/** Dos primeros contra dos últimos entrenamientos, llevado a 4 semanas. */
function monthlyRate(points: RatedPoint[]): number | null {
  if (points.length < COMPARE_WORKOUTS) return null
  const [first, second] = points as [RatedPoint, RatedPoint]
  const [previous, last] = points.slice(-2) as [RatedPoint, RatedPoint]
  const days = (daysBetween(first.date, previous.date) + daysBetween(second.date, last.date)) / 2
  if (days < COMPARE_DAYS) return null
  return percentChange((first.e1rm + second.e1rm) / 2, (previous.e1rm + last.e1rm) / 2) / (days / 28)
}

function median(values: number[]): number | null {
  const sorted = values.toSorted((a, b) => a - b)
  const middle = sorted.length >> 1
  return sorted.length === 0 ? null : sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2
}

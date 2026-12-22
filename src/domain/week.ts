/** Semanas de lunes a domingo, siempre en la hora del dispositivo. */

export interface PlannedDay {
  id: string
  exercises: { id: string }[]
}

export interface DayWorkout {
  routineDayId: string
  startedAt: string
}

/** Fecha local como AAAA-MM-DD. `toISOString` daría la fecha en UTC. */
export function localDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

/** Lunes de la semana de `date`. */
export function weekStart(date: Date): string {
  const daysSinceMonday = (date.getDay() + 6) % 7
  return localDate(new Date(date.getFullYear(), date.getMonth(), date.getDate() - daysSinceMonday))
}

/**
 * RN-08: día que toca. `null` si ya se hicieron todos. Un día cuenta como hecho
 * si se entrenó o si se recuperaron todos sus ejercicios en otros días (RN-09).
 */
export function nextDay(days: PlannedDay[], workouts: DayWorkout[], doneRoutineExerciseIds = new Set<string>()): string | null {
  const done = new Set(workouts.map((w) => w.routineDayId))
  for (const day of days) {
    if (day.exercises.length > 0 && day.exercises.every((e) => doneRoutineExerciseIds.has(e.id))) done.add(day.id)
  }
  const last = workouts.toSorted((a, b) => a.startedAt.localeCompare(b.startedAt)).at(-1)
  const lastIndex = days.findIndex((d) => d.id === last?.routineDayId)
  const next = days.slice(lastIndex + 1).find((d) => !done.has(d.id))
  return (next ?? days.find((d) => !done.has(d.id)))?.id ?? null
}

/**
 * RN-09: ejercicios sin hacer de días ya entrenados o salteados. Con la semana
 * terminada, estos mismos (más los días que faltaron) son los omitidos.
 */
export function pendingExercises(
  days: PlannedDay[],
  workouts: DayWorkout[],
  doneRoutineExerciseIds: Set<string>,
): string[] {
  const trained = new Set(workouts.map((w) => w.routineDayId))
  const furthest = days.findLastIndex((d) => trained.has(d.id))
  return days
    .slice(0, furthest + 1)
    .flatMap((d) => d.exercises)
    .filter((e) => !doneRoutineExerciseIds.has(e.id))
    .map((e) => e.id)
}

/** AAAA-MM-DD como fecha local; `new Date(texto)` la tomaría en UTC. */
export function parseLocalDate(text: string): Date {
  const [year = 0, month = 1, day = 1] = text.split('-').map(Number)
  return new Date(year, month - 1, day)
}

/** Días de un mes (AAAA-MM) para una grilla de lunes a domingo. `null` en los huecos del principio. */
export function monthDays(month: string): (string | null)[] {
  const first = parseLocalDate(`${month}-01`)
  const gaps = (first.getDay() + 6) % 7
  const total = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  return [...Array<null>(gaps).fill(null), ...Array.from({ length: total }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)]
}

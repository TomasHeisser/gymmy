import { describe, expect, it } from 'vitest'
import {
  addDays, bodyWeightOn, buildTracks, buildWeeks, compareProgress, countStreak, type DoneWorkout, epley, findRecords, findStall, findTrend, isActive,
  type MetricExercise, type MetricsInput, compareWeek, setVolume, summarizeRoutines, summarizeWeeks, type TrackPoint, type WeekMetrics, type WeekRecord,
} from './metrics'
import type { SetType, SetValues } from './types'

const set = (weightKg: number | null, reps: number | null, type: SetType = 'working'): SetValues => ({ type, weightKg, reps })

const exercise = (id: string, patch: Partial<MetricExercise> = {}): MetricExercise => ({
  id, name: id, equipment: 'barbell', primaryMuscle: 'chest', secondaryMuscles: [], isUnilateral: false, usesTwoDumbbells: false, ...patch,
})

const bench = exercise('bench', { secondaryMuscles: ['triceps', 'front_delts'] })
const press = exercise('press', { equipment: 'machine' })
const pullUp = exercise('pull-up', { equipment: 'bodyweight', primaryMuscle: 'lats', secondaryMuscles: ['biceps'] })

/** `week` 0 es la del lunes 5/1/2026; `day` 0 es lunes. */
function workout(week: number, day: number, sets: Record<string, SetValues[]>, patch: Partial<DoneWorkout> = {}): DoneWorkout {
  const weekStart = addDays('2026-01-05', week * 7)
  const date = addDays(weekStart, day)
  return {
    id: `${week}-${day}`, date, weekStart, startedAt: `${date}T21:00:00.000Z`, gymId: 'gym-a', routineDayId: `day-${day}`,
    isFinished: true, isBadDay: false, isDeload: false,
    exercises: Object.entries(sets).map(([exerciseId, own]) => ({ exerciseId, routineExerciseId: `re-${exerciseId}`, sets: own })),
    ...patch,
  }
}

const input = (workouts: DoneWorkout[], patch: Partial<MetricsInput> = {}): MetricsInput =>
  ({ exercises: [bench, press, pullUp], workouts, weeks: [], bodyWeights: [], ...patch })

/** Historial de un solo ejercicio con esas mejores series, una por semana. */
function points(sets: [number, number][], patch: (i: number) => Partial<DoneWorkout> = () => ({})): TrackPoint[] {
  return buildTracks(input(sets.map(([kg, reps], i) => workout(i, 0, { bench: [set(kg, reps)] }, patch(i)))))[0]?.points ?? []
}

describe('1RM estimado', () => {
  it('usa Epley', () => {
    expect(epley(100, 6)).toBe(120) // 100 × 1,2
    expect(epley(90, 10)).toBe(120) // 90 × 1,3333…
    expect(epley(62.5, 9)).toBe(81.25) // 62,5 × 1,3
  })

  it('toma la mejor serie efectiva; ni drops ni aproximaciones compiten', () => {
    const [track] = buildTracks(input([workout(0, 0, {
      bench: [set(200, 5, 'warmup'), set(80, 12), set(90, 10), set(85, 11), set(150, 10, 'drop')],
    })]))
    // 80 × 1,4 = 112 · 90 × 1,3333 = 120 · 85 × 1,3667 = 116,17
    expect(track?.points[0]).toMatchObject({ best: { weightKg: 90, reps: 10 }, e1rm: 120 })
  })

  it('el fallo acompaña a la mejor serie y a los récords, sin cambiar ningún número', () => {
    const track = (toFailure?: boolean) => buildTracks(input([workout(0, 0, { bench: [set(90, 8), { ...set(90, 10), toFailure }] })]))[0]!.points
    expect(track(true)[0]?.best).toEqual({ weightKg: 90, reps: 10, toFailure: true })
    expect(findRecords(track(true)).weight).toMatchObject({ reps: 10, toFailure: true })
    expect(findRecords(track(true)).e1rm).toMatchObject({ e1rm: 120, toFailure: true })
    expect({ ...track(true)[0], best: null, working: [] }).toEqual({ ...track()[0], best: null, working: [] })
  })

  it('ignora las series confirmadas que quedaron sin peso o sin reps', () => {
    expect(points([[100, 0]])).toEqual([])
    expect(buildTracks(input([workout(0, 0, { bench: [set(null, 8), set(80, null)] })]))).toEqual([])
  })

  it('un ejercicio repetido en el mismo entrenamiento es un solo punto', () => {
    const twice = workout(0, 0, {})
    twice.exercises = [
      { exerciseId: 'bench', routineExerciseId: 'a', sets: [set(80, 6)] },
      { exerciseId: 'bench', routineExerciseId: 'b', sets: [set(100, 6)] },
    ]
    const [track] = buildTracks(input([twice]))
    expect(track?.points).toHaveLength(1)
    expect(track?.points[0]).toMatchObject({ e1rm: 120, volumeKg: 1080 }) // 480 + 600
  })

  it('no toma un entrenamiento sin finalizar', () => {
    expect(points([[100, 6]], () => ({ isFinished: false }))).toEqual([])
  })
})

describe('RN-02 · gimnasios', () => {
  const inTwoGyms = (id: string) => buildTracks(input([
    workout(0, 0, { [id]: [set(100, 10)] }),
    workout(1, 0, { [id]: [set(60, 10)] }, { gymId: 'gym-b' }),
  ]))

  it('separa las máquinas y comparte la barra', () => {
    expect(inTwoGyms('press').map((t) => [t.gymId, t.points.length])).toEqual([['gym-a', 1], ['gym-b', 1]])
    expect(inTwoGyms('bench').map((t) => [t.gymId, t.points.length])).toEqual([[null, 2]])
  })
})

describe('RN-06 · volumen', () => {
  it('multiplica por dos mancuernas y por lado', () => {
    const base = { equipment: 'dumbbell', isUnilateral: false, usesTwoDumbbells: false } as const
    expect(setVolume(base, set(20, 10), null)).toBe(200)
    expect(setVolume({ ...base, usesTwoDumbbells: true }, set(20, 10), null)).toBe(400)
    expect(setVolume({ ...base, isUnilateral: true }, set(20, 10), null)).toBe(400)
    expect(setVolume({ ...base, usesTwoDumbbells: true, isUnilateral: true }, set(20, 10), null)).toBe(800)
  })

  it('suma drops, no aproximaciones', () => {
    const [track] = buildTracks(input([workout(0, 0, { bench: [set(40, 10, 'warmup'), set(80, 10), set(40, 12, 'drop')] })]))
    expect(track?.points[0]?.volumeKg).toBe(1280) // 800 + 480
  })
})

describe('peso corporal', () => {
  const bodyWeights = [{ date: '2026-01-05', weightKg: 80 }, { date: '2026-01-12', weightKg: 82 }]

  it('usa el último registrado hasta esa fecha, nunca uno posterior', () => {
    expect(bodyWeightOn(bodyWeights, '2026-01-04')).toBeNull()
    expect(bodyWeightOn(bodyWeights, '2026-01-11')).toBe(80)
    expect(bodyWeightOn(bodyWeights, '2026-01-12')).toBe(82)
  })

  it('se suma al lastre', () => {
    const [track] = buildTracks(input([workout(0, 2, { 'pull-up': [set(10, 10)] })], { bodyWeights }))
    // (80 + 10) × 10 = 900 y 90 × 1,3333 = 120
    expect(track?.points[0]).toMatchObject({ volumeKg: 900, e1rm: 120, isPartial: false })
  })

  it('la ayuda se resta; sin registro no resta volumen', () => {
    const dips = { equipment: 'bodyweight' as const, isUnilateral: false, usesTwoDumbbells: false }
    const set = { type: 'working' as const, weightKg: -20, reps: 10 }
    expect(setVolume(dips, set, 80)).toBe(600)
    expect(setVolume(dips, set, null)).toBe(0)
  })

  it('sin registro, cuenta solo el lastre, avisa y no estima 1RM', () => {
    const own = input([workout(0, 0, { 'pull-up': [set(0, 12), set(10, 8)] })])
    expect(buildTracks(own)[0]?.points[0]).toMatchObject({ volumeKg: 80, e1rm: null, isPartial: true, best: { weightKg: 10, reps: 8 } })
    expect(buildWeeks(own, '2026-01-05', null)[0]).toMatchObject({ volumeKg: 80, isPartial: true, workingSets: 2 })
  })
})

describe('RN-11 · estancamiento', () => {
  it('avisa al tercer entrenamiento seguido sin superar el mejor', () => {
    expect(findStall(points([[100, 6], [100, 5], [100, 5]]))).toMatchObject({ isStalled: false, workoutsSinceBest: 2 })
    expect(findStall(points([[100, 6], [100, 5], [100, 5], [100, 4]]))).toEqual({ isStalled: true, workoutsSinceBest: 3, bestE1rm: 120 })
  })

  it('igualar no es superar, aunque sea con otro peso', () => {
    expect(findStall(points([[100, 6], [90, 10], [100, 6], [90, 10]])).isStalled).toBe(true)
  })

  it('un récord reinicia la cuenta', () => {
    expect(findStall(points([[100, 6], [100, 5], [100, 5], [100, 7], [100, 6]]))).toMatchObject({ isStalled: false, workoutsSinceBest: 1 })
  })

  it('los días malos y las descargas ni suman ni reinician', () => {
    const sets: [number, number][] = [[100, 6], [100, 5], [60, 5], [200, 5], [100, 5]]
    const patch = (i: number) => (i === 2 ? { isBadDay: true } : i === 3 ? { isDeload: true } : {})
    expect(findStall(points(sets, patch))).toMatchObject({ isStalled: false, workoutsSinceBest: 2, bestE1rm: 120 })
    expect(points(sets, patch).map((p) => p.status)).toEqual(['normal', 'normal', 'bad_day', 'deload', 'normal'])
  })
})

describe('tendencia', () => {
  it('con menos de tres entrenamientos dice cuántos faltan', () => {
    expect(findTrend([])).toEqual({ kind: 'insufficient', missing: 3 })
    expect(findTrend(points([[100, 6], [100, 9]]))).toEqual({ kind: 'insufficient', missing: 1 })
  })

  it('compara los últimos tres con los tres anteriores', () => {
    // 120, 120, 120 → 126, 126, 126: +5 %. El 50 × 6 más viejo queda afuera.
    const trend = findTrend(points([[50, 6], [100, 6], [100, 6], [100, 6], [105, 6], [105, 6], [105, 6]]))
    expect(trend).toMatchObject({ kind: 'up', workoutsPerSide: 3 })
    expect(trend.kind === 'up' && trend.changePct).toBeCloseTo(5)
  })

  it('un cambio menor al 1 % es estable', () => {
    expect(findTrend(points([[100, 6], [100, 6], [100.5, 6]])).kind).toBe('steady')
    expect(findTrend(points([[100, 6], [100, 6], [90, 6]]))).toMatchObject({ kind: 'down', workoutsPerSide: 1 })
  })
})

describe('récords', () => {
  it('separa mejor peso, mejor 1RM y reps por peso', () => {
    const records = findRecords(points([[100, 6], [110, 2], [100, 8], [100, 8]]))
    expect(records.weight).toEqual({ weightKg: 110, reps: 2, date: '2026-01-12' })
    expect(records.e1rm).toEqual({ weightKg: 100, reps: 8, e1rm: 126.67, date: '2026-01-19' }) // la primera vez, no el empate
    expect(records.repsByWeight.map((r) => [r.weightKg, r.reps])).toEqual([[110, 2], [100, 8]])
  })

  it('no toma días malos ni descargas', () => {
    expect(findRecords(points([[100, 6], [120, 6]], (i) => ({ isBadDay: i === 1 }))).weight?.weightKg).toBe(100)
    expect(findRecords([])).toEqual({ weight: null, e1rm: null, repsByWeight: [] })
  })
})

const plan = (...days: [string, ...string[]][]) =>
  days.map(([dayId, ...ids]) => ({ dayId, exercises: ids.map((routineExerciseId) => ({ routineExerciseId })) }))
const twoDays = plan(['day-0', 're-bench'], ['day-1', 're-press', 're-pull-up'])
const record = (week: number, patch: Partial<WeekRecord> = {}): WeekRecord =>
  ({ weekStart: addDays('2026-01-05', week * 7), routineId: 'r1', isDeload: false, plan: twoDays, ...patch })
const benchDay = (week: number, day = 0, patch: Partial<DoneWorkout> = {}) => workout(week, day, { bench: [set(100, 10)] }, patch)

describe('semanas', () => {
  it('RN-07: primario 1, secundario 0,5 y el drop no suma otra serie', () => {
    const [week] = buildWeeks(input([workout(0, 0, { bench: [set(40, 10, 'warmup'), set(80, 10), set(80, 10), set(80, 10), set(40, 10, 'drop')] })]), '2026-01-05', null)
    expect(Object.fromEntries(week!.muscles)).toEqual({
      chest: { sets: 3, volumeKg: 2800 }, // 3 × 800 + 400
      triceps: { sets: 1.5, volumeKg: 0 },
      front_delts: { sets: 1.5, volumeKg: 0 },
    })
    expect(week).toMatchObject({ volumeKg: 2800, workingSets: 3 })
  })

  it('mide cada semana pasada con su propio plan y la actual con el vigente', () => {
    const weeks = buildWeeks(
      input([benchDay(0), benchDay(1), benchDay(2)], { weeks: [record(0), record(1, { plan: plan(['day-0', 're-bench']) }), record(2)] }),
      '2026-01-19', plan(['day-0', 'a'], ['day-1', 'b'], ['day-2', 'c']),
    )
    expect(weeks.map((w) => w.adherence)).toEqual([
      { done: 1, planned: 2, isInferred: false }, { done: 1, planned: 1, isInferred: false }, { done: 1, planned: 3, isInferred: false },
    ])
  })

  it('RN-09: un día recuperado entero en otro cuenta como hecho; a medias, no', () => {
    const adherence = (sets: Record<string, SetValues[]>) =>
      buildWeeks(input([workout(0, 0, sets)], { weeks: [record(0)] }), '2026-01-12', null)[0]?.adherence
    const done = [set(50, 10)]
    expect(adherence({ bench: done, press: done, 'pull-up': done })).toMatchObject({ done: 2, planned: 2 })
    expect(adherence({ bench: done, press: done })).toMatchObject({ done: 1, planned: 2 })
    expect(adherence({ bench: done, press: done, 'pull-up': [set(20, 10, 'warmup')] })).toMatchObject({ done: 1, planned: 2 })
  })

  it('cuenta aparte los ejercicios: un día a medias está hecho, pero no completo', () => {
    const week = buildWeeks(input([workout(0, 0, { bench: [set(50, 10)] })], { weeks: [record(0)] }), '2026-01-12', null)[0]
    expect(week).toMatchObject({ adherence: { done: 1, planned: 2 }, exercises: { done: 1, planned: 3 } })
  })

  it('repetir un día no pasa del 100 % y un día sin ejercicios no se exige', () => {
    const weeks = buildWeeks(input([benchDay(0), benchDay(0, 3, { routineDayId: 'day-0' })], { weeks: [record(0, { plan: plan(['day-0', 're-bench'], ['vacío']) })] }), '2026-01-12', null)
    expect(weeks[0]).toMatchObject({ workouts: 2, adherence: { done: 1, planned: 1 } })
  })

  it('los días malos y las descargas cuentan para la adherencia', () => {
    const weeks = buildWeeks(input([benchDay(0, 0, { isBadDay: true }), benchDay(1, 0, { isDeload: true })], { weeks: [record(0), record(1, { isDeload: true })] }), '2026-01-19', null)
    expect(summarizeWeeks(weeks)).toMatchObject({ done: 2, planned: 4, weeks: 2 })
  })

  it('las semanas sin entrenar entre dos activas valen 0 con el último plan conocido', () => {
    const weeks = buildWeeks(input([benchDay(0), benchDay(3)], { weeks: [record(0), record(3)] }), '2026-02-02', null)
    expect(weeks.map((w) => w.adherence)).toEqual([
      { done: 1, planned: 2, isInferred: false }, { done: 0, planned: 2, isInferred: true },
      { done: 0, planned: 2, isInferred: true }, { done: 1, planned: 2, isInferred: false }, { done: 0, planned: 2, isInferred: false },
    ])
    expect(summarizeWeeks(weeks)).toEqual({ weeks: 4, emptyWeeks: 2, done: 2, planned: 8, averageVolumeKg: 1000, averageSets: 1 })
  })

  it('una semana con plan y sin entrenamientos vale 0 con su propio plan, aunque sea la primera', () => {
    const oneDay = plan(['day-0', 're-bench'])
    const weeks = buildWeeks(input([benchDay(1), benchDay(3)], { weeks: [record(0), record(1), record(2, { plan: oneDay }), record(3)] }), '2026-02-02', null)
    expect(weeks.slice(0, 4).map((w) => w.adherence)).toEqual([
      { done: 0, planned: 2, isInferred: false }, { done: 1, planned: 2, isInferred: false },
      { done: 0, planned: 1, isInferred: false }, { done: 1, planned: 2, isInferred: false },
    ])
    expect(summarizeWeeks(weeks)).toMatchObject({ weeks: 4, emptyWeeks: 2, done: 2, planned: 7, averageVolumeKg: 1000 })
  })

  it('con entrenamientos pero sin registro no inventa un plan', () => {
    const weeks = buildWeeks(input([benchDay(0), benchDay(1)], { weeks: [record(0)] }), '2026-01-19', null)
    expect(weeks[1]).toMatchObject({ adherence: null, routineId: null })
    expect(buildWeeks(input([]), '2026-01-19', null)).toEqual([])
  })

  it('el promedio de volumen deja afuera descargas, semanas vacías y la actual', () => {
    const light = workout(1, 0, { bench: [set(10, 10)] })
    const weeks = buildWeeks(input([benchDay(0), light, benchDay(3)], { weeks: [record(0), record(1, { isDeload: true }), record(3)] }), '2026-01-26', null)
    expect(summarizeWeeks(weeks)).toMatchObject({ averageVolumeKg: 1000, weeks: 3 })
  })

  it('una semana en pausa no baja la adherencia ni el promedio', () => {
    const light = workout(1, 0, { bench: [set(10, 10)] })
    const weeks = buildWeeks(input([benchDay(0), light, benchDay(3)], { weeks: [record(0), record(1, { isPaused: true }), record(2, { isPaused: true }), record(3)] }), '2026-01-26', null)
    expect(weeks[1]).toMatchObject({ isPaused: true, workouts: 1 })
    expect(summarizeWeeks(weeks)).toMatchObject({ weeks: 1, emptyWeeks: 0, done: 1, planned: 2, averageVolumeKg: 1000 })
  })

  it('compara los músculos con las semanas anteriores', () => {
    const three = workout(1, 0, { bench: [set(80, 10), set(80, 10), set(80, 10)] })
    const weeks = buildWeeks(input([benchDay(0), three, workout(2, 0, { press: [set(50, 10)] })]), '2026-01-19', null)
    expect(compareWeek(weeks, '2026-01-19')).toEqual({
      referenceWeeks: 2,
      averageVolumeKg: 1700, // (1000 + 2400) / 2
      muscles: [
        { muscle: 'chest', sets: 1, volumeKg: 500, averageSets: 2 }, // (1 + 3) / 2
        { muscle: 'triceps', sets: 0, volumeKg: 0, averageSets: 1 }, // (0,5 + 1,5) / 2
        { muscle: 'front_delts', sets: 0, volumeKg: 0, averageSets: 1 },
      ],
    })
  })
})

describe('RF-45 · comparación entre rutinas', () => {
  // r1: semanas 0 a 4, de 100 a 104 kg. r2: semanas 5 a 9, de 104 a 112.
  const kg = [100, 100, 102, 104, 104, 104, 104, 108, 112, 112]
  const own = input(kg.map((weightKg, i) => workout(i, 0, { bench: [set(weightKg, 6)] })), { weeks: kg.map((_, i) => record(i, { routineId: i < 5 ? 'r1' : 'r2' })) })
  const weeks = buildWeeks(own, '2026-03-16', null)

  it('promedia por semana, de la más nueva a la más vieja', () => {
    expect(summarizeRoutines(weeks)).toMatchObject([
      { routineId: 'r2', from: '2026-02-09', to: '2026-03-15', typicalWeeks: 5, done: 5, planned: 10 },
      { routineId: 'r1', from: '2026-01-05', to: '2026-02-08', typicalWeeks: 5, averageVolumeKg: 612 }, // 102 × 6
    ])
  })

  it('compara el ritmo de cada una, no el peso', () => {
    const { shared, medianA, medianB } = compareProgress(buildTracks(own), weeks, 'r1', 'r2')
    expect(shared).toHaveLength(1)
    expect(medianA).toBeCloseTo(5.333, 2) // 4 % en 21 días = 5,33 % cada 28
    expect(medianB).toBeCloseTo(10.256, 2) // 8/104 = 7,69 % en 21 días
  })

  it('sin suficientes entrenamientos en las dos no compara', () => {
    const short = { ...own, workouts: own.workouts.slice(0, 8) }
    expect(compareProgress(buildTracks(short), buildWeeks(short, '2026-03-16', null), 'r1', 'r2')).toEqual({ shared: [], medianA: null, medianB: null })
  })
})

it('un ejercicio deja de generar avisos a las 4 semanas', () => {
  const [track] = buildTracks(input([benchDay(0)]))
  expect(isActive(track!, '2026-02-02')).toBe(true)
  expect(isActive(track!, '2026-02-03')).toBe(false)
})

describe('RN-16 · racha', () => {
  /** Días hechos de 5 planeados; la última es la semana en curso. `paused` son sus posiciones. */
  const streak = (done: number[], paused: number[] = []) => countStreak(done.map((d, i) => ({
    weekStart: `semana ${i}`, isCurrent: i === done.length - 1, isPaused: paused.includes(i),
    workouts: d, trainedDays: d, adherence: { done: d, planned: 5, isInferred: false }, exercises: null,
  }) as WeekMetrics))

  it('suma cada día entrenado, también los de la semana en curso', () => {
    expect(streak([1])).toMatchObject({ days: 1, missing: 3, cutBy: null })
    expect(streak([4, 5, 2])).toMatchObject({ days: 11, missing: 2, cutBy: null })
  })
  it('no se corta antes de que termine la semana', () => expect(streak([5, 0])).toMatchObject({ days: 5, missing: 4 }))
  it('con un día sin hacer sigue; con dos, vuelve a cero', () => {
    expect(streak([5, 4, 1]).days).toBe(10)
    expect(streak([5, 3, 1]).days).toBe(1)
  })
  it('después de cortarse vuelve a sumar', () => expect(streak([5, 3, 4, 2]).days).toBe(6))
  it('dos entrenamientos el mismo día cuentan un solo día', () => {
    const twice = [benchDay(0), { ...benchDay(0), id: 'otro', routineDayId: 'd2' }]
    expect(countStreak(buildWeeks(input(twice), '2026-01-05', null)).days).toBe(1)
  })
  it('una semana en pausa no la corta, y lo entrenado en ella suma', () => {
    expect(streak([5, 0, 1], [1]).days).toBe(6)
    expect(streak([5, 2, 1], [1]).days).toBe(8)
    expect(streak([5, 0], [1])).toMatchObject({ days: 5, missing: 0, isPaused: true })
  })
  it('señala la semana que la cortó, de a una, mientras se pueda recuperar', () => {
    expect(streak([5, 0, 0, 0]).cutBy).toBe('semana 2')
    expect(streak([5, 0, 0, 0], [2]).cutBy).toBe('semana 1')
    expect(streak([5, 0, 0, 0], [1, 2])).toMatchObject({ days: 5, cutBy: null })
    // Ya hay una semana cumplida después: la racha nueva está en marcha.
    expect(streak([5, 0, 4, 0]).cutBy).toBeNull()
    // Antes no había nada que recuperar.
    expect(streak([0, 0, 0]).cutBy).toBeNull()
  })
})

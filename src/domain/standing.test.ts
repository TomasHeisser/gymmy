import { expect, it } from 'vitest'
import { addDays, type MetricExercise, type Track, type TrackPoint, epley } from './metrics'
import { rankTracks, standingOf } from './standing'

const points = (...sets: [number, number][]): TrackPoint[] => sets.map(([weightKg, reps], i) => {
  const date = addDays('2026-01-05', i * 7)
  return { workoutId: `w${i}`, date, weekStart: date, status: 'normal', best: { weightKg, reps }, e1rm: epley(weightKg, reps), volumeKg: 0, isPartial: false, working: [] }
})
const track = (key: string, ...sets: [number, number][]): Track => ({ key, exercise: { id: key, name: key } as MetricExercise, gymId: null, points: points(...sets) })

it('sube si mejora; con tres seguidas sin superar el mejor, está estancado aunque antes haya subido', () => {
  expect(standingOf(points([60, 8], [60, 10], [62.5, 10]))).toBe('up')
  expect(standingOf(points([60, 8], [60, 8], [70, 8], [70, 8], [70, 8], [70, 8]))).toBe('stalled')
})

it('sin cambios o con una baja reciente va parejo', () => {
  expect(standingOf(points([60, 8], [60, 8], [60, 8]))).toBe('steady')
  expect(standingOf(points([60, 8], [60, 10], [60, 7]))).toBe('steady')
})

it('con menos de tres entrenamientos no opina', () => {
  expect(standingOf(points([60, 8], [80, 8]))).toBeNull()
})

it('agrupa los activos, cuenta los que faltan medir y deja afuera los que ya no se hacen', () => {
  const tracks = [
    track('poco', [60, 8], [60, 9], [60, 10]), track('mucho', [40, 8], [45, 8], [50, 8]), track('nuevo', [20, 10]),
    track('quieto', [60, 8], [60, 8], [60, 8], [60, 8]),
  ]
  const { groups, total, pending } = rankTracks(tracks, '2026-01-28')
  expect(groups.up.map((r) => r.track.key)).toEqual(['mucho', 'poco'])
  expect(groups.up[0]).toMatchObject({ from: { weightKg: 40 }, to: { weightKg: 50 } })
  expect(groups.stalled).toMatchObject([{ workoutsSinceBest: 3 }])
  expect({ total, pending }).toEqual({ total: 3, pending: 1 })
  expect(rankTracks(tracks, '2026-06-01').total).toBe(0)
})

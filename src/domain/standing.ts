import { findStall, findTrend, ratedPoints, type Track, type TrackPoint, isActive } from './metrics'

/** Cómo viene un ejercicio. «Parejo» incluye bajas recientes: con tres seguidas ya cuenta como estancado. */
export type Standing = 'up' | 'steady' | 'stalled'

export interface RankedTrack {
  track: Track
  changePct: number
  workoutsSinceBest: number
  /** Mejor serie al empezar y al terminar el período que se mira. */
  from: { weightKg: number; reps: number }
  to: { weightKg: number; reps: number }
}

/** `null` mientras no haya entrenamientos suficientes para saberlo. */
export function standingOf(points: TrackPoint[]): Standing | null {
  const trend = findTrend(points)
  if (trend.kind === 'insufficient') return null
  // Gana el estancamiento: es lo último que pasó, aunque el promedio todavía muestre la suba anterior.
  if (findStall(points).isStalled) return 'stalled'
  return trend.kind === 'up' ? 'up' : 'steady'
}

export interface Ranking {
  groups: Record<Standing, RankedTrack[]>
  /** Los que se pueden medir. */
  total: number
  /** Activos, pero con menos de tres entrenamientos. */
  pending: number
}

/** Los ejercicios que se vienen haciendo, por cómo vienen. En cada grupo, primero el que más llama la atención. */
export function rankTracks(tracks: Track[], today: string): Ranking {
  const groups: Ranking['groups'] = { up: [], steady: [], stalled: [] }
  let pending = 0
  for (const track of tracks.filter((t) => isActive(t, today))) {
    const standing = standingOf(track.points)
    const trend = findTrend(track.points)
    if (standing === null || trend.kind === 'insufficient') {
      pending++
      continue
    }
    const recent = ratedPoints(track.points).slice(-6).map((p) => p.best!)
    groups[standing].push({
      track, changePct: trend.changePct, workoutsSinceBest: findStall(track.points).workoutsSinceBest, from: recent[0]!, to: recent.at(-1)!,
    })
  }
  groups.up.sort((a, b) => b.changePct - a.changePct)
  groups.steady.sort((a, b) => b.changePct - a.changePct)
  groups.stalled.sort((a, b) => b.workoutsSinceBest - a.workoutsSinceBest)
  return { groups, total: groups.up.length + groups.steady.length + groups.stalled.length, pending }
}

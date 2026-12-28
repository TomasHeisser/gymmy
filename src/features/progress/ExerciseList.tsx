import { useKept } from '../../app/history'
import { paths } from '../../app/route'
import { findTrend, isActive, ratedPoints, type Track } from '../../domain/metrics'
import { describeTrend, formatShortDate, gymOf } from './labels'
import { Sparkline } from './Sparkline'

interface Props {
  tracks: Track[]
  today: string
  gymNames: Map<string, string>
}

/** Sin tildes ni mayúsculas: en el teclado del iPhone nadie escribe «Jalón». */
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export function ExerciseList({ tracks, today, gymNames }: Props) {
  const [query, setQuery] = useKept('query', '')
  const sorted = tracks.toSorted((a, b) => a.exercise.name.localeCompare(b.exercise.name, 'es'))
  const found = sorted.filter((t) => plain(t.exercise.name).includes(plain(query.trim())))
  const active = found.filter((t) => isActive(t, today))
  const old = found.filter((t) => !isActive(t, today))
  const list = (items: Track[]) => (
    <ul className="border-t border-linea">
      {items.map((track) => <ExerciseRow key={track.key} track={track} gym={gymOf(track, tracks, gymNames)} />)}
    </ul>
  )
  if (tracks.length === 0) return <p className="text-suave">Van a aparecer cuando finalices el entrenamiento.</p>
  return (
    <>
      <input
        type="search"
        aria-label="Buscar ejercicio"
        placeholder="Buscar ejercicio"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="mb-3 h-12 w-full rounded-xl border border-borde px-4 text-base focus:border-acento focus:outline-none"
      />
      {found.length === 0 && <p className="text-suave">Ningún ejercicio con ese nombre.</p>}
      {active.length > 0 && (
        <>
          <p className="mb-2 text-suave">Cómo viene tu 1RM estimado en los últimos entrenamientos.</p>
          {list(active)}
        </>
      )}
      {old.length > 0 && (
        <details className="mt-2" open={query !== '' || undefined}>
          <summary className="min-h-11 cursor-pointer py-2.5 font-semibold text-acento">Sin hacer hace más de 4 semanas ({old.length})</summary>
          {list(old)}
        </details>
      )}
    </>
  )
}

function ExerciseRow({ track, gym }: { track: Track; gym: string | null }) {
  const trend = findTrend(track.points)
  const isKnown = trend.kind !== 'insufficient'
  const detail = isKnown ? formatShortDate(track.points.at(-1)!.date)
    : track.points.some((p) => p.isPartial) ? 'Falta registrar tu peso corporal'
    : describeTrend(trend)
  return (
    <li>
      <a href={paths.exerciseProgress(track.exercise.id)} className="flex min-h-15 items-center justify-between gap-3 border-b border-linea py-2 active:bg-panel">
        <span className="min-w-0">
          <span className="block text-lg font-semibold leading-tight">{track.exercise.name}</span>
          <span className="block text-[0.9375rem] text-suave">{[gym, detail].filter(Boolean).join(' · ')}</span>
        </span>
        {isKnown && (
          <span className="flex shrink-0 items-center gap-3">
            <Sparkline values={ratedPoints(track.points).slice(-6).map((p) => p.e1rm)} />
            <span className={`w-17 text-right text-[0.9375rem] tabular-nums ${trend.kind === 'up' ? 'font-semibold text-acento' : 'text-suave'}`}>{describeTrend(trend)}</span>
          </span>
        )}
      </a>
    </li>
  )
}

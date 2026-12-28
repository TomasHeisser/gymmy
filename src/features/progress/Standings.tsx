import { useKept } from '../../app/history'
import { ICONS } from '../../app/icons'
import { paths } from '../../app/route'
import { ratedPoints, type Track } from '../../domain/metrics'
import { type RankedTrack, rankTracks, type Standing } from '../../domain/standing'
import { formatKg } from '../../ui/format'
import { formatChange, plural, trackName } from './labels'
import { Sparkline } from './Sparkline'

const GROUPS: Record<Standing, { label: string; none: string }> = {
  up: { label: 'Subiendo', none: 'Ninguno por ahora. Una serie con más peso o más reps ya cuenta.' },
  steady: { label: 'Parejos', none: 'Ninguno: todos suben o están estancados.' },
  stalled: { label: 'Estancados', none: 'Ninguno. Aparecen con tres entrenamientos seguidos sin superar tu mejor marca.' },
}
const SHOWN = 4

interface Props {
  tracks: Track[]
  today: string
  gymNames: Map<string, string>
}

/** Responde «¿estoy subiendo?»: cuántos ejercicios suben, cuáles y cuáles no se mueven. */
export function Standings({ tracks, today, gymNames }: Props) {
  const [chosen, setChosen] = useKept<Standing>('group', 'up')
  const [showAll, setShowAll] = useKept('all', false)
  const { groups, total, pending } = rankTracks(tracks, today)
  const items = groups[chosen]
  const shown = showAll ? items : items.slice(0, SHOWN)

  return (
    <>
      {total === 0
        ? <p className="mb-4 text-suave">Con tres entrenamientos de un mismo ejercicio vas a ver si sube, si va parejo o si se estancó.</p>
        : (
          <>
            <h2 className="text-xl font-semibold leading-snug">{total === 1 && groups.up.length === 1 ? 'Estás subiendo en el único que se puede medir' : `Estás subiendo en ${groups.up.length} de ${total} ejercicios`}</h2>
            <p className="text-suave">Según los últimos entrenamientos de cada uno</p>
            <div role="group" aria-label="Ver ejercicios" className="mt-3 grid grid-cols-3 gap-2">
              {(Object.keys(GROUPS) as Standing[]).map((standing) => (
                <button
                  key={standing}
                  aria-pressed={standing === chosen}
                  onClick={() => {
                    setChosen(standing)
                    setShowAll(false)
                  }}
                  className="min-w-0 rounded-2xl border-2 border-transparent bg-panel px-2.5 py-3 text-left text-suave aria-pressed:border-acento aria-pressed:text-texto"
                >
                  <span className="block font-titulo text-[2.375rem] font-bold leading-none text-texto">{groups[standing].length}</span>
                  <span className="text-[0.9375rem] wrap-anywhere">{GROUPS[standing].label}</span>
                </button>
              ))}
            </div>
            <div className="mt-3 rounded-2xl bg-panel px-3.5">
              {items.length === 0 && <p className="py-4 text-suave">{GROUPS[chosen].none}</p>}
              <ul>
                {shown.map((item) => <Row key={item.track.key} item={item} standing={chosen} name={trackName(item.track, tracks, gymNames)} />)}
              </ul>
              {shown.length < items.length && <button onClick={() => setShowAll(true)} className="min-h-12 w-full font-semibold">Ver los {items.length}</button>}
            </div>
            {chosen === 'stalled' && items.length > 0 && <p className="mt-2 text-[0.9375rem] text-suave">Si hace poco subiste el peso y estás recuperando reps, es esperable.</p>}
          </>
        )}
      <a href={paths.progressView('todos')} className="mt-3 flex min-h-16 items-center justify-between gap-3 rounded-2xl bg-panel px-3.5 py-2">
        <span>
          <span className="block font-semibold">Buscar un ejercicio</span>
          <span className="text-[0.9375rem] text-suave">Historial, récords y 1RM estimado</span>
        </span>
        <Next />
      </a>
      {total > 0 && pending > 0 && <p className="mt-3 text-[0.9375rem] text-suave">{plural(pending, 'ejercicio tiene', 'ejercicios tienen')} menos de tres entrenamientos y todavía no se {pending === 1 ? 'mide' : 'miden'}.</p>}
    </>
  )
}

const Next = () => <span aria-hidden className="shrink-0 text-suave [&_svg]:size-5">{ICONS.next}</span>

function Row({ item, standing, name }: { item: RankedTrack; standing: Standing; name: string }) {
  return (
    <li className="border-b border-linea last:border-transparent">
      <a href={paths.exerciseProgress(item.track.exercise.id)} className="flex min-h-16 items-center gap-3 py-2">
        <span className="min-w-0 grow">
          <span className="block font-semibold leading-tight wrap-anywhere">{name}</span>
          <span className="text-[0.9375rem] text-suave">{describe(item, standing)}</span>
        </span>
        <Sparkline values={ratedPoints(item.track.points).slice(-6).map((p) => p.e1rm)} />
        <span className="min-w-17 shrink-0 text-right font-titulo text-[1.375rem] font-semibold tabular-nums">
          {standing === 'stalled' ? `${formatKg(item.to.weightKg)} kg` : formatChange(item.changePct)}
        </span>
        <Next />
      </a>
    </li>
  )
}

function describe({ from, to, workoutsSinceBest }: RankedTrack, standing: Standing): string {
  if (standing === 'stalled') return `${workoutsSinceBest} veces sin mejorar`
  if (from.weightKg !== to.weightKg) return `De ${formatKg(from.weightKg)} a ${formatKg(to.weightKg)} kg`
  return from.reps === to.reps ? `${formatKg(to.weightKg)} kg × ${to.reps}` : `${formatKg(to.weightKg)} kg, de ${from.reps} a ${to.reps} reps`
}

import { useKept } from '../../app/history'
import type { ExerciseShare, MuscleProgress } from '../../domain/muscle-week'
import type { Muscle } from '../../domain/types'
import { BodyMap } from '../../ui/BodyMap'
import { MUSCLES } from '../../ui/muscles'
import { formatDecimal } from './labels'

const ORDER = Object.keys(MUSCLES) as Muscle[]
const levelOf = ({ done, planned }: MuscleProgress) => (planned > 0 ? Math.min(1, done / planned) : done > 0 ? 1 : 0)
const setsOf = ({ done, planned }: MuscleProgress) => (planned > 0 ? `${formatDecimal(done)} de ${formatDecimal(planned)}` : formatDecimal(done))

/** Responde «¿entrené lo que planeé?», músculo por músculo. */
export function MuscleSets({ muscles }: { muscles: MuscleProgress[] }) {
  const sorted = muscles.toSorted((a, b) => ORDER.indexOf(a.muscle) - ORDER.indexOf(b.muscle))
  const [chosen, setChosen] = useKept<Muscle | null>('muscle', null)
  const selected = sorted.find((m) => m.muscle === chosen) ?? sorted[0]
  if (!selected) return <p className="text-suave">Sin series esta semana.</p>
  const hasPlan = sorted.some((m) => m.planned > 0)
  const pick = (muscle: Muscle) => { if (sorted.some((m) => m.muscle === muscle)) setChosen(muscle) }

  return (
    <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-10">
      <div>
      <div className="rounded-2xl bg-panel px-2 pb-3 pt-4">
        <BodyMap levels={new Map(sorted.map((m) => [m.muscle, levelOf(m)]))} selected={selected.muscle} onPick={pick} className="h-52" />
        <p className="mt-1 text-center text-[0.9375rem] text-suave">{hasPlan ? 'Más ámbar, más cerca de lo planeado' : 'En ámbar, lo que trabajaste'}</p>
      </div>
      {/* Alto mínimo: al elegir otro músculo, la lista de abajo no se corre. */}
      <section aria-live="polite" className="mt-2 min-h-40 rounded-2xl bg-panel px-4 py-3">
        <h3 className="flex flex-wrap items-baseline justify-between gap-3 font-semibold">
          {MUSCLES[selected.muscle]}
          <span className="shrink-0 font-titulo text-2xl font-bold">{setsOf(selected)} series</span>
        </h3>
        <p className="mt-1.5"><span className="text-suave">Hecho: </span>{summarize(selected.doneBy) ?? 'nada todavía'}</p>
        {selected.planned > 0 && <p className="mt-1"><span className="text-suave">Falta: </span>{summarize(selected.missing) ?? 'nada, completo'}</p>}
      </section>
      </div>
      <div>
      <ul className="@container mt-2 lg:mt-0">
        {sorted.map((m) => (
          <li key={m.muscle}>
            <button
              aria-pressed={m === selected}
              onClick={() => setChosen(m.muscle)}
              className="grid min-h-11 w-full grid-cols-[1fr_auto] items-center @min-[20rem]:grid-cols-[8.75rem_1fr_5rem] gap-3 text-left aria-pressed:font-semibold"
            >
              <span className="text-[0.9375rem] wrap-anywhere">{MUSCLES[m.muscle]}</span>
              <span aria-hidden className="hidden h-2 overflow-hidden rounded-full bg-marca @min-[20rem]:block">
                <span className="block h-full rounded-full bg-acento" style={{ width: `${levelOf(m) * 100}%` }} />
              </span>
              <span className="text-right font-titulo text-xl font-semibold leading-none tabular-nums">{setsOf(m)}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[0.9375rem] text-suave">
        Cada serie suma 1 al músculo principal y 0,5 a los secundarios.{hasPlan && ' Se compara con tu rutina, no con un número ideal.'}
      </p>
      </div>
    </div>
  )
}

const SHOWN = 2

/** «Press plano (4), Aperturas (3) y otros 2». */
function summarize(shares: ExerciseShare[]): string | null {
  if (shares.length === 0) return null
  const named = shares.slice(0, SHOWN).map((s) => `${s.name} (${formatDecimal(s.sets)})`).join(', ')
  return shares.length > SHOWN ? `${named} y ${shares.length - SHOWN === 1 ? 'otro' : `otros ${shares.length - SHOWN}`}` : named
}

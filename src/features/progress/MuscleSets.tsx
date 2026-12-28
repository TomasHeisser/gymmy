import type { compareWeek } from '../../domain/metrics'
import type { Muscle } from '../../domain/types'
import { BodyMap } from '../../ui/BodyMap'
import { DataTable } from './DataTable'
import { MUSCLES } from '../../ui/muscles'
import { formatDecimal, formatWhole } from './labels'

const ORDER = Object.keys(MUSCLES) as Muscle[]

export function MuscleSets({ week }: { week: ReturnType<typeof compareWeek> }) {
  const muscles = week.muscles.toSorted((a, b) => ORDER.indexOf(a.muscle) - ORDER.indexOf(b.muscle))
  if (muscles.length === 0) return <p className="text-suave">Sin series esta semana.</p>
  const highest = Math.max(...muscles.flatMap((m) => [m.sets, m.averageSets ?? 0]), 1)
  const percent = (sets: number) => `${(sets / highest) * 100}%`
  return (
    <>
      <div className="mb-4 rounded-2xl bg-panel px-2 py-4">
        <BodyMap levels={new Map(muscles.map((m) => [m.muscle, m.sets / highest]))} className="h-64" />
      </div>
      <ul className="space-y-1">
        {muscles.map(({ muscle, sets, averageSets }) => (
          <li key={muscle} className="grid min-h-8 grid-cols-[9.25rem_1fr_2.5rem] items-center gap-2">
            <span className="text-[0.9375rem]">{MUSCLES[muscle]}</span>
            <span aria-hidden className="relative h-3">
              <span className="absolute inset-y-0 left-0 bg-acento" style={{ width: percent(sets) }} />
              {averageSets !== null && <span className="absolute -inset-y-1 w-0.5 bg-texto" style={{ left: percent(averageSets) }} />}
            </span>
            <span className="text-right font-titulo text-xl font-semibold leading-none tabular-nums">{formatDecimal(sets)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[0.9375rem] text-suave">
        Cada serie suma 1 al músculo principal y 0,5 a los secundarios.
        {week.referenceWeeks > 0 && ` La raya blanca es el promedio de ${week.referenceWeeks === 1 ? 'la semana anterior' : `las ${week.referenceWeeks} semanas anteriores`} con entrenamientos, sin descargas.`}
      </p>
      <DataTable
        summary="Ver tabla por músculo"
        head={['Músculo', 'Series', 'Promedio', 'Volumen']}
        rows={muscles.map((m) => ({
          key: m.muscle,
          cells: [MUSCLES[m.muscle], formatDecimal(m.sets), m.averageSets === null ? '—' : formatDecimal(m.averageSets), `${formatWhole(m.volumeKg)} kg`],
        }))}
        note="El volumen va entero al músculo principal, para que la suma dé el total."
      />
    </>
  )
}

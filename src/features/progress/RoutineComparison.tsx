import { useState } from 'react'
import { COMPARE_WEEKS, compareProgress, type RoutineSummary, summarizeRoutines, type Track, type WeekMetrics } from '../../domain/metrics'
import { DataTable } from './DataTable'
import { formatChange, formatDecimal, formatFullDate, formatWhole, trackName } from './labels'

interface Props {
  weeks: WeekMetrics[]
  tracks: Track[]
  routineNames: Map<string, string>
  gymNames: Map<string, string>
}

export function RoutineComparison({ weeks, tracks, routineNames, gymNames }: Props) {
  const [chosen, setChosen] = useState<[string, string] | null>(null)
  const routines = summarizeRoutines(weeks)
  const nameOf = (r: RoutineSummary) => routineNames.get(r.routineId) ?? 'Rutina sin nombre'

  // Por defecto, la anterior contra la más reciente.
  const b = routines.find((r) => r.routineId === chosen?.[1]) ?? routines[0]
  const a = routines.find((r) => r.routineId === chosen?.[0] && r !== b) ?? routines.find((r) => r !== b)
  if (!a || !b) return <p className="text-suave">Cuando termines semanas con dos rutinas distintas, acá las vas a poder comparar.</p>

  const short = [a, b].filter((r) => r.typicalWeeks < COMPARE_WEEKS)
  return (
    <>
      {routines.length > 2 && (
        <div className="mb-3 grid grid-cols-2 gap-2">
          {[a, b].map((current, side) => (
            <select
              key={side}
              aria-label={side === 0 ? 'Primera rutina' : 'Segunda rutina'}
              value={current.routineId}
              onChange={(e) => setChosen(side === 0 ? [e.target.value, b.routineId] : [a.routineId, e.target.value])}
              className="h-11 min-w-0 rounded-xl border border-linea bg-fondo px-3"
            >
              {routines.filter((r) => r !== (side === 0 ? b : a)).map((r) => <option key={r.routineId} value={r.routineId}>{nameOf(r)}</option>)}
            </select>
          ))}
        </div>
      )}
      {short.length > 0
        ? (
          <p className="text-suave">
            Hacen falta {COMPARE_WEEKS} semanas con entrenamientos en cada rutina, sin contar descargas. {short.map((r) => `${nameOf(r)} tiene ${formatDecimal(r.typicalWeeks)}.`).join(' ')}
          </p>
        )
        : <Comparison a={a} b={b} names={[nameOf(a), nameOf(b)]} weeks={weeks} tracks={tracks} gymNames={gymNames} />}
    </>
  )
}

interface ComparisonProps extends Omit<Props, 'routineNames'> {
  a: RoutineSummary
  b: RoutineSummary
  names: [string, string]
}

function Comparison({ a, b, names, weeks, tracks, gymNames }: ComparisonProps) {
  const { shared, medianA, medianB } = compareProgress(tracks, weeks, a.routineId, b.routineId)
  const row = (label: string, value: (r: RoutineSummary) => string) => ({ label, values: [value(a), value(b)] })
  const rows = [
    row('Período', (r) => `${formatFullDate(r.from)} al ${formatFullDate(r.to)}`),
    row('Días cumplidos', (r) => (r.planned === 0 ? '—' : `${formatWhole((r.done / r.planned) * 100)} %`)),
    row('Volumen por semana', (r) => (r.averageVolumeKg === null ? '—' : `${formatWhole(r.averageVolumeKg)} kg`)),
    row('Series por semana', (r) => (r.averageSets === null ? '—' : formatDecimal(r.averageSets))),
  ]
  if (medianA !== null && medianB !== null) rows.push({ label: '1RM estimado cada 4 semanas', values: [formatChange(medianA), formatChange(medianB)] })

  return (
    <>
      <table className="w-full table-fixed">
        <thead>
          <tr>
            <td className="w-1/3" />
            {names.map((name, i) => <th key={i} scope="col" className="pb-2 pl-2 text-right align-bottom font-semibold wrap-anywhere">{name}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className="border-t border-linea">
              <th scope="row" className="py-2 text-left text-[0.9375rem] font-normal text-suave">{r.label}</th>
              {r.values.map((value, i) => <td key={i} className="py-2 pl-2 text-right tabular-nums">{value}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      {shared.length > 0
        ? (
          <DataTable
            summary="Ver los ejercicios en común"
            head={['Cada 4 semanas', ...names]}
            rows={shared.map((s) => ({ key: s.track.key, cells: [trackName(s.track, tracks, gymNames), formatChange(s.a), formatChange(s.b)] }))}
            note="La fila del 1RM es la mediana de estos ejercicios."
          />
        )
        : <p className="mt-2 text-suave">Para comparar el progreso falta un ejercicio en común, con 4 entrenamientos normales en cada rutina a lo largo de más de 2 semanas.</p>}
      <p className="mt-3 text-[0.9375rem] text-suave">
        Esto no dice cuál es mejor. Al principio se progresa más rápido, y también influyen la comida y el descanso. Más volumen no es más progreso, y los kilos de máquinas distintas no se comparan.
      </p>
    </>
  )
}

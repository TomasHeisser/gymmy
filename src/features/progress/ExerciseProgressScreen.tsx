import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { paths } from '../../app/route'
import { Back } from '../../app/Back'
import { useCameFrom, usePlace } from '../../app/history'
import { loadExerciseMetrics } from '../../db/metrics'
import { db } from '../../db/schema'
import {
  addDays, buildTracks, findRecords, findStall, findTrend, type MetricExercise, type LiftedSet, RELIABLE_REPS, type Track, type TrackPoint, type WorkoutStatus,
} from '../../domain/metrics'
import { localDate } from '../../domain/week'
import { formatKg, formatReps } from '../../ui/format'
import { Choices } from './Choices'
import { DataTable } from './DataTable'
import { describeTrend, formatDecimal, formatFullDate, formatWhole, STATUS_LABEL } from './labels'
import { LineChart, Mark } from './LineChart'
import { Title } from '../../ui/Title'

type Range = '90' | '365' | 'all'
const RANGES: { value: Range; label: string }[] = [{ value: '90', label: '3 meses' }, { value: '365', label: '1 año' }, { value: 'all', label: 'Todo' }]

export function ExerciseProgressScreen({ id }: { id: string }) {
  usePlace()
  const from = useCameFrom({ href: paths.progressView('ejercicios'), label: 'Progreso' })
  const data = useLiveQuery(() => loadExerciseMetrics(db, id), [id])
  const tracks = useMemo(() => {
    const lastDate = (t: Track) => t.points.at(-1)!.date
    // Primero el gimnasio donde se hizo por última vez.
    return data ? buildTracks(data).sort((a, b) => lastDate(b).localeCompare(lastDate(a))) : []
  }, [data])
  const [gymId, setGymId] = useState<string | null>(null)
  if (!data) return null

  const back = <Back href={from.href}>{from.label}</Back>
  const exercise = data.exercises.find((e) => e.id === id)
  if (!exercise) return <>{back}<p className="text-suave">Este ejercicio no existe.</p></>
  const track = tracks.find((t) => t.gymId === gymId) ?? tracks[0]

  return (
    <>
      {back}
      <Title className="mb-1">{exercise.name}</Title>
      <p className="mb-4 text-suave">{describeWeight(exercise)}</p>
      {track && tracks.length > 1 && (
        <div className="mb-4">
          <Choices
            label="Gimnasio"
            options={tracks.map((t) => ({ value: t.gymId ?? '', label: data.gymNames.get(t.gymId ?? '') ?? 'Otro gimnasio' }))}
            value={track.gymId ?? ''}
            onChange={setGymId}
          />
          <p className="mt-2 text-[0.9375rem] text-suave">Cada gimnasio va por separado: sus máquinas no pesan lo mismo.</p>
        </div>
      )}
      {track ? <TrackDetail key={track.key} track={track} /> : <p className="text-suave">Todavía no hay entrenamientos finalizados con este ejercicio.</p>}
    </>
  )
}

function describeWeight({ equipment, usesTwoDumbbells, isUnilateral }: MetricExercise): string {
  const base = equipment === 'bodyweight' ? 'Peso: el lastre, o la ayuda en negativo' : usesTwoDumbbells ? 'Peso de una mancuerna' : 'Peso total'
  return isUnilateral ? `${base}, por lado` : base
}

const formatSet = (s: LiftedSet) => `${formatKg(s.weightKg)} kg × ${formatReps(s.reps, s.toFailure)}`

function TrackDetail({ track }: { track: Track }) {
  const { points } = track
  const [range, setRange] = useState<Range>('all')
  const [chosen, setChosen] = useState<string | null>(null)
  const today = localDate(new Date())
  const shown = range === 'all' ? points : points.filter((p) => p.date >= addDays(today, -Number(range)))
  const trend = findTrend(points)
  const stall = findStall(points)

  return (
    <div className="space-y-8 lg:-mx-48 lg:grid lg:grid-cols-2 lg:items-start lg:gap-8 lg:space-y-0">
      <section>
        <p className="mb-3 font-semibold">
          {describeTrend(trend)}{trend.kind !== 'insufficient' && ' en los últimos entrenamientos'}
          {stall.isStalled && <span className="block font-normal text-suave">Estancado: {stall.workoutsSinceBest} seguidos sin superar {formatDecimal(stall.bestE1rm!)} kg de 1RM estimado.</span>}
        </p>
        {points.some((p) => p.isPartial) && (
          <p className="mb-3 text-suave">
            Hay entrenamientos sin un peso corporal registrado a su fecha: su volumen suma solo el lastre y no tienen 1RM estimado.{' '}
            <a href={paths.body} className="font-semibold text-acento">Registrar peso</a>
          </p>
        )}
        {points[0]!.date < addDays(today, -90) && <div className="mb-3"><Choices label="Período" options={RANGES} value={range} onChange={setRange} /></div>}
        {shown.length === 0
          ? <p className="text-suave">Sin entrenamientos en este período.</p>
          : <Charts points={shown} chosen={chosen} onChoose={setChosen} />}
      </section>
      <Records track={track} />
    </div>
  )
}

function Charts({ points, chosen, onChoose }: { points: TrackPoint[]; chosen: string | null; onChoose: (workoutId: string) => void }) {
  const found = points.findIndex((p) => p.workoutId === chosen)
  const selected = found === -1 ? points.length - 1 : found
  const point = points[selected]!
  const e1rm = point.e1rm === null ? 'Sin dato' : `${formatDecimal(point.e1rm)} kg`
  const volume = `${formatWhole(point.volumeKg)} kg`
  const heading = [formatFullDate(point.date), STATUS_LABEL[point.status]].filter(Boolean).join(' · ')
  const chart = (label: string, valueText: string, value: (p: TrackPoint) => number | null, fromZero?: boolean) => (
    <figure className="mt-5">
      <figcaption className="mb-1 text-suave">{label}</figcaption>
      <LineChart
        label={label}
        points={points.map((p) => ({ date: p.date, status: p.status, value: value(p) }))}
        selected={selected}
        onSelect={(i) => onChoose(points[i]!.workoutId)}
        valueText={`${heading}: ${valueText}`}
        fromZero={fromZero}
      />
    </figure>
  )

  return (
    <>
      <div className="border-y border-linea py-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-suave">{heading}</p>
          <a href={paths.workout(point.workoutId)} aria-label={`Ver el entrenamiento del ${formatFullDate(point.date)}`} className="-my-2 -mr-2 flex min-h-11 items-center px-2 font-semibold text-acento">Ver ›</a>
        </div>
        <dl className="mt-1 grid grid-cols-2 gap-x-4 gap-y-3">
          <Fact label="1RM estimado" value={e1rm} />
          {/* El fallo va arriba: junto al número no entra en un renglón. */}
          <Fact label={point.best?.toFailure ? 'Mejor serie, al fallo' : 'Mejor serie'} value={point.best ? formatSet({ ...point.best, toFailure: false }) : 'Solo drops'} />
          <Fact label="Volumen" value={volume} />
        </dl>
      </div>
      {points.some((p) => p.e1rm !== null) && chart('1RM estimado (kg)', e1rm, (p) => p.e1rm)}
      <p className="mt-2 text-[0.9375rem] text-suave">Es una estimación, no un máximo probado; con más de {RELIABLE_REPS} reps pierde precisión.</p>
      {chart('Volumen por entrenamiento (kg)', volume, (p) => p.volumeKg, true)}
      <Legend points={points} />
      <DataTable
        summary="Ver tabla por entrenamiento"
        head={['Fecha', 'Mejor serie', '1RM est.', 'Volumen']}
        rows={points.toReversed().map((p) => ({
          key: p.workoutId,
          cells: [
            <>{formatFullDate(p.date)}{p.status !== 'normal' && <span className="block text-suave">{STATUS_LABEL[p.status]}</span>}</>,
            p.best ? `${formatKg(p.best.weightKg)} × ${formatReps(p.best.reps, p.best.toFailure)}` : '—', p.e1rm === null ? '—' : formatDecimal(p.e1rm), formatWhole(p.volumeKg),
          ],
        }))}
      />
    </>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[0.9375rem] text-suave">{label}</dt>
      <dd className="font-titulo text-3xl font-bold leading-none">{value}</dd>
    </div>
  )
}

function Legend({ points }: { points: TrackPoint[] }) {
  const special = (['bad_day', 'deload'] satisfies WorkoutStatus[]).filter((status) => points.some((p) => p.status === status))
  if (special.length === 0) return null
  return (
    <p className="mt-2 flex flex-wrap items-center gap-x-4 text-[0.9375rem] text-suave">
      {special.map((status) => (
        <span key={status} className="inline-flex items-center gap-2">
          <svg width={14} height={14} aria-hidden><Mark status={status} cx={7} cy={7} size={4} /></svg>
          {STATUS_LABEL[status]}
        </span>
      ))}
      <span>No cuentan para la tendencia.</span>
    </p>
  )
}

const VISIBLE_WEIGHTS = 6

function Records({ track }: { track: Track }) {
  const { weight, e1rm, repsByWeight } = findRecords(track.points)
  if (!weight) return null
  const hidden = repsByWeight.slice(VISIBLE_WEIGHTS)
  return (
    <section>
      <h2 className="mb-2 text-xl font-bold">Récords personales</h2>
      <dl className="border-t border-linea">
        <RecordCard label="Mejor peso" value={formatSet(weight)} detail={formatFullDate(weight.date)} />
        {e1rm && <RecordCard label="Mejor 1RM estimado" value={`${formatDecimal(e1rm.e1rm)} kg`} detail={`${formatSet(e1rm)} · ${formatFullDate(e1rm.date)}`} />}
      </dl>
      <h3 className="mb-1 mt-4 font-semibold">Mejores reps con cada peso</h3>
      <ul className="tabular-nums">
        {repsByWeight.slice(0, VISIBLE_WEIGHTS).map((r) => (
          <li key={r.weightKg} className="grid grid-cols-[1fr_1fr_auto] gap-2 border-t border-linea py-2">
            <span>{formatKg(r.weightKg)} kg</span>
            <span className="font-semibold">{r.reps} {r.reps === 1 ? 'rep' : 'reps'}{r.toFailure && ' (fallo)'}</span>
            <span className="text-suave">{formatFullDate(r.date)}</span>
          </li>
        ))}
      </ul>
      {hidden.length > 0 && (
        <DataTable
          summary={`Ver los pesos más livianos (${hidden.length})`}
          head={['Peso', 'Reps', 'Fecha']}
          rows={hidden.map((r) => ({ key: String(r.weightKg), cells: [`${formatKg(r.weightKg)} kg`, formatReps(r.reps, r.toFailure), formatFullDate(r.date)] }))}
        />
      )}
      <p className="mt-2 text-[0.9375rem] text-suave">Solo series efectivas, sin días malos ni descargas.</p>
    </section>
  )
}

function RecordCard({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="border-b border-linea py-3">
      <dt className="text-suave">{label}</dt>
      <dd className="font-titulo text-4xl font-bold leading-none">{value}</dd>
      <dd className="mt-1 text-[0.9375rem] text-suave">{detail}</dd>
    </div>
  )
}

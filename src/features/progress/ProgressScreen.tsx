import { useLiveQuery } from 'dexie-react-hooks'
import { type ReactNode, useMemo, useState } from 'react'
import { paths } from '../../app/route'
import { loadMetrics, type MetricsData } from '../../db/metrics'
import { db } from '../../db/schema'
import {
  buildTracks, buildWeeks, compareWeek, findStall, findTrend, isActive, ratedPoints, summarizeWeeks, type Track, type WeekMetrics,
} from '../../domain/metrics'
import { localDate, weekStart } from '../../domain/week'
import { formatWeek, parseLocalDate } from '../../ui/format'
import { DataTable } from './DataTable'
import { describeTrend, formatChange, formatDecimal, formatShortDate, formatWhole, plural } from './labels'
import { MuscleSets } from './MuscleSets'
import { RoutineComparison } from './RoutineComparison'
import { Sparkline } from './Sparkline'
import { WeeksChart } from './WeeksChart'

const SHOWN_WEEKS = 12

export function ProgressScreen() {
  const data = useLiveQuery(() => loadMetrics(db))
  if (!data) return null
  return (
    <>
      <h1 className="mb-4 text-3xl font-bold">Progreso</h1>
      {data.workouts.length === 0 ? (
        <>
          <p className="text-suave">Todavía no hay entrenamientos. Con el primero vas a ver el volumen y las series; con tres del mismo ejercicio, su tendencia.</p>
          <a href={paths.today} className="mt-2 inline-flex min-h-11 items-center font-semibold text-acento">Ir a Hoy</a>
        </>
      ) : <Metrics data={data} />}
    </>
  )
}

function Metrics({ data }: { data: MetricsData }) {
  const now = new Date()
  const today = localDate(now)
  const currentWeek = weekStart(now)
  const tracks = useMemo(() => buildTracks(data), [data])
  const weeks = useMemo(() => buildWeeks(data, currentWeek, data.currentPlan), [data, currentWeek])

  return (
    // App limita el ancho pensando en el iPhone; en la Mac esta pantalla usa dos columnas.
    <div className="space-y-8 lg:-mx-48 lg:grid lg:grid-cols-2 lg:items-start lg:gap-8 lg:space-y-0">
      {weeks.length > 0 && <Weeks weeks={weeks} />}
      <div className="space-y-8">
        <Stalls tracks={tracks} today={today} gymNames={data.gymNames} />
        <Exercises tracks={tracks} today={today} gymNames={data.gymNames} />
        <Section title="Comparar rutinas">
          <RoutineComparison weeks={weeks} tracks={tracks} names={data.routineNames} />
        </Section>
      </div>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 text-xl font-bold">{title}</h2>
      {children}
    </section>
  )
}

function Weeks({ weeks }: { weeks: WeekMetrics[] }) {
  const [chosen, setChosen] = useState<string | null>(null)
  const found = weeks.findIndex((w) => w.weekStart === chosen)
  const index = found === -1 ? weeks.length - 1 : found
  const week = weeks[index]!
  const comparison = compareWeek(weeks, week.weekStart)
  // Al ir hacia atrás, las semanas visibles acompañan a la elegida.
  const start = Math.max(0, Math.min(weeks.length - SHOWN_WEEKS, index))
  const shown = weeks.slice(start, start + SHOWN_WEEKS)
  const step = 'grid size-11 shrink-0 place-items-center rounded-xl border border-linea text-xl disabled:opacity-40'

  return (
    <div className="space-y-8">
      <section>
        <div className="mb-3 flex items-center justify-between gap-2">
          <button aria-label="Semana anterior" disabled={index === 0} onClick={() => setChosen(weeks[index - 1]!.weekStart)} className={step}>‹</button>
          <h2 className="text-center text-xl font-bold leading-tight">
            {week.isCurrent ? 'Esta semana' : formatWeek(parseLocalDate(week.weekStart))}
            <span className="block text-base font-normal text-suave">
              {week.isCurrent ? 'En curso' : week.weekStart.slice(0, 4)}{week.isDeload && ' · Descarga'}
            </span>
          </h2>
          <button aria-label="Semana siguiente" disabled={index === weeks.length - 1} onClick={() => setChosen(weeks[index + 1]!.weekStart)} className={step}>›</button>
        </div>
        <WeekTiles week={week} averageVolumeKg={comparison.averageVolumeKg} />
      </section>

      {weeks.length > 1 && (
        <Section title={shown.at(-1)!.isCurrent ? `Últimas ${shown.length} semanas` : `${shown.length} semanas`}>
          <WeeksChart weeks={shown} selected={week.weekStart} onSelect={setChosen} />
          <WeeksSummary weeks={shown} />
        </Section>
      )}

      <Section title="Series por músculo">
        <MuscleSets week={comparison} />
      </Section>
    </div>
  )
}

function WeekTiles({ week, averageVolumeKg }: { week: WeekMetrics; averageVolumeKg: number | null }) {
  // En curso o en descarga el volumen siempre da menos: la resta no diría nada.
  const isComparable = !week.isCurrent && !week.isDeload && week.workouts > 0
  const { adherence } = week
  return (
    <>
      <dl className="grid grid-cols-2 gap-2">
        <Tile label="Volumen" value={`${formatWhole(week.volumeKg)} kg`} className="col-span-2">
          {isComparable && averageVolumeKg ? `${formatChange((week.volumeKg / averageVolumeKg - 1) * 100)} contra el promedio anterior` : null}
        </Tile>
        {adherence
          ? <Tile label="Días hechos" value={`${adherence.done} de ${adherence.planned}`}>{adherence.isInferred && 'Según el último plan'}</Tile>
          : <Tile label="Entrenamientos" value={formatWhole(week.workouts)}>Sin plan guardado</Tile>}
        <Tile label="Series efectivas" value={formatWhole(week.workingSets)} />
      </dl>
      {week.isPartial && (
        <p className="mt-2 text-suave">
          Volumen parcial: en los ejercicios con peso corporal suma solo el lastre, porque no hay un peso tuyo registrado a esa fecha.{' '}
          <a href={paths.body} className="font-semibold text-acento">Registrar peso</a>
        </p>
      )}
    </>
  )
}

function WeeksSummary({ weeks }: { weeks: WeekMetrics[] }) {
  const { done, planned, averageVolumeKg, emptyWeeks } = summarizeWeeks(weeks)
  const facts = [
    planned > 0 && `${done} de ${planned} días planeados (${formatWhole((done / planned) * 100)} %)`,
    averageVolumeKg !== null && `${formatWhole(averageVolumeKg)} kg por semana`,
    emptyWeeks > 0 && `${plural(emptyWeeks, 'semana', 'semanas')} sin entrenar`,
  ].filter(Boolean)
  return (
    <>
      {facts.length > 0 && (
        <p className="mt-2">
          {facts.join(' · ')}
          <span className="block text-[0.9375rem] text-suave">Sin la semana en curso. El promedio de volumen tampoco toma descargas ni semanas sin entrenar.</span>
        </p>
      )}
      <DataTable
        summary="Ver tabla por semana"
        head={['Desde', 'Días', 'Series', 'Volumen']}
        rows={weeks.toReversed().map((w) => ({
          key: w.weekStart,
          cells: [
            <>{formatShortDate(w.weekStart)}{w.isDeload && <span className="block text-suave">Descarga</span>}</>,
            w.adherence ? `${w.adherence.done} de ${w.adherence.planned}` : w.workouts,
            formatWhole(w.workingSets), `${formatWhole(w.volumeKg)} kg`,
          ],
        }))}
      />
    </>
  )
}

function Tile({ label, value, className = '', children }: { label: string; value: string; className?: string; children?: ReactNode }) {
  return (
    <div className={`rounded-xl bg-panel px-4 py-3 ${className}`}>
      <dt className="text-suave">{label}</dt>
      <dd className="text-2xl font-semibold">{value}</dd>
      {children && <dd className="text-[0.9375rem] text-suave">{children}</dd>}
    </div>
  )
}

interface ListProps {
  tracks: Track[]
  today: string
  gymNames: Map<string, string>
}

/** El gimnasio solo se nombra si el ejercicio tiene historiales en más de uno. */
function gymOf(track: Track, tracks: Track[], gymNames: Map<string, string>): string | null {
  const isSplit = tracks.some((t) => t !== track && t.exercise.id === track.exercise.id)
  return isSplit && track.gymId ? gymNames.get(track.gymId) ?? 'Otro gimnasio' : null
}

function Stalls({ tracks, today, gymNames }: ListProps) {
  const stalled = tracks.filter((t) => isActive(t, today)).map((track) => ({ track, stall: findStall(track.points) }))
    .filter(({ stall }) => stall.isStalled).sort((a, b) => b.stall.workoutsSinceBest - a.stall.workoutsSinceBest)
  if (stalled.length === 0) return null
  return (
    <Section title="Estancados">
      <ul className="space-y-2">
        {stalled.map(({ track, stall }) => (
          <li key={track.key}>
            <a href={paths.exerciseProgress(track.exercise.id)} className="flex min-h-16 items-center justify-between gap-3 rounded-xl border border-linea bg-panel px-4 py-2 active:bg-linea">
              <span>
                <span className="block font-semibold leading-snug">{[track.exercise.name, gymOf(track, tracks, gymNames)].filter(Boolean).join(' · ')}</span>
                <span className="text-suave">{stall.workoutsSinceBest} entrenamientos sin superar {formatDecimal(stall.bestE1rm!)} kg de 1RM estimado</span>
              </span>
              <span aria-hidden className="text-suave">›</span>
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[0.9375rem] text-suave">Si hace poco subiste el peso y estás recuperando reps, es esperable.</p>
    </Section>
  )
}

function Exercises({ tracks, today, gymNames }: ListProps) {
  const sorted = tracks.toSorted((a, b) => a.exercise.name.localeCompare(b.exercise.name, 'es'))
  const active = sorted.filter((t) => isActive(t, today))
  const old = sorted.filter((t) => !isActive(t, today))
  const list = (items: Track[]) => (
    <ul className="space-y-2">
      {items.map((track) => <ExerciseRow key={track.key} track={track} gym={gymOf(track, tracks, gymNames)} />)}
    </ul>
  )
  return (
    <Section title="Ejercicios">
      {tracks.length === 0 && <p className="text-suave">Van a aparecer cuando finalices el entrenamiento.</p>}
      {active.length > 0 && (
        <>
          <p className="mb-2 text-suave">Tendencia del 1RM estimado: los últimos entrenamientos (hasta 3) contra los anteriores.</p>
          {list(active)}
        </>
      )}
      {old.length > 0 && (
        <details className="mt-2">
          <summary className="min-h-11 cursor-pointer py-2.5 font-semibold text-acento">Sin hacer hace más de 4 semanas ({old.length})</summary>
          {list(old)}
        </details>
      )}
    </Section>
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
      <a href={paths.exerciseProgress(track.exercise.id)} className="flex min-h-16 items-center justify-between gap-3 rounded-xl bg-panel px-4 py-2 active:bg-linea">
        <span className="min-w-0">
          <span className="block font-semibold leading-snug">{track.exercise.name}</span>
          <span className="block text-[0.9375rem] text-suave">{[gym, detail].filter(Boolean).join(' · ')}</span>
        </span>
        {isKnown && (
          <span className="flex shrink-0 items-center gap-3">
            <Sparkline values={ratedPoints(track.points).slice(-6).map((p) => p.e1rm)} />
            <span className={`w-17 text-right text-[0.9375rem] tabular-nums ${trend.kind === 'up' ? 'text-ok' : 'text-suave'}`}>{describeTrend(trend)}</span>
          </span>
        )}
      </a>
    </li>
  )
}

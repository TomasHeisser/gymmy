import { useLiveQuery } from 'dexie-react-hooks'
import { type ReactNode, useMemo, useState } from 'react'
import { usePlace } from '../../app/history'
import { paths } from '../../app/route'
import { ScreenTitle } from '../../app/ScreenTitle'
import { loadMetrics, type MetricsData } from '../../db/metrics'
import { db } from '../../db/schema'
import {
  buildTracks, buildWeeks, compareWeek, findStall, isActive, summarizeWeeks, type Track, type WeekMetrics,
} from '../../domain/metrics'
import { localDate, parseLocalDate, weekStart } from '../../domain/week'
import { formatWeek } from '../../ui/format'
import { tab, tabRow } from '../../ui/tab-styles'
import { useVisibleTab } from '../../ui/use-visible-tab'
import { BodyView } from '../body/BodyView'
import { DataTable } from './DataTable'
import { ExerciseList } from './ExerciseList'
import { formatChange, formatShortDate, formatWhole, plural, trackName } from './labels'
import { MuscleSets } from './MuscleSets'
import { RoutineComparison } from './RoutineComparison'
import { WeeksChart } from './WeeksChart'

const SHOWN_WEEKS = 12
const SHOWN_STALLS = 3

const VIEWS = { resumen: 'Resumen', musculos: 'Músculos', ejercicios: 'Ejercicios', cuerpo: 'Cuerpo' }
type View = keyof typeof VIEWS

export function ProgressScreen({ view = 'resumen' }: { view?: string }) {
  const current: View = view in VIEWS ? (view as View) : 'resumen'
  const data = useLiveQuery(() => loadMetrics(db))
  usePlace()
  const row = useVisibleTab<HTMLElement>(data && current)
  if (!data) return null
  return (
    <>
      <div className="mb-4"><ScreenTitle>Progreso</ScreenTitle></div>
      <nav ref={row} aria-label="Vistas de progreso" className={`${tabRow} mb-5`}>
        {(Object.keys(VIEWS) as View[]).map((v) => (
          <a
            key={v}
            href={paths.progressView(v)}
            aria-current={v === current ? 'page' : undefined}
            className={tab}
          >
            {VIEWS[v]}
          </a>
        ))}
      </nav>
      {current === 'cuerpo' ? <BodyView /> : data.workouts.length === 0 ? (
        <>
          <p className="text-suave">Todavía no hay entrenamientos. Con el primero vas a ver el volumen y las series; con tres del mismo ejercicio, su tendencia.</p>
          <a href={paths.today} className="mt-2 inline-flex min-h-11 items-center font-semibold text-acento">Ir a Hoy</a>
        </>
      ) : (
        <Metrics data={data} view={current} />
      )}
    </>
  )
}

function Metrics({ data, view }: { data: MetricsData; view: Exclude<View, 'cuerpo'> }) {
  const now = new Date()
  const today = localDate(now)
  const currentWeek = weekStart(now)
  const tracks = useMemo(() => buildTracks(data), [data])
  const weeks = useMemo(() => buildWeeks(data, currentWeek, data.currentPlan), [data, currentWeek])

  const [chosen, setChosen] = useState<string | null>(null)
  if (view === 'ejercicios') return <ExerciseList tracks={tracks} today={today} gymNames={data.gymNames} />

  const found = weeks.findIndex((w) => w.weekStart === chosen)
  const index = found === -1 ? weeks.length - 1 : found
  const week = weeks[index]
  if (!week) return null
  const comparison = compareWeek(weeks, week.weekStart)
  const picker = <WeekPicker weeks={weeks} index={index} onChoose={setChosen} />
  if (view === 'musculos') return <>{picker}<MuscleSets week={comparison} /></>

  return (
    // App limita el ancho pensando en el iPhone; en la Mac esta vista usa dos columnas.
    <div className="space-y-8 lg:-mx-48 lg:grid lg:grid-cols-2 lg:items-start lg:gap-8 lg:space-y-0">
      <div className="space-y-8">
        <section>
          {picker}
          <WeekTiles week={week} averageVolumeKg={comparison.averageVolumeKg} />
        </section>
        {weeks.length > 1 && <RecentWeeks weeks={weeks} index={index} onChoose={setChosen} />}
      </div>
      <div className="space-y-8">
        <Stalls tracks={tracks} today={today} gymNames={data.gymNames} />
        <Section title="Comparar rutinas">
          <RoutineComparison weeks={weeks} tracks={tracks} routineNames={data.routineNames} gymNames={data.gymNames} />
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

interface WeeksProps {
  weeks: WeekMetrics[]
  index: number
  onChoose: (weekStart: string) => void
}

function WeekPicker({ weeks, index, onChoose }: WeeksProps) {
  const week = weeks[index]!
  const step = 'grid size-11 shrink-0 place-items-center rounded-xl border border-borde text-xl disabled:opacity-40'
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <button aria-label="Semana anterior" disabled={index === 0} onClick={() => onChoose(weeks[index - 1]!.weekStart)} className={step}>‹</button>
      <h2 className="text-center text-xl font-bold leading-tight">
        {week.isCurrent ? 'Esta semana' : formatWeek(parseLocalDate(week.weekStart))}
        <span className="block text-base font-normal text-suave">
          {week.isCurrent ? 'En curso' : week.weekStart.slice(0, 4)}{week.isDeload && ' · Descarga'}{week.isPaused && ' · En pausa'}
        </span>
      </h2>
      <button aria-label="Semana siguiente" disabled={index === weeks.length - 1} onClick={() => onChoose(weeks[index + 1]!.weekStart)} className={step}>›</button>
    </div>
  )
}

function RecentWeeks({ weeks, index, onChoose }: WeeksProps) {
  // Al ir hacia atrás, las semanas visibles acompañan a la elegida.
  const start = Math.max(0, Math.min(weeks.length - SHOWN_WEEKS, index))
  const shown = weeks.slice(start, start + SHOWN_WEEKS)
  return (
    <Section title={shown.at(-1)!.isCurrent ? `Últimas ${shown.length} semanas` : `${shown.length} semanas`}>
      <WeeksChart weeks={shown} selected={weeks[index]!.weekStart} onSelect={onChoose} />
      <WeeksSummary weeks={shown} />
    </Section>
  )
}

function WeekTiles({ week, averageVolumeKg }: { week: WeekMetrics; averageVolumeKg: number | null }) {
  // En curso, en descarga o en pausa el volumen siempre da menos: la resta no diría nada.
  const isComparable = !week.isCurrent && !week.isDeload && !week.isPaused && week.workouts > 0
  const { adherence, exercises } = week
  return (
    <>
      <dl className="grid grid-cols-2">
        <div className="col-span-2 border-b border-linea pb-4">
          <dt className="text-suave">Volumen</dt>
          <dd className="font-titulo text-7xl font-bold leading-none text-acento">
            {formatWhole(week.volumeKg)}<span className="text-3xl font-semibold text-suave"> kg</span>
          </dd>
          {isComparable && averageVolumeKg ? <dd className="mt-1 text-[0.9375rem] text-suave">{formatChange((week.volumeKg / averageVolumeKg - 1) * 100)} contra el promedio anterior</dd> : null}
        </div>
        {adherence
          ? <Tile label="Días hechos" value={`${adherence.done} de ${adherence.planned}`}>{adherence.isInferred && 'Según el último plan'}</Tile>
          : <Tile label="Entrenamientos" value={formatWhole(week.workouts)}>Sin plan guardado</Tile>}
        {exercises && <Tile label="Ejercicios" value={`${exercises.done} de ${exercises.planned}`} />}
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
          <span className="block text-[0.9375rem] text-suave">Sin la semana en curso ni las que pausaste. El promedio de volumen tampoco toma descargas ni semanas sin entrenar.</span>
        </p>
      )}
      <DataTable
        summary="Ver tabla por semana"
        head={['Desde', 'Días', 'Series', 'Volumen']}
        rows={weeks.toReversed().map((w) => ({
          key: w.weekStart,
          cells: [
            <>{formatShortDate(w.weekStart)}{w.isDeload && <span className="block text-suave">Descarga</span>}{w.isPaused && <span className="block text-suave">En pausa</span>}</>,
            w.adherence ? `${w.adherence.done} de ${w.adherence.planned}` : w.workouts,
            formatWhole(w.workingSets), `${formatWhole(w.volumeKg)} kg`,
          ],
        }))}
      />
    </>
  )
}

function Tile({ label, value, children }: { label: string; value: string; children?: ReactNode }) {
  return (
    <div className="border-b border-linea py-3 [&:nth-child(odd)]:border-l [&:nth-child(odd)]:pl-4 [&:nth-child(even):last-child]:col-span-2">
      <dt className="text-suave">{label}</dt>
      <dd className="font-titulo text-4xl font-bold leading-none">{value}</dd>
      {children && <dd className="text-[0.9375rem] text-suave">{children}</dd>}
    </div>
  )
}

interface ListProps {
  tracks: Track[]
  today: string
  gymNames: Map<string, string>
}

function Stalls({ tracks, today, gymNames }: ListProps) {
  const [showAll, setShowAll] = useState(false)
  const stalled = tracks.filter((t) => isActive(t, today)).map((track) => ({ track, stall: findStall(track.points) }))
    .filter(({ stall }) => stall.isStalled).sort((a, b) => b.stall.workoutsSinceBest - a.stall.workoutsSinceBest)
  if (stalled.length === 0) return null
  return (
    <Section title="Estancados">
      <ul className="border-t border-linea">
        {(showAll ? stalled : stalled.slice(0, SHOWN_STALLS)).map(({ track, stall }) => (
          <li key={track.key}>
            <a href={paths.exerciseProgress(track.exercise.id)} className="flex min-h-15 items-center justify-between gap-3 border-b border-linea py-2 active:bg-panel">
              <span>
                <span className="block text-lg font-semibold leading-tight">{trackName(track, tracks, gymNames)}</span>
                <span className="text-[0.9375rem] text-suave">{stall.workoutsSinceBest} entrenamientos sin mejorar</span>
              </span>
              <span aria-hidden className="text-suave">›</span>
            </a>
          </li>
        ))}
      </ul>
      {!showAll && stalled.length > SHOWN_STALLS && (
        <button onClick={() => setShowAll(true)} className="mt-2 min-h-11 w-full font-semibold text-acento">Ver los {stalled.length}</button>
      )}
      <p className="mt-2 text-[0.9375rem] text-suave">Si hace poco subiste el peso y estás recuperando reps, es esperable.</p>
    </Section>
  )
}

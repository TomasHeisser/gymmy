import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { Back } from '../../app/Back'
import { usePlace } from '../../app/history'
import { ICONS } from '../../app/icons'
import { paths } from '../../app/route'
import { ScreenTitle } from '../../app/ScreenTitle'
import { loadMetrics, type MetricsData } from '../../db/metrics'
import { db } from '../../db/schema'
import { buildTracks, buildWeeks, type WeekMetrics } from '../../domain/metrics'
import { muscleProgress } from '../../domain/muscle-week'
import { localDate, parseLocalDate, weekStart } from '../../domain/week'
import { formatWeek } from '../../ui/format'
import { tab, tabRow } from '../../ui/tab-styles'
import { useVisibleTab } from '../../ui/use-visible-tab'
import { Title } from '../../ui/Title'
import { BODY_DETAILS, type BodyDetail, BodyDetailScreen, BodyView } from '../body/BodyView'
import { ExerciseList } from './ExerciseList'
import { MuscleSets } from './MuscleSets'
import { Standings } from './Standings'

const VIEWS = { ejercicios: 'Ejercicios', musculos: 'Músculos', cuerpo: 'Cuerpo' }
type View = keyof typeof VIEWS

/** La lista entera con buscador, a un paso de la vista «Ejercicios». */
const ALL = 'todos'

export function ProgressScreen({ view = 'ejercicios' }: { view?: string }) {
  const current: View = view in VIEWS ? (view as View) : 'ejercicios'
  const data = useLiveQuery(() => loadMetrics(db))
  usePlace()
  const row = useVisibleTab<HTMLElement>(data && current)
  if (!data) return null
  if (view in BODY_DETAILS) return <BodyDetailScreen key={view} view={view as BodyDetail} />
  if (view === ALL) return <AllExercises data={data} />
  return (
    <>
      <div className="mb-4"><ScreenTitle>Progreso</ScreenTitle></div>
      <nav ref={row} aria-label="Vistas de progreso" className={`${tabRow} mb-5`}>
        {(Object.keys(VIEWS) as View[]).map((v) => (
          <a key={v} href={paths.progressView(v)} aria-current={v === current ? 'page' : undefined} className={tab}>
            {VIEWS[v]}
          </a>
        ))}
      </nav>
      {current === 'cuerpo' ? <BodyView /> : data.workouts.length === 0 ? (
        <>
          <p className="text-suave">Todavía no hay entrenamientos. Con el primero vas a ver las series por músculo; con tres del mismo ejercicio, si estás subiendo.</p>
          <a href={paths.today} className="mt-2 inline-flex min-h-11 items-center font-semibold">Ir a Hoy</a>
        </>
      ) : current === 'musculos' ? <Muscles data={data} /> : <Exercises data={data} />}
    </>
  )
}

function Exercises({ data }: { data: MetricsData }) {
  const tracks = useMemo(() => buildTracks(data), [data])
  return <Standings tracks={tracks} today={localDate(new Date())} gymNames={data.gymNames} />
}

function AllExercises({ data }: { data: MetricsData }) {
  const tracks = useMemo(() => buildTracks(data), [data])
  return (
    <>
      <Back href={paths.progressView('ejercicios')}>Progreso</Back>
      <Title className="mb-4">Tus ejercicios</Title>
      <ExerciseList tracks={tracks} today={localDate(new Date())} gymNames={data.gymNames} />
    </>
  )
}

function Muscles({ data }: { data: MetricsData }) {
  const currentWeek = weekStart(new Date())
  const weeks = useMemo(() => buildWeeks(data, currentWeek, data.currentPlan), [data, currentWeek])
  const [chosen, setChosen] = useState<string | null>(null)
  const found = weeks.findIndex((w) => w.weekStart === chosen)
  const index = found === -1 ? weeks.length - 1 : found
  const week = weeks[index]
  if (!week) return null
  const plan = week.isCurrent ? data.currentPlan : data.weeks.find((w) => w.weekStart === week.weekStart)?.plan
  const muscles = muscleProgress(data.exercises, data.workouts.filter((w) => w.weekStart === week.weekStart), plan?.flatMap((d) => d.exercises) ?? [])
  return (
    <>
      <WeekPicker weeks={weeks} index={index} onChoose={setChosen} />
      <MuscleSets muscles={muscles} />
    </>
  )
}

interface WeeksProps {
  weeks: WeekMetrics[]
  index: number
  onChoose: (weekStart: string) => void
}

function WeekPicker({ weeks, index, onChoose }: WeeksProps) {
  const week = weeks[index]!
  const step = 'grid size-11 shrink-0 place-items-center disabled:opacity-40'
  return (
    <div className="mb-3 flex items-center justify-between gap-2 lg:max-w-xl">
      <button aria-label="Semana anterior" disabled={index === 0} onClick={() => onChoose(weeks[index - 1]!.weekStart)} className={step}>{ICONS.back}</button>
      <h2 className="text-center font-semibold leading-snug">
        {week.isCurrent ? 'Esta semana' : formatWeek(parseLocalDate(week.weekStart))}
        <span className="block text-[0.9375rem] font-normal text-suave">{describeWeek(week)}</span>
      </h2>
      <button aria-label="Semana siguiente" disabled={index === weeks.length - 1} onClick={() => onChoose(weeks[index + 1]!.weekStart)} className={step}>{ICONS.next}</button>
    </div>
  )
}

/** «4 de 5 días · 30 de 38 ejercicios · Descarga». */
function describeWeek({ adherence, exercises, trainedDays, isDeload, isPaused }: WeekMetrics): string {
  return [
    adherence ? `${adherence.done} de ${adherence.planned} días` : `${trainedDays} ${trainedDays === 1 ? 'día' : 'días'}`,
    exercises && `${exercises.done} de ${exercises.planned} ejercicios`,
    isDeload && 'Descarga', isPaused && 'En pausa',
  ].filter(Boolean).join(' · ')
}

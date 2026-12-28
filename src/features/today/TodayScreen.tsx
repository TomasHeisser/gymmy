import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { usePlace } from '../../app/history'
import { paths } from '../../app/route'
import { ScreenTitle } from '../../app/ScreenTitle'
import { db } from '../../db/schema'
import { getToday, pickDay, type Today, type TodayExercise } from '../../db/today'
import { getWeekKind } from '../../db/workouts'
import { Reveal } from '../../ui/Reveal'
import { Tick } from '../../ui/Tick'
import { countMissing, findNextUp, isCovered, isDone } from '../../domain/next-up'
import { parseLocalDate } from '../../domain/week'
import { formatDay, formatKg, formatPlan, formatWeekday } from '../../ui/format'
import { tab, tabRow } from '../../ui/tab-styles'
import { useVisibleTab } from '../../ui/use-visible-tab'
import { WeekKindButton } from '../week/WeekKindButton'
import { ICONS } from '../../app/icons'
import { DayReview, SwitchDay } from './DayReview'
import { finishWorkout } from './finish'
import { Notices } from './Notices'
import { Pending } from './Pending'
import { WeeklyWeight } from './WeeklyWeight'
import { primary, secondary } from '../../ui/button-styles'

export interface SelectedDay {
  id: string
  /** Se eligió para mirarlo: ya está hecho, o hay otro en curso. Al salir de Hoy, se vuelve al que toca. */
  isLooking: boolean
}

interface Props {
  selected: SelectedDay | null
  onSelect: (day: SelectedDay | null) => void
  /** Cambia al volver a la app, para recalcular qué día es. */
  now: Date
}

export function TodayScreen({ selected, onSelect, now }: Props) {
  usePlace()
  const selectedDayId = selected?.id ?? null
  const today = useLiveQuery(() => getToday(db, selectedDayId, now), [selectedDayId, now])
  const isPaused = useLiveQuery(async () => (await getWeekKind(db, now)).kind === 'paused', [now])
  if (!today) return null
  const { day, days, recovered, inProgress, isBadDay, isDeload, finishedToday, current, review, reviewRest } = today
  const listed = [...(day?.exercises ?? []), ...recovered]
  const missing = countMissing(listed)
  const nextId = findNextUp(listed)

  // Recién terminado, lo que sigue es para otro día: se muestra, pero no como algo que falta hoy.
  const isDoneForToday = finishedToday !== null && !inProgress && selected === null && day !== null && recovered.length === 0

  async function selectDay(id: string) {
    await pickDay(db, id, now)
    onSelect({ id, isLooking: inProgress || days.some((d) => d.id === id && d.progress !== null) })
  }

  return (
    <>
      <header className="mb-4">
        <ScreenTitle actions={<WeekKindButton />}>{isDoneForToday ? 'Listo por hoy' : day?.name ?? 'Semana completa'}</ScreenTitle>
        <p className="text-suave">
          {review ? `Lo hiciste el ${formatDay(parseLocalDate(review.date)).toLowerCase()} · ${review.minutes} min` : formatDay(now)}
          {day && !review && !isDoneForToday && ` · ${describeSets(day.exercises, inProgress)}`}
          {isDeload && <span className="font-semibold text-texto"> · Descarga</span>}
          {isPaused && <span className="font-semibold text-texto"> · En pausa</span>}
          {isBadDay && <span className="font-semibold text-texto"> · Día malo</span>}
        </p>
      </header>
      <DayPicker days={days} selectedId={isDoneForToday ? null : day?.id ?? null} onSelect={(id) => void selectDay(id)} />

      {!inProgress && <Notices />}
      {finishedToday && !inProgress && !review && (
        <a href={paths.summary(finishedToday.id)} className="mb-4 flex min-h-14 items-center justify-between gap-3 rounded-2xl bg-panel px-3.5 py-2 active:bg-linea">
          <span>Hoy hiciste {finishedToday.dayName}{finishedToday.minutes > 0 && ` en ${finishedToday.minutes} min`}.</span>
          <span className="shrink-0 font-semibold">Ver resumen</span>
        </a>
      )}

      {review && current && (
        <button onClick={() => onSelect(null)} className={`${primary} mb-4 w-full`}>Volver a {current.dayName}</button>
      )}
      {day && review ? (
        <DayReview workout={review} dayId={day.id} rest={reviewRest} missing={day.exercises.filter((e) => e.doneOn === null && e.done === 0).map((e) => e.name)} canTrain={!inProgress} />
      ) : day && current ? (
        <SwitchDay current={current} target={day.name} targetId={day.id} onStay={() => onSelect(null)} onSwitch={() => onSelect({ id: day.id, isLooking: false })} />
      ) : day ? (
        <>
          {isDoneForToday && <h2 className="mb-2 mt-6 text-xl font-bold">Lo próximo: {day.name}</h2>}
          <ExerciseList exercises={day.exercises} nextId={isDoneForToday ? null : nextId} />
        </>
      ) : (
        <p className="text-suave">Hiciste todos los días de la rutina. El lunes vuelve a empezar.</p>
      )}

      {recovered.length > 0 && !review && !current && (
        <section className="mt-6">
          <h2 className="mb-2 text-xl font-bold">Recuperás hoy</h2>
          <ExerciseList exercises={recovered} nextId={nextId} />
        </section>
      )}

      {inProgress && !current && <Finish missing={missing} onFinish={() => onSelect(null)} />}
      {!inProgress && !review && !current && <WeeklyWeight now={now} />}
      {!review && !current && <Pending now={now} dayId={day?.id ?? null} />}
    </>
  )
}

interface DayPickerProps {
  days: Today['days']
  selectedId: string | null
  onSelect: (id: string) => void
}

function DayPicker({ days, selectedId, onSelect }: DayPickerProps) {
  const row = useVisibleTab<HTMLDivElement>(selectedId)
  return (
    <div ref={row} role="group" aria-label="Elegir día" className={`${tabRow} mb-3`}>
      {days.map((d) => (
        <button
          key={d.id}
          aria-pressed={d.id === selectedId}
          onClick={() => onSelect(d.id)}
          className={tab}
        >
          {d.name}
          {d.progress && (d.progress.done === d.progress.total
            ? <><Tick className="size-3.5" /><span className="sr-only">, hecho</span></>
            : <span className="tabular-nums">{d.progress.done}/{d.progress.total}<span className="sr-only"> ejercicios hechos</span></span>)}
        </button>
      ))}
    </div>
  )
}

/** `dayName` solo viene en los recuperados. */
type ListedExercise = TodayExercise & { dayName?: string }

interface ListProps {
  exercises: ListedExercise[]
  /** El que toca ahora: es el único destacado. */
  nextId: string | null
}

function ExerciseList({ exercises, nextId }: ListProps) {
  const blocks = new Map<string, ListedExercise[]>()
  for (const e of exercises) {
    const key = e.supersetId ?? e.id
    blocks.set(key, [...(blocks.get(key) ?? []), e])
  }
  const link = (e: ListedExercise) => <ExerciseLink key={e.id} exercise={e} isNext={e.id === nextId} />
  return (
    <ul className="overflow-hidden rounded-2xl bg-panel">
      {[...blocks].map(([key, block]) => block.length === 1 ? link(block[0]!) : (
        <li key={key} className="border-b border-linea py-2">
          <p className="px-3.5 text-[0.9375rem] font-semibold text-suave">Superserie</p>
          <ul className="ml-3.5 border-l-3 border-borde">{block.map(link)}</ul>
        </li>
      ))}
    </ul>
  )
}

/** Lo que toca se destaca por color: todos los renglones miden lo mismo (ADR 0011). */
function ExerciseLink({ exercise: e, isNext }: { exercise: ListedExercise; isNext: boolean }) {
  const soft = isNext ? 'text-sobre-acento-suave' : 'text-suave'
  const extra = `font-semibold ${isNext ? '' : 'text-texto'}`
  return (
    // La línea se borra alrededor del destacado, para que no asome en sus esquinas.
    <li className="border-b border-linea last:border-transparent has-[>[aria-current]]:border-transparent [&:has(+li>[aria-current])]:border-transparent">
      <a
        href={paths.exercise(e.id)}
        aria-current={isNext ? 'step' : undefined}
        className="flex min-h-15 items-center justify-between gap-3 rounded-xl px-3.5 py-1.5 active:bg-linea aria-[current]:bg-acento aria-[current]:text-sobre-acento"
      >
        <span className="min-w-0 grow">
          <span className={`block text-lg font-semibold leading-tight ${isDone(e) ? 'text-suave' : ''}`}>{e.name}</span>
          <span className={`block text-[0.9375rem] leading-snug ${soft}`}>
            {formatPlan(e)}
            {!isDone(e) && e.done > 0 && <> · <span className={extra}>{isNext ? `serie ${e.done + 1} de ${e.sets}` : `${e.done} de ${e.sets} hechas`}</span></>}
            {e.done === 0 && e.doneOn === null && e.advice && <> · <span className={extra}>{e.advice.kind === 'raise' ? 'subí' : 'volvé'} a {formatKg(e.advice.weightKg)} kg</span></>}
            {e.dayName && ` · de ${e.dayName}`}{e.replaced && ` · en lugar de ${e.replaced}`}
          </span>
        </span>
        {isDone(e) ? <><Tick className="ml-auto size-6 shrink-0" /><span className="sr-only">Hecho</span></>
          : isCovered(e) ? <span className={`shrink-0 text-[0.9375rem] ${soft}`}>Hecho el {formatWeekday(parseLocalDate(e.doneOn!)).toLowerCase()}</span>
          : e.weightKg ? (
            <span className={`shrink-0 whitespace-nowrap font-titulo text-3xl leading-none ${isNext ? 'font-bold' : 'font-semibold'}`}>
              {formatKg(e.weightKg)}<span className={`text-lg ${soft}`}> kg</span>
            </span>
          ) : null}
        <span aria-hidden className={`-ml-1 -mr-1.5 shrink-0 [&_svg]:size-5 ${soft}`}>{ICONS.next}</span>
      </a>
    </li>
  )
}

/** Antes de empezar, cuánto hay por hacer; entrenando, cuánto se lleva. */
function describeSets(exercises: TodayExercise[], inProgress: boolean): string {
  const total = exercises.reduce((sum, e) => sum + e.sets, 0)
  const done = exercises.reduce((sum, e) => sum + (isCovered(e) ? e.sets : Math.min(e.done, e.sets)), 0)
  return inProgress || done > 0 ? `${done} de ${total} series` : `${plural(exercises.length)}, ${total} series`
}

const plural = (n: number) => `${n} ${n === 1 ? 'ejercicio' : 'ejercicios'}`

interface FinishProps {
  missing: ReturnType<typeof countMissing>
  onFinish: () => void
}

function Finish({ missing: { started, untouched }, onFinish }: FinishProps) {
  const [asking, setAsking] = useState(false)
  const isComplete = started + untouched === 0

  if (!asking) {
    return (
      <button onClick={() => (isComplete ? void finishWorkout(onFinish) : setAsking(true))} className={`${isComplete ? primary : secondary} mt-4 w-full`}>
        Finalizar entrenamiento
      </button>
    )
  }
  return (
    <Reveal className="mt-4 rounded-2xl bg-panel p-4">
      <p className="mb-3">
        {started > 0 && `Dejaste ${plural(started)} por la mitad. `}
        {untouched > 0 && `${untouched === 1 ? 'Falta' : 'Faltan'} ${plural(untouched)}${started > 0 ? ' sin empezar' : ''}. `}
        ¿Finalizar igual?
      </p>
      <div className="grid grid-cols-2 gap-3">
        <button onClick={() => setAsking(false)} className={secondary}>Seguir</button>
        <button onClick={() => void finishWorkout(onFinish)} className={primary}>Finalizar</button>
      </div>
    </Reveal>
  )
}

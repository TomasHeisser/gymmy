import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { paths } from '../../app/route'
import { ScreenTitle } from '../../app/ScreenTitle'
import { db } from '../../db/schema'
import { getToday, pickDay, type Today, type TodayExercise } from '../../db/today'
import { finishSession, setBadDay, setDeload } from '../../db/workouts'
import { Check } from '../../ui/Check'
import { Switch } from '../../ui/Switch'
import { KeepScreenOnSwitch } from '../rest/KeepScreenOn'
import { parseLocalDate } from '../../domain/week'
import { formatDay, formatKg, formatPlan, formatWeekday } from '../../ui/format'
import { DayReview, SwitchDay } from './DayReview'
import { Pending } from './Pending'

interface Props {
  selectedDayId: string | null
  onSelectDay: (id: string | null) => void
  /** Cambia al volver a la app, para recalcular qué día es. */
  now: Date
}

export function TodayScreen({ selectedDayId, onSelectDay, now }: Props) {
  const today = useLiveQuery(() => getToday(db, selectedDayId, now), [selectedDayId, now])
  if (!today) return null
  const { day, days, recovered, inProgress, isBadDay, isDeload, finishedToday, current, review } = today
  const doneCount = day?.exercises.filter(isCovered).length ?? 0
  const missing = [...(day?.exercises ?? []), ...recovered].filter((e) => !isCovered(e)).length

  async function selectDay(id: string) {
    await pickDay(db, id, now)
    onSelectDay(id)
  }

  return (
    <>
      <header className="mb-4">
        <ScreenTitle>{day?.name ?? 'Semana completa'}</ScreenTitle>
        <p className="text-suave">
          {review ? `Lo hiciste el ${formatDay(parseLocalDate(review.date)).toLowerCase()} · ${review.minutes} min` : formatDay(now)}
          {day && !review && ` · ${doneCount} de ${day.exercises.length} ejercicios`}
        </p>
        {isDeload && <p className="font-semibold text-acento">Semana de descarga</p>}
      </header>
      <DayPicker days={days} selectedId={day?.id ?? null} onSelect={(id) => void selectDay(id)} />

      {finishedToday && !inProgress && !review && (
        <a href={paths.summary(finishedToday.id)} className="mb-4 flex min-h-14 items-center justify-between gap-3 rounded-xl bg-panel px-4 py-2 active:bg-linea">
          <span>Hoy hiciste {finishedToday.dayName} en {finishedToday.minutes} min.</span>
          <span className="shrink-0 font-semibold text-acento">Ver resumen</span>
        </a>
      )}

      {review && current && (
        <button onClick={() => onSelectDay(null)} className="mb-4 min-h-12 w-full rounded-xl bg-acento px-4 font-semibold text-sobre-acento">Volver a {current.dayName}</button>
      )}
      {day && review ? (
        <DayReview workout={review} dayId={day.id} missing={day.exercises.filter((e) => e.doneOn === null && e.done === 0).map((e) => e.name)} canTrain={!inProgress} />
      ) : day && current ? (
        <SwitchDay current={current} target={day.name} onStay={() => onSelectDay(null)} />
      ) : day ? (
        <ExerciseList exercises={day.exercises} />
      ) : (
        <p className="text-suave">Hiciste todos los días de la rutina. El lunes vuelve a empezar.</p>
      )}

      {recovered.length > 0 && !review && !current && (
        <section className="mt-6">
          <h2 className="mb-2 text-xl font-bold">Recuperás hoy</h2>
          <ExerciseList exercises={recovered} />
        </section>
      )}

      {!review && !current && <Pending now={now} dayId={day?.id ?? null} />}

      {inProgress && !current && <Finish missing={missing} onFinish={() => onSelectDay(null)} />}
      <div className="mt-6 space-y-2">
        {inProgress && !current && (
          <Switch label="Día malo" hint="La próxima vez no trae estos pesos" on={isBadDay} onChange={(on) => void setBadDay(db, on)} />
        )}
        <Switch label="Semana de descarga" hint="La semana que viene no trae estos pesos" on={isDeload} onChange={(on) => void setDeload(db, on)} />
        <KeepScreenOnSwitch />
      </div>
    </>
  )
}

interface DayPickerProps {
  days: Today['days']
  selectedId: string | null
  onSelect: (id: string) => void
}

function DayPicker({ days, selectedId, onSelect }: DayPickerProps) {
  return (
    <div role="group" aria-label="Elegir día" className="-mx-4 mb-4 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none]">
      {days.map((d) => (
        <button
          key={d.id}
          aria-pressed={d.id === selectedId}
          onClick={() => onSelect(d.id)}
          className="flex min-h-11 grow items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-linea px-2 text-[0.9375rem] text-suave aria-pressed:border-acento aria-pressed:font-semibold aria-pressed:text-texto"
        >
          {d.name}
          {d.trained && <><span aria-hidden className="text-ok">✓</span><span className="sr-only">, hecho</span></>}
        </button>
      ))}
    </div>
  )
}

const isDone = (e: TodayExercise) => e.done >= e.sets
/** Hecho ahora o en otro entrenamiento de la semana. */
const isCovered = (e: TodayExercise) => isDone(e) || (e.done === 0 && e.doneOn !== null)

/** `dayName` solo viene en los recuperados. */
type ListedExercise = TodayExercise & { dayName?: string }

function ExerciseList({ exercises }: { exercises: ListedExercise[] }) {
  const blocks = new Map<string, ListedExercise[]>()
  for (const e of exercises) {
    const key = e.supersetId ?? e.id
    blocks.set(key, [...(blocks.get(key) ?? []), e])
  }
  return (
    <ul className="space-y-2">
      {[...blocks].map(([key, block]) => block.length === 1
        ? <ExerciseLink key={key} exercise={block[0]!} />
        : (
          <li key={key} className="rounded-xl border border-linea p-2">
            <p className="mb-1 px-2 text-suave">Superserie</p>
            <ul className="space-y-2">{block.map((e) => <ExerciseLink key={e.id} exercise={e} />)}</ul>
          </li>
        ))}
    </ul>
  )
}

function ExerciseLink({ exercise: e }: { exercise: ListedExercise }) {
  return (
    <li>
      <a
        href={paths.exercise(e.id)}
        className={`flex min-h-16 items-center justify-between gap-3 rounded-xl border bg-panel px-4 py-2 active:bg-linea ${e.done > 0 && !isDone(e) ? 'border-acento' : 'border-transparent'}`}
      >
        <span>
          <span className={`block text-lg font-semibold leading-snug ${isDone(e) ? 'text-suave' : ''}`}>{e.name}</span>
          <span className="text-suave">{formatPlan(e)}{e.weightKg ? ` · ${formatKg(e.weightKg)} kg` : ''}{e.dayName && ` · de ${e.dayName}`}{e.replaced && ` · en lugar de ${e.replaced}`}</span>
        </span>
        {isDone(e) ? <><Check on /><span className="sr-only">Hecho</span></>
          : e.done > 0 ? <span className="font-semibold text-acento">{e.done}/{e.sets}</span>
          : e.doneOn !== null ? <span className="shrink-0 text-[0.9375rem] text-suave">Hecho el {formatWeekday(parseLocalDate(e.doneOn)).toLowerCase()}</span>
          : e.raiseTo !== null && <span className="shrink-0 text-[0.9375rem] font-semibold text-acento">Subí a {formatKg(e.raiseTo)}</span>}
      </a>
    </li>
  )
}

function Finish({ missing, onFinish }: { missing: number; onFinish: () => void }) {
  const [asking, setAsking] = useState(false)

  async function finish() {
    const id = await finishSession(db)
    onFinish()
    if (id) window.location.hash = paths.summary(id)
  }

  if (!asking) {
    return (
      <button onClick={() => (missing > 0 ? setAsking(true) : void finish())} className="mt-4 h-12 w-full rounded-xl border border-linea bg-panel font-semibold">
        Finalizar entrenamiento
      </button>
    )
  }
  return (
    <div className="mt-4 rounded-xl bg-panel p-4">
      <p className="mb-3">{missing === 1 ? 'Falta 1 ejercicio.' : `Faltan ${missing} ejercicios.`} ¿Finalizar igual?</p>
      <div className="grid grid-cols-2 gap-3">
        <button onClick={() => setAsking(false)} className="h-12 rounded-xl border border-linea font-semibold">Seguir</button>
        <button onClick={() => void finish()} className="h-12 rounded-xl bg-acento font-semibold text-sobre-acento">Finalizar</button>
      </div>
    </div>
  )
}

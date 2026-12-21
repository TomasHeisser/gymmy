import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { paths } from '../../app/route'
import { db } from '../../db/schema'
import { getToday, type TodayExercise } from '../../db/today'
import { changeSessionDay, finishSession, setBadDay } from '../../db/workouts'
import { Check } from '../../ui/Check'
import { Switch } from '../../ui/Switch'
import { KeepScreenOnSwitch } from '../rest/KeepScreenOn'
import { formatDay, formatPlan } from '../../ui/format'

interface Props {
  selectedDayId: string | null
  onSelectDay: (id: string | null) => void
  /** Cambia al volver a la app, para recalcular qué día es. */
  now: Date
}

export function TodayScreen({ selectedDayId, onSelectDay, now }: Props) {
  const today = useLiveQuery(() => getToday(db, selectedDayId, now), [selectedDayId, now])
  if (!today) return null
  const { day, days, recovered, inProgress, isBadDay, isDeload, finishedToday } = today
  const doneCount = day?.exercises.filter(isDone).length ?? 0
  const missing = [...(day?.exercises ?? []), ...recovered].filter((e) => !isDone(e)).length

  async function selectDay(id: string) {
    await changeSessionDay(db, id)
    onSelectDay(id)
  }

  return (
    <>
      <header className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">{day?.name ?? 'Semana completa'}</h1>
          <p className="text-suave">
            {formatDay(now)}
            {day && ` · ${doneCount} de ${day.exercises.length} ejercicios`}
          </p>
          {isDeload && <p className="font-semibold text-acento">Semana de descarga</p>}
        </div>
        {!inProgress && (
          <select
            aria-label="Elegir otro día"
            value=""
            onChange={(e) => void selectDay(e.target.value)}
            className="h-11 w-28 appearance-none rounded-xl border border-linea bg-panel text-center text-base font-semibold"
          >
            <option value="" disabled>Otro día</option>
            {days.map((d) => (
              <option key={d.id} value={d.id}>{d.trained ? `${d.name} ✓` : d.name}</option>
            ))}
          </select>
        )}
      </header>

      {finishedToday && !inProgress && (
        <p className="mb-4 rounded-xl bg-panel px-4 py-3">
          Hoy hiciste {finishedToday.dayName} en {finishedToday.minutes} min.
          {day && <span className="text-suave"> Lo próximo es {day.name}.</span>}
        </p>
      )}

      {day ? (
        <ExerciseList exercises={day.exercises} />
      ) : (
        <p className="text-suave">Hiciste todos los días de la rutina. El lunes vuelve a empezar.</p>
      )}

      {recovered.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 text-xl font-bold">Recuperás hoy</h2>
          <ExerciseList exercises={recovered} />
        </section>
      )}

      {inProgress && day && <Finish missing={missing} onFinish={() => onSelectDay(null)} />}
      <div className="mt-6 space-y-2">
        {inProgress && (
          <Switch label="Día malo" hint="La próxima vez no trae estos pesos" on={isBadDay} onChange={(on) => void setBadDay(db, on)} />
        )}
        <KeepScreenOnSwitch />
      </div>
    </>
  )
}

const isDone = (e: TodayExercise) => e.done >= e.sets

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
          <span className="text-suave">{formatPlan(e)}{e.dayName && ` · de ${e.dayName}`}{e.replaced && ` · en lugar de ${e.replaced}`}</span>
        </span>
        {isDone(e) ? <><Check on /><span className="sr-only">Hecho</span></> : e.done > 0 && <span className="font-semibold text-acento">{e.done}/{e.sets}</span>}
      </a>
    </li>
  )
}

function Finish({ missing, onFinish }: { missing: number; onFinish: () => void }) {
  const [asking, setAsking] = useState(false)

  async function finish() {
    await finishSession(db)
    onFinish()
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

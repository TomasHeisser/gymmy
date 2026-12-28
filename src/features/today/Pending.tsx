import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../../db/schema'
import { type AddableExercise, addPending, getWeek } from '../../db/week'
import { formatPlan } from '../../ui/format'
import { secondary } from '../../ui/button-styles'

/** Si un día quedó casi sin hacer, la lista completa taparía lo que toca hoy. */
const SHOWN = 3

interface Props {
  now: Date
  /** Día en pantalla: ahí se suma lo que se elige. */
  dayId: string | null
}

/** RN-09: lo que faltó de los días empezados y, si se pide, lo de los días sin empezar. */
export function Pending({ now, dayId }: Props) {
  const week = useLiveQuery(() => getWeek(db, now), [now])
  const [showAll, setShowAll] = useState(false)
  const [showUpcoming, setShowUpcoming] = useState(false)
  // Los ya sumados están arriba, en «Recuperás hoy»; se quitan desde sus opciones.
  const isOffered = (e: AddableExercise) => !e.addedToday && e.dayId !== dayId
  const pending = week?.pending.filter(isOffered) ?? []
  const upcoming = week?.upcoming.filter(isOffered) ?? []
  const shown = showAll ? pending : pending.slice(0, SHOWN)

  return (
    <>
      {pending.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 text-xl font-bold">Te quedó de esta semana</h2>
          <AddList exercises={shown} dayId={dayId} />
          {shown.length < pending.length && (
            <button onClick={() => setShowAll(true)} className="mt-2 min-h-11 w-full font-semibold">Ver los {pending.length}</button>
          )}
          <p className="mt-2 text-suave">Tenés tiempo hasta el domingo.</p>
        </section>
      )}
      {upcoming.length > 0 && (
        <section className="mt-4">
          <button onClick={() => setShowUpcoming(!showUpcoming)} aria-expanded={showUpcoming} className="min-h-11 font-semibold">
            {showUpcoming ? 'Ocultar ejercicios de otros días' : 'Sumar un ejercicio de otro día'}
          </button>
          {showUpcoming && <AddList exercises={upcoming} dayId={dayId} />}
        </section>
      )}
    </>
  )
}

function AddList({ exercises, dayId }: { exercises: AddableExercise[]; dayId: string | null }) {
  return (
    <ul className="rounded-2xl bg-panel px-3.5">
      {exercises.map((e) => (
        <li key={e.id} className="flex min-h-15 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-linea py-1.5 last:border-transparent">
          <span className="grow basis-40">
            <span className="block text-lg font-semibold leading-tight">{e.name}</span>
            <span className="text-[0.9375rem] text-suave">{formatPlan(e)} · de {e.dayName}</span>
          </span>
          <button
            onClick={() => void addPending(db, e.id, dayId)}
            aria-label={`Sumar a hoy: ${e.name}`}
            className={`${secondary} shrink-0`}
          >
            Sumar a hoy
          </button>
        </li>
      ))}
    </ul>
  )
}

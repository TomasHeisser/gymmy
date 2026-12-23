import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../../db/schema'
import { addPending, getWeek } from '../../db/week'
import { removeFromSession } from '../../db/workouts'
import { formatPlan } from '../../ui/format'

/** Si se salteó un día entero, la lista completa taparía lo que toca hoy. */
const SHOWN = 3

interface Props {
  now: Date
  /** Día en pantalla: ahí se suma lo que se recupera. */
  dayId: string | null
}

/** RN-09: lo que quedó sin hacer en los días anteriores de la semana. */
export function Pending({ now, dayId }: Props) {
  const week = useLiveQuery(() => getWeek(db, now), [now])
  const [showAll, setShowAll] = useState(false)
  if (!week || week.pending.length === 0) return null
  const shown = showAll ? week.pending : week.pending.slice(0, SHOWN)

  return (
    <section className="mt-6">
      <h2 className="mb-2 text-xl font-bold">Te quedó de esta semana</h2>
      <ul className="space-y-2">
        {shown.map((p) => (
          <li key={p.id} className="flex min-h-16 items-center justify-between gap-3 rounded-xl bg-panel px-4 py-2">
            <span>
              <span className="block text-lg font-semibold leading-snug">{p.name}</span>
              <span className="text-suave">{formatPlan(p)} · de {p.dayName}</span>
            </span>
            <button
              onClick={() => void (p.addedToday ? removeFromSession(db, p.id) : addPending(db, p.id, dayId))}
              aria-label={`${p.addedToday ? 'Quitar de hoy' : 'Sumar a hoy'}: ${p.name}`}
              className={`h-11 shrink-0 rounded-xl border px-3 font-semibold ${p.addedToday ? 'border-transparent text-suave' : 'border-linea'}`}
            >
              {p.addedToday ? 'Quitar' : 'Sumar a hoy'}
            </button>
          </li>
        ))}
      </ul>
      {shown.length < week.pending.length && (
        <button onClick={() => setShowAll(true)} className="mt-2 min-h-11 w-full font-semibold text-acento">Ver los {week.pending.length}</button>
      )}
      <p className="mt-2 text-suave">Lo que no recuperes antes del domingo queda como omitido.</p>
    </section>
  )
}

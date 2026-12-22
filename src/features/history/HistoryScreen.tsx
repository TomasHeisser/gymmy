import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { paths } from '../../app/route'
import { getWorkouts, type PastWorkout } from '../../db/history'
import { db } from '../../db/schema'
import { localDate, parseLocalDate } from '../../domain/week'
import { formatDay, formatWeek } from '../../ui/format'
import { Calendar } from './Calendar'
import { Tags } from './Tags'

export function HistoryScreen() {
  const workouts = useLiveQuery(() => getWorkouts(db), [])
  const today = localDate(new Date())
  const [month, setMonth] = useState(today.slice(0, 7))
  if (!workouts) return null
  const shown = workouts.filter((w) => w.date.startsWith(month))
  const weeks = [...Map.groupBy(shown, (w) => w.weekStart)]

  return (
    <div className="lg:-mx-48">
      <a href={paths.week} className="-ml-2 inline-block px-2 py-2.5 font-semibold text-acento">‹ Semana</a>
      <h1 className="mb-4 text-3xl font-bold">Calendario</h1>
      <Calendar month={month} first={workouts.at(-1)?.date.slice(0, 7) ?? month} last={today.slice(0, 7)} today={today} workouts={shown} onChange={setMonth} />
      {workouts.length === 0 && <p className="text-suave">Todavía no hay entrenamientos terminados. Cuando finalices uno, lo vas a ver acá.</p>}

      {weeks.map(([monday, items]) => (
        <section key={monday} className="mb-6">
          <h2 className="mb-2 text-lg font-semibold text-suave">{weekTitle(monday)}</h2>
          <ul className="grid gap-2 lg:grid-cols-2">
            {items.map((workout) => (
              <li key={workout.id}>
                <a href={paths.workout(workout.id)} className="flex min-h-16 items-center justify-between gap-3 rounded-xl bg-panel px-4 py-2 active:bg-linea">
                  <span className="min-w-0">
                    <span className="block text-lg font-semibold leading-snug wrap-anywhere">{workout.dayName}<Tags {...workout} /></span>
                    <span className="text-suave">{formatDay(parseLocalDate(workout.date))} · {workout.minutes} min · {countSets(workout)}</span>
                  </span>
                  <span aria-hidden className="text-suave">›</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

function weekTitle(weekStart: string): string {
  const monday = parseLocalDate(weekStart)
  const year = monday.getFullYear() === new Date().getFullYear() ? '' : ` de ${monday.getFullYear()}`
  return `${formatWeek(monday)}${year}`
}

/** Series efectivas, igual que en Hoy: los calentamientos y drops no suman (RN-07). */
function countSets({ exercises }: PastWorkout): string {
  const count = exercises.flatMap((e) => e.sets).filter((s) => s.type === 'working').length
  return count === 1 ? '1 serie' : `${count} series`
}

import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { usePlace } from '../../app/history'
import { paths } from '../../app/route'
import { ScreenTitle } from '../../app/ScreenTitle'
import { getGaps, getOngoingDate, getWorkouts } from '../../db/history'
import { db } from '../../db/schema'
import { localDate, parseLocalDate } from '../../domain/week'
import { formatWeek } from '../../ui/format'
import { AddPast } from './AddPast'
import { Calendar } from './Calendar'
import { WeekCard } from './WeekCard'
import { WorkoutCard } from './WorkoutCard'

const cardId = (date: string) => `dia-${date}`
const scrollToDay = (date: string) => document.getElementById(cardId(date))?.scrollIntoView({ block: 'start', behavior: 'smooth' })

/** `view` es el día abierto: va en la ruta para encontrarlo igual al volver de corregirlo. */
export function HistoryScreen({ view }: { view?: string }) {
  usePlace()
  const data = useLiveQuery(async () => {
    const all = await getWorkouts(db)
    return { workouts: all, gaps: await getGaps(db, all), ongoing: await getOngoingDate(db) }
  }, [])
  const workouts = data?.workouts
  const today = localDate(new Date())
  const chosen = view && /^\d{4}-\d{2}-\d{2}$/.test(view) ? view : undefined
  const [month, setMonth] = useState((chosen ?? today).slice(0, 7))
  // Al volver de corregir un día, también se va a su tarjeta.
  const picked = useRef(chosen !== undefined)
  const day = view === CLOSED ? null : chosen ?? workouts?.[0]?.date ?? null

  useEffect(() => {
    if (!picked.current || !day || !workouts) return
    picked.current = false
    scrollToDay(day)
  }, [day, workouts])

  if (!data || !workouts) return null
  const shown = workouts.filter((w) => w.date.startsWith(month))
  const weeks = [...Map.groupBy(shown, (w) => w.weekStart)]
  const isMissing = day !== null && day < today && day.startsWith(month) && !workouts.some((w) => w.date === day)
  // Reemplaza la entrada: volver sale del historial, no recorre los días mirados.
  const open = (date: string | null) => window.location.replace(paths.historyDay(date ?? CLOSED))

  function pick(date: string) {
    if (date === day) return scrollToDay(date)
    picked.current = true
    open(date)
  }

  return (
    <div className="lg:-mx-48">
      <div className="mb-4"><ScreenTitle>Historial</ScreenTitle></div>
      <WeekCard />
      <Calendar month={month} first={workouts.at(-1)?.date.slice(0, 7) ?? month} last={today.slice(0, 7)} today={today} ongoing={data.ongoing} workouts={shown} selected={day} onChange={setMonth} onPick={pick} />
      <section className="mx-auto mb-6 max-w-xl">
        {isMissing ? <AddPast key={day} date={day} /> : <p className="text-suave">¿Te faltó cargar un día? Tocalo en el calendario.</p>}
      </section>
      {workouts.length === 0 && <p className="text-suave">Todavía no hay entrenamientos terminados. Cuando finalices uno, lo vas a ver acá.</p>}

      {weeks.map(([monday, items]) => (
        <section key={monday} className="mb-6">
          <h2 className="mb-1 font-semibold text-suave">{weekTitle(monday)}</h2>
          <ul className="grid items-start lg:grid-cols-2 lg:gap-x-8">
            {items.map((workout) => (
              <li key={workout.id} id={items.find((w) => w.date === workout.date) === workout ? cardId(workout.date) : undefined} className="scroll-mt-[calc(env(safe-area-inset-top)+1rem)]">
                <WorkoutCard workout={workout} gap={data.gaps.get(workout.id)} isOpen={workout.date === day} onToggle={() => open(workout.date === day ? null : workout.date)} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

/** Todos cerrados. Sin valor se abre el último. */
const CLOSED = 'lista'

function weekTitle(weekStart: string): string {
  const monday = parseLocalDate(weekStart)
  const year = monday.getFullYear() === new Date().getFullYear() ? '' : ` de ${monday.getFullYear()}`
  return `${formatWeek(monday)}${year}`
}

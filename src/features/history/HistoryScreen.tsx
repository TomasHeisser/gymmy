import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { usePlace } from '../../app/history'
import { paths } from '../../app/route'
import { ScreenTitle } from '../../app/ScreenTitle'
import { getGaps, getOngoingDate, getWorkouts } from '../../db/history'
import { db } from '../../db/schema'
import { localDate } from '../../domain/week'
import { WeekKindButton } from '../week/WeekKindButton'
import { AddPast } from './AddPast'
import { Calendar } from './Calendar'
import { DayPanel } from './DayPanel'
import { StreakLine } from './StreakLine'

/**
 * El calendario y, abajo, el día elegido. `view` es ese día: va en la ruta para
 * encontrarlo igual al volver de corregirlo. Sin elegir, es el último del mes.
 */
export function HistoryScreen({ view }: { view?: string }) {
  usePlace()
  const data = useLiveQuery(async () => {
    const all = await getWorkouts(db)
    return { workouts: all, gaps: await getGaps(db, all), ongoing: await getOngoingDate(db) }
  }, [])
  const today = localDate(new Date())
  const chosen = view && /^\d{4}-\d{2}-\d{2}$/.test(view) ? view : undefined
  const [month, setMonth] = useState((chosen ?? today).slice(0, 7))
  if (!data) return null

  const { workouts, gaps, ongoing } = data
  const shown = workouts.filter((w) => w.date.startsWith(month))
  const day = chosen?.startsWith(month) ? chosen : shown[0]?.date ?? null
  const done = shown.filter((w) => w.date === day)
  const isMissing = day !== null && day < today && done.length === 0

  return (
    <>
      <ScreenTitle actions={<WeekKindButton />}>Historial</ScreenTitle>
      <StreakLine />
      <div className="mt-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-10">
        <Calendar
          month={month} first={workouts.at(-1)?.date.slice(0, 7) ?? month} last={today.slice(0, 7)} today={today} ongoing={ongoing} workouts={shown} selected={day}
          onChange={setMonth}
          // Reemplaza la entrada: volver sale del historial, no recorre los días mirados.
          onPick={(date) => window.location.replace(paths.historyDay(date))}
        />
        <div aria-live="polite" className="space-y-3">
          {done.map((workout) => <DayPanel key={workout.id} workout={workout} gap={gaps.get(workout.id)} />)}
          {isMissing && <AddPast key={day} date={day} />}
          {workouts.length === 0
            ? <p className="text-suave">Todavía no hay entrenamientos terminados. Cuando finalices uno, lo vas a ver acá.</p>
            : !isMissing && <p className="text-[0.9375rem] text-suave">{shown.length === 0 && 'Este mes no entrenaste. '}¿Te faltó cargar un día? Tocalo en el calendario.</p>}
        </div>
      </div>
    </>
  )
}

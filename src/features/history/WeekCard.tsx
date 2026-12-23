import { useLiveQuery } from 'dexie-react-hooks'
import { getStreak } from '../../db/metrics'
import { db } from '../../db/schema'
import { getWeek } from '../../db/week'

/** Cómo viene la semana en curso y la racha. */
export function WeekCard() {
  const data = useLiveQuery(async () => {
    const now = new Date()
    const [week, streak] = await Promise.all([getWeek(db, now), getStreak(db, now)])
    return { days: week?.days ?? [], streak }
  }, [])
  if (!data?.streak) return null
  const { days, streak: { weeks, missing } } = data
  const done = days.filter((d) => d.status === 'trained' || d.status === 'recovered').length
  const goal = missing === 0 ? 'Esta semana ya suma.' : `${missing === 1 ? 'Falta 1 día' : `Faltan ${missing} días`} para sumar esta semana.`

  return (
    <section aria-label="Esta semana" className="mx-auto mb-6 max-w-xl rounded-xl bg-panel px-4 py-3">
      <p className="mb-2 flex justify-between gap-3 font-semibold">
        <span>{done} de {days.length} días esta semana</span>
        <span className={weeks > 0 ? 'text-ok' : 'text-suave'}>Racha: {weeks}</span>
      </p>
      <div aria-hidden className="flex gap-1.5">
        {days.map((d, i) => <span key={d.id} className={`h-2 grow rounded-full ${i < done ? 'bg-ok' : 'bg-linea'}`} />)}
      </div>
      <p className="mt-2 text-suave">{goal}</p>
    </section>
  )
}

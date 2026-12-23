import { useLiveQuery } from 'dexie-react-hooks'
import { getStreak } from '../../db/metrics'
import { db } from '../../db/schema'
import { getWeek } from '../../db/week'
import { formatDays } from '../../ui/format'

/** Cómo viene la semana en curso y la racha. */
export function WeekCard() {
  const data = useLiveQuery(async () => {
    const now = new Date()
    const [week, streak] = await Promise.all([getWeek(db, now), getStreak(db, now)])
    return { days: week?.days ?? [], streak }
  }, [])
  if (!data?.streak) return null
  const { days, streak: { days: streakDays, missing } } = data
  const done = days.filter((d) => d.status === 'trained' || d.status === 'recovered').length
  const goal = missing === 0 ? 'La racha ya sigue la semana que viene.' : `Con ${formatDays(missing)} más, la racha sigue la semana que viene.`

  return (
    <section aria-label="Esta semana" className="mx-auto mb-6 max-w-xl">
      <p className="mb-2 flex justify-between gap-3 font-semibold">
        <span>{done} de {days.length} días esta semana</span>
        <span className={streakDays > 0 ? 'text-acento' : 'text-suave'}>Racha: {formatDays(streakDays)}</span>
      </p>
      <div aria-hidden className="flex gap-1.5">
        {days.map((d, i) => <span key={d.id} className={`h-2 grow ${i < done ? 'bg-acento' : 'bg-linea'}`} />)}
      </div>
      <p className="mt-2 text-suave">{goal}</p>
    </section>
  )
}

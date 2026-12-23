import type { PastWorkout } from '../../db/history'
import { monthDays, parseLocalDate } from '../../domain/week'

const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D']
const monthName = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric' })

interface Props {
  /** AAAA-MM */
  month: string
  first: string
  last: string
  today: string
  workouts: PastWorkout[]
  /** Día abierto en la lista: el único en ámbar pleno. */
  selected: string | null
  onChange: (month: string) => void
  onPick: (date: string) => void
}

export function shiftMonth(month: string, by: number): string {
  const date = parseLocalDate(`${month}-01`)
  const moved = new Date(date.getFullYear(), date.getMonth() + by, 1)
  return `${moved.getFullYear()}-${String(moved.getMonth() + 1).padStart(2, '0')}`
}

export function Calendar({ month, first, last, today, workouts, selected, onChange, onPick }: Props) {
  const byDate = Map.groupBy(workouts, (w) => w.date)
  const title = monthName.format(parseLocalDate(`${month}-01`)).replace(' de ', ' ')
  const step = 'grid size-11 place-items-center rounded-xl border border-linea text-xl disabled:opacity-40'
  return (
    <section aria-label="Calendario" className="mx-auto mb-6 max-w-xl">
      <div className="mb-3 flex items-center justify-between gap-2">
        <button aria-label="Mes anterior" disabled={month <= first} onClick={() => onChange(shiftMonth(month, -1))} className={step}>‹</button>
        <h2 className="text-center text-xl font-bold leading-tight first-letter:uppercase">
          {title}
          <span className="block text-base font-normal text-suave">{byDate.size === 1 ? '1 día entrenado' : `${byDate.size} días entrenados`}</span>
        </h2>
        <button aria-label="Mes siguiente" disabled={month >= last} onClick={() => onChange(shiftMonth(month, 1))} className={step}>›</button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((d, i) => <span key={i} aria-hidden className="text-[0.9375rem] text-suave">{d}</span>)}
        {monthDays(month).map((date, i) => {
          if (date === null) return <span key={i} />
          const day = Number(date.slice(8))
          const done = byDate.get(date)
          const isToday = date === today
          if (!done) {
            return <span key={i} className={`grid h-11 place-items-center font-titulo text-xl ${isToday ? 'rounded-xl border border-suave' : date > today ? 'text-suave/50' : 'text-suave'}`}>{day}</span>
          }
          const names = done.map((w) => w.dayName).join(' y ')
          return (
            <button
              key={i}
              onClick={() => onPick(date)}
              aria-label={`${day}: ${names}`}
              aria-pressed={date === selected}
              className={`grid h-11 place-items-center rounded-xl bg-acento/20 font-titulo text-xl font-bold text-acento aria-pressed:bg-acento aria-pressed:text-sobre-acento ${isToday ? 'outline-2 outline-offset-1 outline-texto' : ''}`}
            >
              {day}
            </button>
          )
        })}
      </div>
    </section>
  )
}

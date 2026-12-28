import { ICONS } from '../../app/icons'
import { paths } from '../../app/route'
import type { PastWorkout } from '../../db/history'
import { monthDays, parseLocalDate } from '../../domain/week'

const cell = 'grid h-11 place-items-center rounded-lg font-titulo text-xl'
const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D']
const monthName = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric' })

interface Props {
  /** AAAA-MM */
  month: string
  first: string
  last: string
  today: string
  /** Día con un entrenamiento sin finalizar. */
  ongoing: string | null
  workouts: PastWorkout[]
  /** Día elegido: el único en ámbar. */
  selected: string | null
  onChange: (month: string) => void
  onPick: (date: string) => void
}

export function shiftMonth(month: string, by: number): string {
  const date = parseLocalDate(`${month}-01`)
  const moved = new Date(date.getFullYear(), date.getMonth() + by, 1)
  return `${moved.getFullYear()}-${String(moved.getMonth() + 1).padStart(2, '0')}`
}

export function Calendar({ month, first, last, today, ongoing, workouts, selected, onChange, onPick }: Props) {
  const byDate = Map.groupBy(workouts, (w) => w.date)
  const trained = byDate.size + (ongoing?.startsWith(month) && !byDate.has(ongoing) ? 1 : 0)
  const title = monthName.format(parseLocalDate(`${month}-01`)).replace(' de ', ' ')
  const step = 'grid size-11 place-items-center disabled:opacity-40'
  return (
    <section aria-label="Calendario" className="mb-4">
      <div className="mb-1 flex items-center justify-between gap-2">
        <button aria-label="Mes anterior" disabled={month <= first} onClick={() => onChange(shiftMonth(month, -1))} className={`${step} -ml-2.5`}>{ICONS.back}</button>
        <h2 className="text-center text-lg font-semibold leading-tight first-letter:uppercase">
          {title}
          <span className="block text-[0.9375rem] font-normal text-suave">{trained === 1 ? '1 día entrenado' : `${trained} días entrenados`}</span>
        </h2>
        <button aria-label="Mes siguiente" disabled={month >= last} onClick={() => onChange(shiftMonth(month, 1))} className={`${step} -mr-2.5`}>{ICONS.next}</button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((d, i) => <span key={i} aria-hidden className="text-[0.9375rem] text-suave">{d}</span>)}
        {monthDays(month).map((date, i) => {
          if (date === null) return <span key={i} />
          const day = Number(date.slice(8))
          const done = byDate.get(date)
          const isToday = date === today
          if (!done && date === ongoing) {
            return <a key={i} href={paths.today} aria-label={`${day}: entrenamiento en curso`} className={`${cell} bg-marca font-bold outline-2 -outline-offset-2 outline-texto`}>{day}</a>
          }
          if (!done && date >= today) {
            return <span key={i} className={`${cell} ${isToday ? 'outline-2 -outline-offset-2 outline-texto' : 'text-suave/50'}`}>{day}</span>
          }
          if (!done) {
            return (
              <button
                key={i}
                onClick={() => onPick(date)}
                aria-label={`${day}: sin entrenamiento`}
                aria-pressed={date === selected}
                className={`${cell} text-suave aria-pressed:bg-acento aria-pressed:font-bold aria-pressed:text-sobre-acento`}
              >
                {day}
              </button>
            )
          }
          const names = done.map((w) => w.dayName).join(' y ')
          return (
            <button
              key={i}
              onClick={() => onPick(date)}
              aria-label={`${day}: ${names}`}
              aria-pressed={date === selected}
              className={`${cell} bg-marca font-bold aria-pressed:bg-acento aria-pressed:text-sobre-acento ${isToday ? 'outline-2 outline-offset-1 outline-texto' : ''}`}
            >
              {day}
            </button>
          )
        })}
      </div>
    </section>
  )
}

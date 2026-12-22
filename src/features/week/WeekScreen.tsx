import { useLiveQuery } from 'dexie-react-hooks'
import { paths } from '../../app/route'
import { db } from '../../db/schema'
import { getStreak } from '../../db/metrics'
import { addPending, getWeek, type WeekView } from '../../db/week'
import { changeSessionDay, removeFromSession, setDeload } from '../../db/workouts'
import type { Streak } from '../../domain/metrics'
import { parseLocalDate, weekStart } from '../../domain/week'
import { Check } from '../../ui/Check'
import { Switch } from '../../ui/Switch'
import { formatPlan, formatWeek, formatWeekday } from '../../ui/format'

interface Props {
  now: Date
  selectedDayId: string | null
  onSelectDay: (id: string | null) => void
}

type Day = WeekView['days'][number]

export function WeekScreen({ now, selectedDayId, onSelectDay }: Props) {
  const week = useLiveQuery(() => getWeek(db, now), [now])
  const streak = useLiveQuery(() => getStreak(db, now), [now])
  if (!week) return null

  async function open(day: Day) {
    if (day.status !== 'in_progress') {
      await changeSessionDay(db, day.id)
      onSelectDay(day.id)
    }
    window.location.hash = paths.today
  }

  return (
    <>
      <h1 className="text-3xl font-bold">Esta semana</h1>
      <p className="mb-4 text-suave">{formatWeek(parseLocalDate(weekStart(now)))}</p>
      {streak && <StreakCard streak={streak} />}

      <ul className="space-y-2">
        {week.days.map((day) => (
          <li key={day.id}>
            <button
              // Con un entrenamiento en curso, primero hay que finalizarlo.
              disabled={week.inProgress && day.status !== 'in_progress'}
              onClick={() => void open(day)}
              className={`flex min-h-16 w-full items-center gap-3 rounded-xl border bg-panel px-4 py-2 text-left active:bg-linea ${day.status === 'next' || day.status === 'in_progress' ? 'border-acento' : 'border-transparent'}`}
            >
              <DayMark day={day} />
              <span className="grow">
                <span className="block text-lg font-semibold leading-snug">{day.name}</span>
                <span className="text-suave">{describe(day)}</span>
              </span>
              {(!week.inProgress || day.status === 'in_progress') && <span aria-hidden className="text-suave">›</span>}
            </button>
          </li>
        ))}
      </ul>

      {week.pending.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 text-xl font-bold">Pendientes</h2>
          <ul className="space-y-2">
            {week.pending.map((p) => (
              <li key={p.id} className="flex min-h-16 items-center justify-between gap-3 rounded-xl bg-panel px-4 py-2">
                <span>
                  <span className="block text-lg font-semibold leading-snug">{p.name}</span>
                  <span className="text-suave">{formatPlan(p)} · de {p.dayName}</span>
                </span>
                <button
                  onClick={() => void (p.addedToday ? removeFromSession(db, p.id) : addPending(db, p.id, selectedDayId))}
                  aria-label={`${p.addedToday ? 'Quitar de hoy' : 'Sumar a hoy'}: ${p.name}`}
                  className={`h-11 shrink-0 rounded-xl border px-3 font-semibold ${p.addedToday ? 'border-transparent text-suave' : 'border-linea'}`}
                >
                  {p.addedToday ? 'Quitar' : 'Sumar a hoy'}
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-suave">Lo que no recuperes antes del domingo queda como omitido.</p>
        </section>
      )}

      <a href={paths.history} className="mt-6 flex min-h-14 items-center justify-between rounded-xl bg-panel px-4 font-semibold">Calendario y entrenamientos <span aria-hidden className="text-suave">›</span></a>
      <div className="mt-2">
        <Switch
          label="Semana de descarga"
          hint="La semana que viene no trae estos pesos"
          on={week.isDeload}
          onChange={(on) => void setDeload(db, on)}
        />
      </div>
    </>
  )
}

function StreakCard({ streak: { weeks, missing } }: { streak: Streak }) {
  const goal = missing === 0 ? 'Esta semana ya suma.' : `${missing === 1 ? 'Falta 1 día' : `Faltan ${missing} días`} para sumar esta semana.`
  return (
    <p className="mb-4 flex items-center gap-3 rounded-xl bg-panel px-4 py-3">
      <span className={`text-3xl font-bold tabular-nums ${weeks > 0 ? 'text-ok' : 'text-suave'}`}>{weeks}</span>
      <span>
        <span className="block font-semibold">{weeks === 1 ? 'semana de racha' : 'semanas de racha'}</span>
        <span className="text-suave">{goal}</span>
      </span>
    </p>
  )
}

/** Tilde si está completo; si no, un anillo verde con lo que se hizo. Punteado si se salteó. */
function DayMark({ day }: { day: Day }) {
  if (day.missing === 0) return <Check on />
  const done = (day.total - day.missing) / day.total
  const isSkipped = day.status === 'skipped' && done === 0
  return (
    <svg aria-hidden viewBox="0 0 28 28" className="size-7 shrink-0 -rotate-90" fill="none" strokeWidth="3">
      <circle cx="14" cy="14" r="12" className={isSkipped ? 'stroke-suave' : 'stroke-linea'} strokeDasharray={isSkipped ? '3 3.28' : undefined} />
      {done > 0 && <circle cx="14" cy="14" r="12" pathLength="100" strokeDasharray={`${done * 100} 100`} className="stroke-ok" />}
    </svg>
  )
}

function describe(day: Day): string {
  const missing = day.missing === 0 ? 'completo' : day.missing === 1 ? 'falta 1 ejercicio' : `faltan ${day.missing} ejercicios`
  switch (day.status) {
    case 'in_progress': return `En curso · ${missing}`
    case 'trained': return `${formatWeekday(parseLocalDate(day.trainedOn!))} · ${missing}`
    case 'recovered': return 'Recuperado en otros días'
    case 'next': return 'Toca este día'
    case 'skipped': return `Salteado · ${missing}`
    case 'upcoming': return day.plannedWeekday === null ? 'Por hacer' : formatWeekday(new Date(2024, 0, day.plannedWeekday)) // 1/1/2024 fue lunes
  }
}

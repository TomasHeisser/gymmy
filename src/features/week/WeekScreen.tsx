import { useLiveQuery } from 'dexie-react-hooks'
import { paths } from '../../app/route'
import { db } from '../../db/schema'
import { addPending, getWeek, type WeekView } from '../../db/week'
import { changeSessionDay, removeFromSession, setDeload } from '../../db/workouts'
import { weekStart } from '../../domain/week'
import { Switch } from '../../ui/Switch'
import { formatPlan, formatWeek, formatWeekday, parseLocalDate } from '../../ui/format'

interface Props {
  now: Date
  selectedDayId: string | null
  onSelectDay: (id: string | null) => void
}

type Day = WeekView['days'][number]

export function WeekScreen({ now, selectedDayId, onSelectDay }: Props) {
  const week = useLiveQuery(() => getWeek(db, now), [now])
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

      <ul className="space-y-2">
        {week.days.map((day) => (
          <li key={day.id}>
            <button
              // Con un entrenamiento en curso, primero hay que finalizarlo.
              disabled={week.inProgress && day.status !== 'in_progress'}
              onClick={() => void open(day)}
              className={`flex min-h-16 w-full items-center justify-between gap-3 rounded-xl border bg-panel px-4 py-2 text-left active:bg-linea ${day.status === 'next' || day.status === 'in_progress' ? 'border-acento' : 'border-transparent'}`}
            >
              <span>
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

      <a href={paths.history} className="mt-6 flex min-h-14 items-center justify-between rounded-xl bg-panel px-4 font-semibold">Entrenamientos anteriores <span aria-hidden className="text-suave">›</span></a>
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

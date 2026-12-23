import type { WeekMetrics } from '../../domain/metrics'
import { parseLocalDate } from '../../domain/week'
import { formatWeek } from '../../ui/format'
import { formatShortDate, formatWhole, plural } from './labels'

interface Props {
  weeks: WeekMetrics[]
  selected: string
  onSelect: (weekStart: string) => void
}

/** Volumen arriba y días abajo, una columna por semana: comparten las semanas, no la escala. */
export function WeeksChart({ weeks, selected, onSelect }: Props) {
  const highest = Math.max(...weeks.map((w) => w.volumeKg), 1)
  const last = weeks.at(-1)!
  return (
    <figure>
      <figcaption className="text-suave">Volumen y días. Tocá una semana para verla.</figcaption>
      <div className="mt-2 flex items-start">
        {weeks.map((week) => {
          const isSelected = week.weekStart === selected
          const { done, planned } = week.adherence ?? { done: 0, planned: 0 }
          const fill = week.isDeload
            ? `border-2 border-b-0 ${isSelected ? 'border-acento' : 'border-suave'}`
            : isSelected ? 'bg-acento' : 'bg-suave/60'
          return (
            <button
              key={week.weekStart}
              onClick={() => onSelect(week.weekStart)}
              aria-pressed={isSelected}
              aria-label={describe(week)}
              className="flex min-w-0 max-w-12 flex-1 flex-col items-center gap-2 rounded-lg px-0.5 py-2 aria-pressed:bg-linea/60"
            >
              <span className="flex h-28 w-full max-w-6 items-end border-b border-suave/50">
                <span className={`w-full ${fill}`} style={{ height: `${(week.volumeKg / highest) * 100}%` }} />
              </span>
              <span className="flex flex-col gap-1">
                {Array.from({ length: planned }, (_, i) => (
                  <span key={i} className={`h-1.5 w-3.5 ${i >= done ? 'bg-linea' : isSelected ? 'bg-acento' : 'bg-suave'}`} />
                ))}
              </span>
            </button>
          )
        })}
      </div>
      {/* Con pocas semanas las columnas no llegan al borde: la última fecha queda bajo la suya. */}
      <div className="mt-1 flex justify-between text-[0.9375rem] text-suave" style={{ maxWidth: `${Math.max(weeks.length * 3, 11)}rem` }}>
        <span>{formatShortDate(weeks[0]!.weekStart)}</span>
        <span>{last.isCurrent ? 'Esta semana' : formatShortDate(last.weekStart)}</span>
      </div>
      <p className="mt-1 text-[0.9375rem] text-suave">
        Abajo, una raya por día planeado: clara si lo hiciste.
        {weeks.some((w) => w.isDeload) && ' Columna hueca: descarga.'}
      </p>
    </figure>
  )
}

function describe(week: WeekMetrics): string {
  const days = week.adherence ? `${week.adherence.done} de ${week.adherence.planned} días` : plural(week.workouts, 'entrenamiento', 'entrenamientos')
  return `${formatWeek(parseLocalDate(week.weekStart))}${week.isDeload ? ', descarga' : ''}${week.isPaused ? ', en pausa' : ''}: ${formatWhole(week.volumeKg)} kg, ${days}`
}

import type { BodyWeight } from '../../db/schema'
import { dayNumber, weeklyAverages } from '../../domain/nutrition'
import { formatKg } from '../../ui/format'
import { formatShortDate, round } from './format'

const WEEKS = 12
const STEPS = [0.5, 1, 2, 5, 10, 20, 50]

/** Límites y líneas de referencia del eje. Al menos 2 kg de alto, para no agrandar variaciones normales. */
function axis(values: number[]) {
  const min = Math.min(...values)
  const max = Math.max(...values)
  const step = STEPS.find((s) => Math.max(2, max - min) / s <= 4) ?? 100
  let low = Math.floor(min / step) * step
  let high = Math.ceil(max / step) * step
  while (high - low < 2) {
    low -= step
    high += step
  }
  const ticks = Array.from({ length: Math.round((high - low) / step) + 1 }, (_, i) => low + i * step)
  return { low, high, ticks }
}

/**
 * Las posiciones van en porcentajes: el gráfico ocupa todo el ancho sin que se
 * agranden el texto ni los puntos.
 */
export function WeightChart({ weights }: { weights: BodyWeight[] }) {
  const lastDay = dayNumber(weights.at(-1)!.date)
  const shown = weights.filter((w) => dayNumber(w.date) > lastDay - WEEKS * 7)
  if (shown.length < 2) return <p className="mt-4 text-suave">Con dos pesos cercanos aparece el gráfico.</p>

  const averages = weeklyAverages(shown)
  const first = averages[0]!
  const last = averages.at(-1)!
  const start = formatShortDate(shown[0]!.date)
  const end = formatShortDate(shown.at(-1)!.date)
  const firstDay = dayNumber(shown[0]!.date)
  const { low, high, ticks } = axis(shown.map((w) => w.weightKg))
  const x = (day: number) => `${((day - firstDay) / (lastDay - firstDay)) * 100}%`
  const y = (kg: number) => `${((high - kg) / (high - low)) * 100}%`
  const kg = (value: number) => formatKg(round(value, 1))

  return (
    <figure className="mt-6">
      <figcaption className="mb-4 flex flex-wrap gap-x-4 text-suave">
        <span className="flex items-center gap-2"><span aria-hidden className="h-0.5 w-5 bg-texto" />Promedio semanal (kg)</span>
        <span className="flex items-center gap-2"><span aria-hidden className="size-2 rounded-full bg-suave/50" />Cada peso</span>
      </figcaption>
      <div className="flex gap-3">
        <div aria-hidden className="relative h-32 w-11 shrink-0 text-suave tabular-nums">
          {ticks.map((tick) => (
            <span key={tick} className="absolute right-0 -translate-y-1/2" style={{ top: y(tick) }}>{formatKg(tick)}</span>
          ))}
        </div>
        <div className="min-w-0 flex-1 pr-2">
          <svg
            role="img"
            aria-label={averages.length > 1
              ? `Promedio semanal: de ${kg(first.averageKg)} a ${kg(last.averageKg)} kilos, entre el ${start} y el ${end}.`
              : `Promedio de la semana: ${kg(last.averageKg)} kilos.`}
            className="h-32 w-full overflow-visible"
          >
            {ticks.map((tick) => <line key={tick} x1="0" x2="100%" y1={y(tick)} y2={y(tick)} className="stroke-linea" />)}
            {shown.map((w) => (
              <circle key={w.id} cx={x(dayNumber(w.date))} cy={y(w.weightKg)} r="3" className="fill-suave/50">
                <title>{`${formatShortDate(w.date)}: ${formatKg(w.weightKg)} kg`}</title>
              </circle>
            ))}
            {averages.slice(1).map((week, i) => {
              const before = averages[i]!
              return (
                <line
                  key={week.weekStart}
                  x1={x(before.day)} y1={y(before.averageKg)} x2={x(week.day)} y2={y(week.averageKg)}
                  strokeWidth="2.5" strokeLinecap="round" className="stroke-texto"
                />
              )
            })}
            {averages.map((week) => (
              <circle key={week.weekStart} cx={x(week.day)} cy={y(week.averageKg)} r="5" strokeWidth="2" className={`stroke-panel ${week === last ? 'fill-acento' : 'fill-texto'}`}>
                <title>{`Semana del ${formatShortDate(week.weekStart)}: ${kg(week.averageKg)} kg`}</title>
              </circle>
            ))}
          </svg>
          <div aria-hidden className="mt-4 flex justify-between text-suave"><span>{start}</span><span>{end}</span></div>
        </div>
      </div>
    </figure>
  )
}

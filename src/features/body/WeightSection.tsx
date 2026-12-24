import { useRef, useState } from 'react'
import { deleteWeight, saveWeight } from '../../db/body'
import { type BodyWeight, db } from '../../db/schema'
import { inRange, LIMITS, weeklyAverages, weightTrend } from '../../domain/nutrition'
import { localDate, parseLocalDate, weekStart } from '../../domain/week'
import { formatDay, formatKg, formatWeek } from '../../ui/format'
import { NumberField } from '../../ui/NumberField'
import { primary, secondary } from '../../ui/button-styles'
import { ConfirmDelete, DateField } from './controls'
import { formatChange, formatLongDate, round } from './format'
import { WeightChart } from './WeightChart'

const WEEKS_SHOWN = 4

export function WeightSection({ weights, now }: { weights: BodyWeight[]; now: Date }) {
  const today = localDate(now)
  const [date, setDate] = useState<string | null>(null)
  const form = useRef<HTMLDivElement>(null)
  const selected = date ?? today

  return (
    <section>
      <div ref={form} className="scroll-mt-16 rounded-xl bg-panel p-4">
        {/* La clave reinicia el peso al cambiar de fecha. La fecha queda afuera para no perder el foco. */}
        <WeightForm key={selected} weights={weights} date={selected} isToday={selected === today} />
        <div className="grid grid-cols-[1fr_auto] items-end gap-3">
          <DateField label="Fecha" value={selected} max={today} onChange={(d) => setDate(d === today ? null : d)} />
          {selected !== today && <button onClick={() => setDate(null)} className={secondary}>Hoy</button>}
        </div>
      </div>
      {weights.length > 0 && (
        <>
          <Summary weights={weights} now={now} />
          <WeightChart weights={weights} />
          <WeightList
            weights={weights}
            onEdit={(d) => {
              setDate(d)
              form.current?.scrollIntoView()
            }}
          />
        </>
      )}
    </section>
  )
}

interface FormProps {
  weights: BodyWeight[]
  date: string
  isToday: boolean
}

function WeightForm({ weights, date, isToday }: FormProps) {
  const saved = weights.find((w) => w.date === date)?.weightKg
  const closest = saved ?? weights.findLast((w) => w.date < date)?.weightKg ?? weights[0]?.weightKg ?? null
  // `undefined` mientras no se tocó: así sigue mostrando lo guardado.
  const [draft, setDraft] = useState<number | null | undefined>(undefined)
  const [message, setMessage] = useState('')
  const value = draft === undefined ? closest : draft

  function change(next: number | null) {
    setDraft(next)
    setMessage('')
  }

  async function save() {
    if (!inRange(value, LIMITS.weightKg)) {
      setMessage(`Ingresá un peso entre ${LIMITS.weightKg.min} y ${LIMITS.weightKg.max} kg.`)
      return
    }
    try {
      await saveWeight(db, date, value)
      setDraft(undefined)
      setMessage('Guardado.')
    } catch {
      setMessage('No se pudo guardar. Probá de nuevo.')
    }
  }

  const step = (amount: number) => change(Math.max(0, round((value ?? 0) + amount, 1)))
  const stepButton = 'h-12 rounded-xl border border-linea text-2xl font-semibold disabled:opacity-50'

  return (
    <>
      <h2 className="text-xl font-bold">{isToday ? 'Peso de hoy' : `Peso del ${formatLongDate(date)}`}</h2>
      <p className="mb-3 text-suave">Pesate siempre en el mismo momento, mejor en ayunas.</p>
      <div className="grid grid-cols-[3.5rem_1fr_3.5rem] gap-2">
        <button aria-label="Bajar 100 gramos" disabled={value === null} onClick={() => step(-0.1)} className={stepButton}>−</button>
        <NumberField label="Peso en kilos" value={value} onChange={change} />
        <button aria-label="Subir 100 gramos" disabled={value === null} onClick={() => step(0.1)} className={stepButton}>+</button>
      </div>
      <button onClick={() => void save()} className={`mt-3 w-full ${primary}`}>{saved === undefined ? 'Guardar' : 'Corregir'}</button>
      <p role="status" className="mt-2 min-h-6">{message}</p>
    </>
  )
}

function Summary({ weights, now }: { weights: BodyWeight[]; now: Date }) {
  const weeks = weeklyAverages(weights)
  const last = weeks.at(-1)!
  const previous = weeks.at(-2)
  const trend = weightTrend(weights, now)
  return (
    <dl className="mt-6 grid grid-cols-2 border-y border-linea py-4">
      <div className="pr-4">
        <dt className="text-suave">
          {last.weekStart === weekStart(now) ? 'Promedio de esta semana' : `Promedio del ${formatWeek(parseLocalDate(last.weekStart))}`}
        </dt>
        <dd className="font-titulo text-4xl font-bold leading-none tabular-nums">{formatKg(round(last.averageKg, 1))} kg</dd>
        {previous && <dd className="mt-1 text-[0.9375rem] leading-snug text-suave">{formatChange(last.averageKg - previous.averageKg)} kg contra la semana anterior con datos</dd>}
      </div>
      <div className="border-l border-linea pl-4">
        <dt className="text-suave">Tendencia</dt>
        {trend.status === 'ready' ? (
          <>
            <dd className="font-titulo text-4xl font-bold leading-none tabular-nums">{formatChange(trend.kgPerWeek, 2)} kg</dd>
            <dd className="mt-1 text-[0.9375rem] leading-snug text-suave">por semana, según las últimas 6</dd>
          </>
        ) : (
          <dd>{trend.status === 'stale' ? 'Falta un peso reciente.' : 'Aparece con 3 semanas de datos.'}</dd>
        )}
      </div>
    </dl>
  )
}

/** Además de editar, es la versión en texto del gráfico. */
function WeightList({ weights, onEdit }: { weights: BodyWeight[]; onEdit: (date: string) => void }) {
  const [showAll, setShowAll] = useState(false)
  const [deleting, setDeleting] = useState<string | null>(null)
  const weeks = weeklyAverages(weights).reverse()

  return (
    <details className="mt-4 border-y border-linea">
      <summary className="flex min-h-14 cursor-pointer items-center justify-between font-semibold">
        Pesos cargados <span aria-hidden className="text-suave">⌄</span>
      </summary>
      {(showAll ? weeks : weeks.slice(0, WEEKS_SHOWN)).map((week) => (
        <section key={week.weekStart} className="border-t border-linea py-3">
          <h3 className="flex justify-between gap-3 text-suave">
            <span>{formatWeek(parseLocalDate(week.weekStart))}</span>
            <span className="shrink-0 tabular-nums">Promedio {formatKg(round(week.averageKg, 1))}</span>
          </h3>
          <ul>
            {weights.filter((w) => weekStart(parseLocalDate(w.date)) === week.weekStart).reverse().map((w) => {
              const day = formatDay(parseLocalDate(w.date))
              return (
                <li key={w.id}>
                  {deleting === w.date ? (
                    <div className="py-2">
                      <ConfirmDelete
                        question={`¿Borrar el peso del ${formatLongDate(w.date)}?`}
                        onCancel={() => setDeleting(null)}
                        onConfirm={() => {
                          setDeleting(null)
                          void deleteWeight(db, w.date)
                        }}
                      />
                    </div>
                  ) : (
                    <div className="flex items-center">
                      <span className="flex-1">{day}</span>
                      <span className="mr-2 font-semibold tabular-nums">{formatKg(w.weightKg)} kg</span>
                      <button onClick={() => onEdit(w.date)} aria-label={`Corregir ${day}`} className="h-11 px-2 text-acento">Corregir</button>
                      <button onClick={() => setDeleting(w.date)} aria-label={`Borrar ${day}`} className="-mr-2 h-11 px-2 text-suave">Borrar</button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      ))}
      {!showAll && weeks.length > WEEKS_SHOWN && (
        <button onClick={() => setShowAll(true)} className="h-12 w-full border-t border-linea font-semibold text-acento">Ver todos</button>
      )}
    </details>
  )
}

import { useState } from 'react'
import { deleteWeight } from '../../db/body'
import { type BodyWeight, db } from '../../db/schema'
import { weeklyAverages } from '../../domain/nutrition'
import { parseLocalDate, weekStart } from '../../domain/week'
import { formatDay, formatKg, formatWeek } from '../../ui/format'
import { ConfirmDelete } from './controls'
import { formatLongDate, round } from './format'
import { WeightSheet } from './WeightSheet'

const WEEKS_SHOWN = 4

/** Además de corregir, es la versión en texto del gráfico. */
export function WeightHistory({ weights }: { weights: BodyWeight[] }) {
  const [editing, setEditing] = useState<string | null>(null)
  const [showAll, setShowAll] = useState(false)
  const [deleting, setDeleting] = useState<string | null>(null)
  const weeks = weeklyAverages(weights).reverse()

  return (
    <>
      {weeks.length === 0 && <p className="text-suave">Todavía no cargaste ningún peso.</p>}
      {(showAll ? weeks : weeks.slice(0, WEEKS_SHOWN)).map((week) => (
        <section key={week.weekStart} className="border-b border-linea py-3">
          <h2 className="flex flex-wrap justify-between gap-x-3 text-suave">
            <span>{formatWeek(parseLocalDate(week.weekStart))}</span>
            <span className="shrink-0 tabular-nums">Promedio {formatKg(round(week.averageKg, 1))}</span>
          </h2>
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
                    <div className="flex flex-wrap items-center">
                      <span className="flex-1">{day}</span>
                      <span className="mr-2 font-semibold tabular-nums">{formatKg(w.weightKg)} kg</span>
                      <button onClick={() => setEditing(w.date)} aria-label={`Corregir ${day}`} className="h-11 px-2 font-semibold">Corregir</button>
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
        <button onClick={() => setShowAll(true)} className="h-12 w-full font-semibold">Ver todos</button>
      )}
      {editing && <WeightSheet weights={weights} date={editing} onClose={() => setEditing(null)} />}
    </>
  )
}

import { paths } from '../../app/route'
import type { Superset } from '../../db/workouts'
import { countDone } from '../../domain/supersets'

/** Paso a los otros ejercicios de la superserie. El que sigue se destaca. */
export function SupersetNav({ superset, currentId }: { superset: Superset; currentId: string }) {
  const isStarted = superset.members.some((m) => countDone(m) > 0)
  return (
    <nav aria-label="Superserie" className="mt-3 space-y-2">
      {superset.members.filter((m) => m.id !== currentId).map((m) => {
        const isNext = isStarted && m.id === superset.turnId
        const href = paths.exercise(m.id)
        return (
          <a
            key={m.id}
            href={href}
            onClick={(e) => {
              // Sin sumar al historial: el gesto de volver lleva a Hoy, no a cada vuelta de la superserie.
              e.preventDefault()
              window.location.replace(href)
            }}
            className={`flex min-h-14 items-center justify-between gap-3 rounded-xl border px-4 py-2 font-semibold ${isNext ? 'border-acento bg-acento text-sobre-acento' : 'border-linea bg-panel'}`}
          >
            <span>{isNext ? 'Sigue' : 'Superserie con'} {m.name}</span>
            <span className="shrink-0 tabular-nums">{countDone(m)}/{m.sets.filter((s) => s.type === 'working').length} ›</span>
          </a>
        )
      })}
    </nav>
  )
}

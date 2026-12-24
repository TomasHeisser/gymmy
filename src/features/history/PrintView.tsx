import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import type { PastWorkout } from '../../db/history'
import { workoutTags } from '../../domain/export'
import type { SetValues } from '../../domain/types'
import { parseLocalDate } from '../../domain/week'
import { formatKg, formatReps } from '../../ui/format'
import './print.css'

const longDate = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const shortDate = new Intl.DateTimeFormat('es-AR', { dateStyle: 'short' })
const PREFIX = { warmup: 'Calent. ', working: '', drop: 'Drop ' }

const isInstalledOnPhone = () => navigator.maxTouchPoints > 0 && window.matchMedia('(display-mode: standalone)').matches

/**
 * Va fuera de #root para poder ocultar el resto de la app al imprimir. Se muestra
 * antes de imprimir porque Safari exige que `print()` salga directo de un toque.
 */
export function PrintView({ workouts, onClose }: { workouts: PastWorkout[]; onClose: () => void }) {
  const closeButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const root = document.getElementById('root')
    const opener = document.activeElement
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    root?.setAttribute('inert', '')
    closeButton.current?.focus()
    window.addEventListener('keydown', onKey)
    return () => {
      root?.removeAttribute('inert')
      window.removeEventListener('keydown', onKey)
      if (opener instanceof HTMLElement) opener.focus()
    }
  }, [onClose])

  const first = parseLocalDate(workouts.at(-1)!.date)
  const last = parseLocalDate(workouts[0]!.date)

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Vista para imprimir" className="print-view">
      <div className="print-bar">
        <div>
          <button ref={closeButton} onClick={onClose} className="h-12 rounded-xl border border-linea px-5 font-semibold">Cerrar</button>
          <button onClick={() => window.print()} className="h-12 rounded-xl bg-acento px-5 font-semibold text-sobre-acento">Imprimir o guardar PDF</button>
        </div>
        {isInstalledOnPhone() && <p className="mt-2 text-suave">Si no se abre el menú de impresión, exportá un backup y hacelo desde Gymmy en la Mac.</p>}
      </div>

      <article className="print-page">
        <h1>Historial de entrenamientos</h1>
        <p>{shortDate.format(first)} al {shortDate.format(last)} · {workouts.length} {workouts.length === 1 ? 'entrenamiento' : 'entrenamientos'} · kg × reps</p>
        {workouts.map((workout) => (
          <section key={workout.id}>
            <h2>{workout.dayName}</h2>
            <p>{[longDate.format(parseLocalDate(workout.date)), `${workout.minutes} min`, ...workoutTags(workout)].join(' · ')}</p>
            <table>
              <tbody>
                {workout.exercises.filter((e) => e.sets.length > 0).map((exercise) => (
                  <tr key={exercise.id}>
                    <th scope="row">{exercise.name}{exercise.isUnilateral && ' (por lado)'}</th>
                    <td>{exercise.sets.map(describe).join(' · ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
      </article>
    </div>,
    document.body,
  )
}

const describe = (set: SetValues) =>
  `${PREFIX[set.type]}${set.weightKg === null ? '—' : formatKg(set.weightKg)} × ${formatReps(set.reps ?? '—', set.toFailure)}`

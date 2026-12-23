import { paths } from '../../app/route'
import type { PastWorkout } from '../../db/history'
import { parseLocalDate } from '../../domain/week'
import { formatDay, formatSets } from '../../ui/format'
import { Tags } from './Tags'

interface Props {
  workout: PastWorkout
  isOpen: boolean
  onToggle: () => void
}

/** Lo que se hizo, para leer. Los cambios se hacen en otra pantalla: acá un toque no modifica nada. */
export function WorkoutCard({ workout, isOpen, onToggle }: Props) {
  return (
    <div className="rounded-xl bg-panel">
      <button onClick={onToggle} aria-expanded={isOpen} className="flex min-h-16 w-full items-center justify-between gap-3 rounded-xl px-4 py-2 text-left active:bg-linea">
        <span className="min-w-0">
          <span className="block text-lg font-semibold leading-snug wrap-anywhere">{workout.dayName}<Tags {...workout} /></span>
          <span className="text-suave">{formatDay(parseLocalDate(workout.date))} · {workout.minutes} min · {countSets(workout)}</span>
        </span>
        <span aria-hidden className={`text-suave ${isOpen ? '-rotate-90' : 'rotate-90'}`}>›</span>
      </button>
      {isOpen && (
        <div className="border-t border-linea px-4 pb-2 pt-3">
          <ul className="space-y-2.5">
            {workout.exercises.filter((e) => e.sets.length > 0).map((e) => (
              <li key={e.id}>
                <span className="block font-semibold leading-snug">{e.name}</span>
                <span className="tabular-nums text-suave">{formatSets(e.sets)}</span>
              </li>
            ))}
          </ul>
          <a href={paths.workout(workout.id)} aria-label={`Corregir ${workout.dayName}`} className="-ml-2 mt-1 inline-flex min-h-11 items-center px-2 font-semibold text-acento">Corregir</a>
        </div>
      )}
    </div>
  )
}

/** Series efectivas, igual que en Hoy: los calentamientos y drops no suman (RN-07). */
function countSets({ exercises }: PastWorkout): string {
  const count = exercises.flatMap((e) => e.sets).filter((s) => s.type === 'working').length
  return count === 1 ? '1 serie' : `${count} series`
}

import { paths } from '../../app/route'
import type { PastWorkout } from '../../db/history'
import type { Gap } from '../../domain/completion'
import { parseLocalDate } from '../../domain/week'
import { formatDay, formatSets } from '../../ui/format'
import { Tags } from './Tags'

interface Props {
  workout: PastWorkout
  /** Solo si faltó algo de lo planeado para ese día. */
  gap?: Gap
}

/** Lo que se hizo, para leer. Los cambios se hacen en otra pantalla: acá un toque no modifica nada. */
export function DayPanel({ workout, gap }: Props) {
  return (
    <section aria-label={workout.dayName} className="rounded-2xl bg-panel px-3.5 pb-1 pt-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 pb-2.5">
          <h2 className="font-titulo text-[1.625rem] font-bold uppercase leading-none wrap-anywhere">{workout.dayName}</h2>
          <p className="mt-1 text-[0.9375rem] text-suave">{formatDay(parseLocalDate(workout.date))} · {workout.minutes} min · {countSets(workout)}<Tags {...workout} /></p>
          {gap && <p className="text-[0.9375rem] text-suave">{gap.done} de {gap.total} ejercicios{gap.elsewhere > 0 && ` · ${gap.elsewhere} más en otro día`}</p>}
        </div>
        <a href={paths.workout(workout.id)} aria-label={`Corregir ${workout.dayName}`} className="-mr-2 -mt-2 inline-flex min-h-11 shrink-0 items-center px-2 font-semibold">Corregir</a>
      </div>
      <ul>
        {workout.exercises.filter((e) => e.sets.length > 0).map((e) => (
          <li key={e.id} className="border-t border-linea py-2">
            <span className="block font-semibold leading-snug">{e.name}</span>
            <span className="tabular-nums text-suave">{formatSets(e.sets)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Series efectivas, igual que en Hoy: las aproximaciones y los drops no suman (RN-07). */
function countSets({ exercises }: PastWorkout): string {
  const count = exercises.flatMap((e) => e.sets).filter((s) => s.type === 'working').length
  return count === 1 ? '1 serie' : `${count} series`
}

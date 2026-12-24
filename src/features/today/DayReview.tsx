import { useState } from 'react'
import { paths } from '../../app/route'
import type { PastWorkout } from '../../db/history'
import { db } from '../../db/schema'
import { discardWorkout, type DoneElsewhere, trainAgain } from '../../db/today'
import { finishSession } from '../../db/workouts'
import { parseLocalDate } from '../../domain/week'
import { formatSets, formatWeekday } from '../../ui/format'

const secondary = 'grid min-h-12 w-full place-items-center rounded-xl border border-linea px-4 py-2 font-semibold'
const primary = 'min-h-12 w-full rounded-xl bg-acento px-4 py-2 font-semibold text-sobre-acento'
const danger = 'min-h-12 w-full rounded-xl bg-peligro px-4 py-2 font-semibold text-fondo'

interface ReviewProps {
  workout: PastWorkout
  dayId: string
  /** Lo de este día que se hizo en otros entrenamientos de la semana. */
  rest: DoneElsewhere[]
  /** Ejercicios del día que no se hicieron en la semana. */
  missing: string[]
  /** Con otro entrenamiento en curso solo se mira. */
  canTrain: boolean
}

/** Un día ya hecho esta semana: qué se levantó en cada ejercicio. */
export function DayReview({ workout, dayId, rest, missing, canTrain }: ReviewProps) {
  return (
    <>
      <ul>
        {workout.exercises.filter((e) => e.sets.length > 0).map((e) => (
          <li key={e.id} className="border-b border-linea py-2.5">
            <span className="block text-lg font-semibold leading-tight">{e.name}</span>
            <span className="tabular-nums text-suave">{formatSets(e.sets)}</span>
          </li>
        ))}
        {rest.map((e, i) => (
          <li key={i} className="border-b border-linea py-2.5">
            <span className="block text-lg font-semibold leading-tight">{e.name}</span>
            <span className="tabular-nums text-suave">{formatSets(e.sets)} · el {formatWeekday(parseLocalDate(e.date)).toLowerCase()}</span>
          </li>
        ))}
      </ul>
      {missing.length > 0 && <p className="mt-4 text-suave">Te faltó: {missing.join(', ')}.</p>}
      <div className="mt-4 space-y-3">
        <a href={paths.workout(workout.id)} className={secondary}>Corregir</a>
        {canTrain && (
          <button onClick={() => void trainAgain(db, dayId)} className={secondary}>
            {missing.length > 0 ? 'Hacer lo que falta' : 'Entrenar este día otra vez'}
          </button>
        )}
      </div>
    </>
  )
}

interface SwitchProps {
  current: { dayName: string; sets: number }
  /** Día al que se quiere pasar. */
  target: string
  onStay: () => void
  /** Ya no hay nada en curso: el día elegido pasa a ser el de hoy. */
  onSwitch: () => void
}

/** Hay un entrenamiento en curso y se eligió otro día: decide qué pasa con lo hecho. */
export function SwitchDay({ current: { dayName, sets }, target, onStay, onSwitch }: SwitchProps) {
  const [isDiscarding, setIsDiscarding] = useState(false)
  const count = sets === 1 ? '1 serie hecha' : `${sets} series hechas`

  if (isDiscarding) {
    return (
      <section className="space-y-3 rounded-xl bg-panel p-4">
        <p>Se borra el entrenamiento de {dayName}, con {count}. No se puede deshacer.</p>
        <button onClick={() => void discardWorkout(db).then(onSwitch)} className={danger}>Borrar y pasar a {target}</button>
        <button onClick={() => setIsDiscarding(false)} className={secondary}>Cancelar</button>
      </section>
    )
  }
  return (
    <section className="space-y-3 rounded-xl bg-panel p-4">
      <p>Tenés <strong>{dayName}</strong> en curso, con {count}.</p>
      <button onClick={onStay} className={primary}>Seguir con {dayName}</button>
      <button onClick={() => void finishSession(db).then(onSwitch)} className={secondary}>Terminar {dayName} y pasar a {target}</button>
      <button onClick={() => setIsDiscarding(true)} className={secondary}>Era una prueba: borrarlo</button>
    </section>
  )
}

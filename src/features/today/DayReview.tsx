import { useState } from 'react'
import { paths } from '../../app/route'
import type { PastWorkout } from '../../db/history'
import { db } from '../../db/schema'
import { discardWorkout, trainAgain } from '../../db/today'
import { finishSession } from '../../db/workouts'
import { formatSets } from '../../ui/format'

const secondary = 'grid min-h-12 w-full place-items-center rounded-xl border border-linea bg-panel px-4 py-2 font-semibold'
const primary = 'min-h-12 w-full rounded-xl bg-acento px-4 py-2 font-semibold text-sobre-acento'

interface ReviewProps {
  workout: PastWorkout
  dayId: string
  /** Ejercicios del día que no se hicieron en la semana. */
  missing: string[]
  /** Con otro entrenamiento en curso solo se mira. */
  canTrain: boolean
}

/** Un día ya hecho esta semana: qué se levantó en cada ejercicio. */
export function DayReview({ workout, dayId, missing, canTrain }: ReviewProps) {
  return (
    <>
      <ul className="space-y-2">
        {workout.exercises.filter((e) => e.sets.length > 0).map((e) => (
          <li key={e.id} className="rounded-xl bg-panel px-4 py-3">
            <span className="block text-lg font-semibold leading-snug">{e.name}</span>
            <span className="tabular-nums text-suave">{formatSets(e.sets)}</span>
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
}

/** Hay un entrenamiento en curso y se eligió otro día: decide qué pasa con lo hecho. */
export function SwitchDay({ current: { dayName, sets }, target, onStay }: SwitchProps) {
  const [isDiscarding, setIsDiscarding] = useState(false)
  const count = sets === 1 ? '1 serie hecha' : `${sets} series hechas`

  if (isDiscarding) {
    return (
      <section className="space-y-3 rounded-xl bg-panel p-4">
        <p>Se borra el entrenamiento de {dayName}, con {count}. No se puede deshacer.</p>
        <button onClick={() => void discardWorkout(db)} className={primary}>Borrar y pasar a {target}</button>
        <button onClick={() => setIsDiscarding(false)} className={secondary}>Cancelar</button>
      </section>
    )
  }
  return (
    <section className="space-y-3 rounded-xl bg-panel p-4">
      <p>Tenés <strong>{dayName}</strong> en curso, con {count}.</p>
      <button onClick={onStay} className={primary}>Seguir con {dayName}</button>
      <button onClick={() => void finishSession(db)} className={secondary}>Terminar {dayName} y pasar a {target}</button>
      <button onClick={() => setIsDiscarding(true)} className={secondary}>Era una prueba: borrarlo</button>
    </section>
  )
}

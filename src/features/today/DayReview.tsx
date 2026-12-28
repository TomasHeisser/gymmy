import { useState } from 'react'
import { paths } from '../../app/route'
import type { PastWorkout } from '../../db/history'
import { db } from '../../db/schema'
import { discardWorkout, type DoneElsewhere, trainAgain } from '../../db/today'
import { finishSession, moveSession } from '../../db/workouts'
import { parseLocalDate } from '../../domain/week'
import { formatSets, formatWeekday } from '../../ui/format'
import { danger, primary, secondary } from '../../ui/button-styles'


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
      <ul className="rounded-2xl bg-panel px-3.5">
        {workout.exercises.filter((e) => e.sets.length > 0).map((e) => (
          <li key={e.id} className="border-b border-linea py-2.5 last:border-transparent">
            <span className="block text-lg font-semibold leading-tight">{e.name}</span>
            <span className="tabular-nums text-suave">{formatSets(e.sets)}</span>
          </li>
        ))}
        {rest.map((e, i) => (
          <li key={i} className="border-b border-linea py-2.5 last:border-transparent">
            <span className="block text-lg font-semibold leading-tight">{e.name}</span>
            <span className="tabular-nums text-suave">{formatSets(e.sets)} · el {formatWeekday(parseLocalDate(e.date)).toLowerCase()}</span>
          </li>
        ))}
      </ul>
      {missing.length > 0 && <p className="mt-4 text-suave">Te faltó: {missing.join(', ')}.</p>}
      <div className="mt-4 space-y-3">
        <a href={paths.workout(workout.id)} className={`${secondary} grid place-items-center`}>Corregir</a>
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
  targetId: string
  onStay: () => void
  /** El día elegido pasa a ser el de hoy. */
  onSwitch: () => void
}

/** Hay un entrenamiento en curso y se eligió otro día: decide qué pasa con lo hecho. */
export function SwitchDay({ current: { dayName, sets }, target, targetId, onStay, onSwitch }: SwitchProps) {
  const [isDiscarding, setIsDiscarding] = useState(false)
  const count = sets === 1 ? '1 serie hecha' : `${sets} series hechas`

  if (isDiscarding) {
    return (
      <section className="space-y-3 rounded-2xl bg-panel p-4">
        <p>Se borra el entrenamiento de {dayName}, con {count}. No se puede deshacer.</p>
        <button onClick={() => void discardWorkout(db).then(onSwitch)} className={`${danger} w-full`}>Borrar y pasar a {target}</button>
        <button onClick={() => setIsDiscarding(false)} className={`${secondary} w-full`}>Cancelar</button>
      </section>
    )
  }
  return (
    <section className="space-y-3 rounded-2xl bg-panel p-4">
      <p>Tenés <strong>{dayName}</strong> en curso, con {count}. ¿Estás haciendo {target}?</p>
      <button onClick={() => void moveSession(db, targetId).then(onSwitch)} className={`${primary} w-full`}>Sí, pasar a {target}</button>
      <button onClick={onStay} className={`${secondary} w-full`}>No, seguir con {dayName}</button>
      <button onClick={() => void finishSession(db).then(onSwitch)} className={`${secondary} w-full`}>Terminar {dayName} y empezar {target}</button>
      <button onClick={() => setIsDiscarding(true)} className={`${secondary} w-full`}>Borrar lo de {dayName}</button>
    </section>
  )
}

import { useState } from 'react'
import { type DayView, type PlannedExercise, type PlannedValues, removePlanned, updatePlanned } from '../../db/routines'
import { db, type Exercise } from '../../db/schema'
import { NumberField } from '../../ui/NumberField'
import { MUSCLES } from '../../ui/muscles'
import { EQUIPMENT } from './labels'
import { leaveTo, links, useScrollToTop } from './nav'
import { BackLink, Confirm, ErrorText, Field, RestSelect, useAction } from './parts'
import { button, primary } from './styles'

interface Props {
  routineId: string
  day: DayView
  planned: PlannedExercise
}

export function PlannedForm({ routineId, day, planned }: Props) {
  const { exercise } = planned
  const [values, setValues] = useState<PlannedValues>({
    sets: planned.sets, repsMin: planned.repsMin, repsMax: planned.repsMax, restSeconds: planned.restSeconds, initialWeightKg: planned.initialWeightKg,
  })
  const [removing, setRemoving] = useState(false)
  useScrollToTop()
  const { error, run } = useAction()
  const set = (change: Partial<PlannedValues>) => setValues((v) => ({ ...v, ...change }))
  const back = links.day(routineId, day.id)

  return (
    <>
      <BackLink href={back}>{day.name}</BackLink>
      <h1 className="text-2xl font-bold leading-tight wrap-anywhere">{exercise.name}</h1>
      <p className="mb-4 text-suave">{MUSCLES[exercise.primaryMuscle]} · {EQUIPMENT[exercise.equipment]}</p>
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault()
          void run(async () => {
            await updatePlanned(db, planned.id, values)
            leaveTo(back)
          })
        }}
      >
        <div className="grid grid-cols-3 gap-3">
          <Field label="Series"><NumberField label="Series" integer value={values.sets} onChange={(sets) => set({ sets })} /></Field>
          <Field label="Reps mín."><NumberField label="Reps mínimas" integer value={values.repsMin} onChange={(repsMin) => set({ repsMin })} /></Field>
          <Field label="Reps máx."><NumberField label="Reps máximas" integer value={values.repsMax} onChange={(repsMax) => set({ repsMax })} /></Field>
        </div>
        <Field label="Descanso">
          <RestSelect value={values.restSeconds} inherited={exercise.defaultRestSeconds} onChange={(restSeconds) => set({ restSeconds })} />
        </Field>
        <Field label="Peso inicial (kg)" hint={`${weightHint(exercise)} Se usa solo la primera vez; podés dejarlo vacío.`}>
          <NumberField label="Peso inicial, kilos" value={values.initialWeightKg} onChange={(initialWeightKg) => set({ initialWeightKg })} />
        </Field>
        <div>
          <ErrorText>{error}</ErrorText>
          <button className={`${primary} mt-3 w-full`}>Guardar</button>
        </div>
      </form>

      <a href={links.plannedData(routineId, day.id, planned.id)} className={`${button} mt-6 flex items-center justify-between px-4`}>
        Datos del ejercicio <span aria-hidden className="text-suave">›</span>
      </a>
      {removing ? (
        <Confirm
          text={`¿Quitarlo de ${day.name}? Lo ya entrenado no se pierde.`}
          confirm="Quitar"
          onCancel={() => setRemoving(false)}
          onConfirm={() => void run(async () => {
            await removePlanned(db, planned.id)
            leaveTo(back)
          })}
        />
      ) : (
        <button onClick={() => setRemoving(true)} className={`${button} mt-3 w-full`}>Quitar del día</button>
      )}
    </>
  )
}

/** RN-05: qué peso se anota. */
function weightHint({ equipment, usesTwoDumbbells, isUnilateral }: Exercise): string {
  if (equipment === 'bodyweight') return 'Solo el lastre.'
  if (equipment === 'barbell') return 'El total, con la barra.'
  if (equipment === 'dumbbell' && usesTwoDumbbells) return 'El de una mancuerna.'
  return isUnilateral ? 'El de un lado.' : 'El total.'
}

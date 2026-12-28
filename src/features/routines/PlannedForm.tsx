import { useState } from 'react'
import { paths } from '../../app/route'
import { UnsavedChanges } from '../../app/UnsavedChanges'
import { Back } from '../../app/Back'
import { usePlace } from '../../app/history'
import { type DayView, type PlannedExercise, type PlannedValues, removePlanned, updatePlanned } from '../../db/routines'
import { db } from '../../db/schema'
import { MUSCLES } from '../../ui/muscles'
import { EQUIPMENT } from './labels'
import { leaveTo, links } from './nav'
import { Confirm, ErrorText, useAction } from './parts'
import { PlannedFields, valuesOf } from './PlannedFields'
import { dangerOutline, primary, secondary } from '../../ui/button-styles'
import { Title } from '../../ui/Title'

interface Props {
  routineId: string
  day: DayView
  planned: PlannedExercise
  /** Si se abrió desde el entrenamiento, a dónde volver. */
  exerciseHref?: string
}

export function PlannedForm({ routineId, day, planned, exerciseHref }: Props) {
  const { exercise } = planned
  const [values, setValues] = useState(() => valuesOf(planned))
  const [initial] = useState(values)
  const [removing, setRemoving] = useState(false)
  usePlace()
  const { error, run } = useAction()
  const set = (change: Partial<PlannedValues>) => setValues((v) => ({ ...v, ...change }))
  const back = exerciseHref ?? links.day(routineId, day.id)

  return (
    <>
      <UnsavedChanges isDirty={JSON.stringify(values) !== JSON.stringify(initial)} />
      <Back href={back}>{exerciseHref ? 'Volver al entrenamiento' : day.name}</Back>
      <Title className="mb-1">{exercise.name}</Title>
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
        <PlannedFields exercise={exercise} values={values} onChange={set} />
        <div>
          <ErrorText>{error}</ErrorText>
          <button className={`${primary} mt-3 w-full`}>Guardar</button>
        </div>
      </form>

      {!exerciseHref && (
        <a href={links.plannedData(routineId, day.id, planned.id)} className={`${secondary} mt-6 flex items-center justify-between px-4`}>
          Datos del ejercicio <span aria-hidden className="text-suave">›</span>
        </a>
      )}
      {removing ? (
        <Confirm
          text={`¿Quitarlo de ${day.name}? Lo ya entrenado no se pierde.`}
          confirm="Quitar"
          onCancel={() => setRemoving(false)}
          onConfirm={() => void run(async () => {
            await removePlanned(db, planned.id)
            leaveTo(exerciseHref ? paths.today : back)
          })}
        />
      ) : (
        <button onClick={() => setRemoving(true)} className={`${dangerOutline} mt-3 w-full`}>Quitar del día</button>
      )}
    </>
  )
}

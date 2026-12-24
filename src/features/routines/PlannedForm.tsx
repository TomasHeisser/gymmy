import { useState } from 'react'
import { paths } from '../../app/route'
import { type DayView, type PlannedExercise, type PlannedValues, removePlanned, updatePlanned } from '../../db/routines'
import { db, type Exercise } from '../../db/schema'
import { MAX_SETS, resizeTargets } from '../../domain/routine-edits'
import type { FailureGoal } from '../../domain/types'
import { NumberField } from '../../ui/NumberField'
import { MUSCLES } from '../../ui/muscles'
import { EQUIPMENT } from './labels'
import { leaveTo, links, useScrollToTop } from './nav'
import { BackLink, Confirm, ErrorText, Field, RestSelect, useAction } from './parts'
import { button, primary } from './styles'
import { Title } from '../../ui/Title'

const option = 'min-h-11 rounded-lg px-2 font-semibold text-suave aria-pressed:bg-linea aria-pressed:text-texto'

interface Props {
  routineId: string
  day: DayView
  planned: PlannedExercise
  /** Si se abrió desde el entrenamiento, a dónde volver. */
  exerciseHref?: string
}

export function PlannedForm({ routineId, day, planned, exerciseHref }: Props) {
  const { exercise } = planned
  const [values, setValues] = useState<PlannedValues>({
    sets: planned.sets, repsMin: planned.repsMin, repsMax: planned.repsMax, repsBySet: planned.repsBySet ?? null, restSeconds: planned.restSeconds, initialWeightKg: planned.initialWeightKg, failureGoal: planned.failureGoal ?? null,
  })
  const [removing, setRemoving] = useState(false)
  useScrollToTop()
  const { error, run } = useAction()
  const set = (change: Partial<PlannedValues>) => setValues((v) => ({ ...v, ...change }))
  const back = exerciseHref ?? links.day(routineId, day.id)

  return (
    <>
      <BackLink href={back}>{exerciseHref ? 'Volver al entrenamiento' : day.name}</BackLink>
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
        <RepsFields values={values} onChange={set} />
        <FailureField value={values.failureGoal ?? null} onChange={(failureGoal) => set({ failureGoal })} />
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

      {!exerciseHref && (
        <a href={links.plannedData(routineId, day.id, planned.id)} className={`${button} mt-6 flex items-center justify-between px-4`}>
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
        <button onClick={() => setRemoving(true)} className={`${button} mt-3 w-full`}>Quitar del día</button>
      )}
    </>
  )
}

const FAILURE_GOALS: { value: FailureGoal | null; label: string }[] = [{ value: null, label: 'Ninguna' }, { value: 'last', label: 'Última serie' }, { value: 'all', label: 'Todas' }]

function FailureField({ value, onChange }: { value: FailureGoal | null; onChange: (value: FailureGoal | null) => void }) {
  return (
    <div role="group" aria-labelledby="al-fallo">
      <p id="al-fallo" className="mb-1 font-semibold">Al fallo</p>
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-panel p-1">
        {FAILURE_GOALS.map((goal) => (
          <button key={goal.label} type="button" aria-pressed={value === goal.value} onClick={() => onChange(goal.value)} className={option}>{goal.label}</button>
        ))}
      </div>
      {value && <p className="mt-1 text-[0.9375rem] text-suave">Se marca sola al confirmar; si no llegaste, la sacás con un toque. No cambia cuándo te sugiere subir.</p>}
    </div>
  )
}

/** El mismo rango para todas las series, o un objetivo para cada una. */
function RepsFields({ values, onChange }: { values: PlannedValues; onChange: (change: Partial<PlannedValues>) => void }) {
  const { sets, repsMin, repsMax, repsBySet } = values
  const targets = resizeTargets(repsBySet ?? [repsMax], Math.min(sets ?? 0, MAX_SETS))
  return (
    <>
      <div role="group" aria-label="Repeticiones" className="grid grid-cols-2 gap-1 rounded-xl bg-panel p-1">
        <button type="button" aria-pressed={!repsBySet} onClick={() => onChange({ repsBySet: null })} className={option}>Mismo rango</button>
        <button type="button" aria-pressed={!!repsBySet} onClick={() => { if (!repsBySet) onChange({ repsBySet: targets }) }} className={option}>Reps por serie</button>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Series"><NumberField label="Series" integer value={sets} onChange={(next) => onChange({
          // Al achicar se conservan las que sobran, por si se vuelve atrás: al guardar se recortan.
          sets: next, repsBySet: repsBySet && next !== null && next > repsBySet.length ? resizeTargets(repsBySet, Math.min(next, MAX_SETS)) : repsBySet,
        })} /></Field>
        {!repsBySet && (
          <>
            <Field label="Reps mín."><NumberField label="Reps mínimas" integer value={repsMin} onChange={(next) => onChange({ repsMin: next })} /></Field>
            <Field label="Reps máx."><NumberField label="Reps máximas" integer value={repsMax} onChange={(next) => onChange({ repsMax: next })} /></Field>
          </>
        )}
      </div>
      {repsBySet && (
        <div className="grid grid-cols-4 gap-3">
          {targets.map((reps, i) => (
            <Field key={i} label={`Serie ${i + 1}`}>
              <NumberField label={`Reps de la serie ${i + 1}`} integer value={reps} onChange={(next) => onChange({ repsBySet: (repsBySet.length > targets.length ? repsBySet : targets).with(i, next) })} />
            </Field>
          ))}
        </div>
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

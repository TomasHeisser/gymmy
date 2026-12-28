import { useId } from 'react'
import type { PlannedExercise, PlannedValues } from '../../db/routines'
import type { Exercise } from '../../db/schema'
import { MAX_SETS, resizeTargets } from '../../domain/routine-edits'
import type { FailureGoal, WarmupSets } from '../../domain/types'
import { NumberField } from '../../ui/NumberField'
import { Field, RestSelect } from './parts'

const option = 'min-h-11 rounded-lg px-2 font-semibold text-suave aria-pressed:bg-linea aria-pressed:text-texto'

/** Lo que se puede cambiar. Los opcionales que no se usan van en `null`. */
export const valuesOf = (p: PlannedExercise): PlannedValues => ({
  sets: p.sets, repsMin: p.repsMin, repsMax: p.repsMax, repsBySet: p.repsBySet ?? null, restSeconds: p.restSeconds,
  initialWeightKg: p.initialWeightKg, failureGoal: p.failureGoal ?? null, warmupSets: p.warmupSets ?? null,
})

interface Props {
  exercise: Exercise
  values: PlannedValues
  onChange: (change: Partial<PlannedValues>) => void
}

/** Los campos de un ejercicio de la rutina: con botón de guardar en el teléfono, guardado solo en la Mac. */
export function PlannedFields({ exercise, values, onChange }: Props) {
  return (
    <>
      <RepsFields values={values} onChange={onChange} />
      <Goal
        label="Aproximación"
        options={WARMUPS}
        value={values.warmupSets ?? null}
        hint={!!values.warmupSets && WARMUP_HINT[values.warmupSets]}
        onChange={(warmupSets) => onChange({ warmupSets })}
      />
      <Goal
        label="Al fallo"
        options={FAILURE_GOALS}
        value={values.failureGoal ?? null}
        hint={!!values.failureGoal && 'Se marca sola al confirmar; si no llegaste, la sacás con un toque. No cambia cuándo te sugiere subir.'}
        onChange={(failureGoal) => onChange({ failureGoal })}
      />
      <Field label="Descanso">
        <RestSelect value={values.restSeconds} inherited={exercise.defaultRestSeconds} onChange={(restSeconds) => onChange({ restSeconds })} />
      </Field>
      <Field label="Peso inicial (kg)" hint={`${weightHint(exercise)} Se usa solo la primera vez; podés dejarlo vacío.`}>
        <NumberField label="Peso inicial, kilos" value={values.initialWeightKg} onChange={(initialWeightKg) => onChange({ initialWeightKg })} />
      </Field>
    </>
  )
}

interface GoalProps<T> {
  label: string
  options: { value: T; label: string }[]
  value: T
  hint?: string | false
  onChange: (value: T) => void
}

function Goal<T extends string | number | null>({ label, options, value, hint, onChange }: GoalProps<T>) {
  const id = useId()
  return (
    <div role="group" aria-labelledby={id}>
      <p id={id} className="mb-1 font-semibold">{label}</p>
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-panel p-1">
        {options.map((o) => (
          <button key={o.label} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)} className={option}>{o.label}</button>
        ))}
      </div>
      {hint && <p className="mt-1 text-[0.9375rem] text-suave">{hint}</p>}
    </div>
  )
}

const FAILURE_GOALS: GoalProps<FailureGoal | null>['options'] = [{ value: null, label: 'Ninguna' }, { value: 'last', label: 'Última serie' }, { value: 'all', label: 'Todas' }]
const WARMUPS: GoalProps<WarmupSets | null>['options'] = [{ value: null, label: 'Ninguna' }, { value: 1, label: '1 serie' }, { value: 2, label: '2 series' }]
const WARMUP_HINT = { 1: '5 reps al 75 % del peso del día, antes de las series.', 2: '8 reps al 50 % y 5 al 75 % del peso del día, antes de las series.' }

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

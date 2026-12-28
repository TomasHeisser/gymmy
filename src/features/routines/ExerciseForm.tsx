import { useState } from 'react'
import { UnsavedChanges } from '../../app/UnsavedChanges'
import { usePlace } from '../../app/history'
import { createExercise, hasHistory, updateExercise } from '../../db/routines'
import { db, type Exercise } from '../../db/schema'
import { isGymSpecific } from '../../domain/prefill'
import { type ExerciseValues, historyEffects } from '../../domain/routine-edits'
import type { Equipment, Muscle } from '../../domain/types'
import { NumberField } from '../../ui/NumberField'
import { Switch } from '../../ui/Switch'
import { MUSCLES } from '../../ui/muscles'
import { entries, EQUIPMENT } from './labels'
import { ErrorText, Field, RestSelect, Select, TextInput, useAction } from './parts'
import { primary, secondary } from '../../ui/button-styles'
import { input } from './styles'

interface Props {
  /** Sin ejercicio, crea uno. */
  exercise?: Exercise
  name?: string
  onSaved: (id: string) => void
}

export function ExerciseForm({ exercise, name = '', onSaved }: Props) {
  const [values, setValues] = useState<ExerciseValues>(() => ({
    name: exercise?.name ?? name,
    equipment: exercise?.equipment ?? 'machine',
    primaryMuscle: exercise?.primaryMuscle ?? 'chest',
    secondaryMuscles: exercise?.secondaryMuscles ?? [],
    isUnilateral: exercise?.isUnilateral ?? false,
    usesTwoDumbbells: exercise?.usesTwoDumbbells ?? false,
    weightStepKg: exercise?.weightStepKg ?? 2.5,
    defaultRestSeconds: exercise?.defaultRestSeconds ?? 150,
    notes: exercise?.notes ?? '',
  }))
  const [initial] = useState(values)
  const [asking, setAsking] = useState(false)
  usePlace()
  const { error, run } = useAction()

  function set(change: Partial<ExerciseValues>) {
    setAsking(false)
    setValues((v) => ({ ...v, ...change }))
  }

  const effects = exercise ? historyEffects(exercise, values) : []
  const create = () => run(async () => onSaved(await createExercise(db, values)))
  const update = (id: string) => run(async () => {
    await updateExercise(db, id, values)
    onSaved(id)
  })

  async function submit() {
    if (!exercise) await create()
    else if (effects.length > 0 && (await hasHistory(db, exercise.id))) setAsking(true)
    else await update(exercise.id)
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <UnsavedChanges isDirty={JSON.stringify(values) !== JSON.stringify(initial)} />
      <Field label="Nombre"><TextInput value={values.name} placeholder="Press plano con barra" onChange={(v) => set({ name: v })} /></Field>
      <Field label="Equipo" hint="Con otro equipo es otro ejercicio.">
        <Select value={values.equipment} options={entries(EQUIPMENT)} onChange={(v) => set({ equipment: v as Equipment })} />
      </Field>
      <Field label="Músculo principal">
        <Select value={values.primaryMuscle} options={entries(MUSCLES)} onChange={(v) => set({ primaryMuscle: v as Muscle })} />
      </Field>
      <fieldset>
        <legend className="mb-1 font-semibold">Músculos secundarios</legend>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(10rem,100%),1fr))] gap-2">
          {entries(MUSCLES).filter(([m]) => m !== values.primaryMuscle).map(([m, label]) => (
            <label key={m} className="flex min-h-11 items-center gap-2 rounded-xl bg-panel px-3 py-1 leading-tight has-focus-visible:outline-2 has-focus-visible:outline-acento">
              <input
                type="checkbox"
                className="size-5 shrink-0 accent-acento"
                checked={values.secondaryMuscles.includes(m)}
                onChange={(e) => set({
                  secondaryMuscles: e.target.checked ? [...values.secondaryMuscles, m] : values.secondaryMuscles.filter((s) => s !== m),
                })}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="space-y-2">
        <Switch label="Unilateral" hint="Anotás peso y reps de un lado" on={values.isUnilateral} onChange={(on) => set({ isUnilateral: on })} />
        {values.equipment === 'dumbbell' && (
          <Switch label="Dos mancuernas" hint="Anotás el peso de una" on={values.usesTwoDumbbells} onChange={(on) => set({ usesTwoDumbbells: on })} />
        )}
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] gap-3">
        <Field label="Incremento (kg)">
          <NumberField label="Incremento de peso, kilos" value={values.weightStepKg} onChange={(weightStepKg) => set({ weightStepKg })} />
        </Field>
        <Field label="Descanso">
          <RestSelect value={values.defaultRestSeconds} onChange={(s) => s !== null && set({ defaultRestSeconds: s })} />
        </Field>
      </div>
      <Field label="Nota fija">
        <textarea
          value={values.notes}
          placeholder="Por ejemplo: asiento en 4, agarre neutro"
          rows={3}
          onChange={(e) => set({ notes: e.target.value })}
          className={`${input} py-3`}
        />
      </Field>

      {asking && exercise ? (
        <div role="group" aria-label="Confirmar el cambio" className="rounded-xl border border-acento bg-panel p-4">
          <p role="alert" className="font-semibold">Este ejercicio ya tiene entrenamientos.</p>
          <ul className="my-2 list-disc space-y-1 pl-5">
            {effects.includes('equipment') && <li>Lo ya entrenado va a figurar con el equipo nuevo ({EQUIPMENT[values.equipment]}). Si es otro ejercicio, ponele otro nombre y tocá "Crear otro".</li>}
            {effects.includes('gym') && <li>{isGymSpecific(values.equipment) ? 'Su historial se va a separar por gimnasio.' : 'Su historial de todos los gimnasios se va a juntar.'}</li>}
            {effects.includes('volume') && <li>El volumen de lo ya entrenado se va a calcular de otra forma.</li>}
          </ul>
          <ErrorText>{error}</ErrorText>
          <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] gap-3">
            <button type="button" onClick={() => void update(exercise.id)} className={secondary}>Cambiar igual</button>
            <button type="button" onClick={() => void create()} className={primary}>Crear otro</button>
          </div>
        </div>
      ) : (
        <div>
          <ErrorText>{error}</ErrorText>
          <button className={`${primary} mt-3 w-full`}>{exercise ? 'Guardar' : 'Crear ejercicio'}</button>
        </div>
      )}
    </form>
  )
}

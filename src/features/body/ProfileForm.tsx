import { type FormEvent, useState } from 'react'
import { UnsavedChanges } from '../../app/UnsavedChanges'
import type { ProfileData } from '../../db/body'
import type { ActivityLevel, Goal, Profile, Sex } from '../../db/schema'
import { ageOn, inRange, LIMITS } from '../../domain/nutrition'
import { localDate } from '../../domain/week'
import { NumberField } from '../../ui/NumberField'
import { primary } from '../../ui/button-styles'
import { DateField } from './controls'

interface Option<T> {
  value: T
  label: string
  hint?: string
}

const SEXES: Option<Sex>[] = [
  { value: 'male', label: 'Masculino' },
  { value: 'female', label: 'Femenino' },
]

const ACTIVITIES: Option<ActivityLevel>[] = [
  { value: 'sedentary', label: 'Muy baja', hint: 'Trabajo o estudio en una silla, sin entrenar' },
  { value: 'light', label: 'Baja', hint: 'Casi todo el día en una silla y 1 a 3 entrenamientos por semana' },
  { value: 'moderate', label: 'Media', hint: 'Casi todo el día en una silla y 4 o 5 entrenamientos por semana, con algo de caminata' },
  { value: 'high', label: 'Alta', hint: 'Buena parte del día de pie o caminando y 4 a 6 entrenamientos por semana' },
  { value: 'very_high', label: 'Muy alta', hint: 'Trabajo físico pesado y entrenamiento casi todos los días' },
]

const GOALS: Option<Goal>[] = [
  { value: 'bulk', label: 'Subir' },
  { value: 'maintain', label: 'Mantener' },
  { value: 'cut', label: 'Bajar' },
]

interface Props {
  profile: Profile | undefined
  now: Date
  onSave: (data: ProfileData) => Promise<void>
}

export function ProfileForm({ profile, now, onSave }: Props) {
  const [heightCm, setHeightCm] = useState(profile?.heightCm ?? null)
  const [birthDate, setBirthDate] = useState(profile?.birthDate ?? '')
  const [sex, setSex] = useState(profile?.sex ?? null)
  const [activityLevel, setActivityLevel] = useState(profile?.activityLevel ?? null)
  const [goal, setGoal] = useState(profile?.goal ?? null)
  const [error, setError] = useState('')
  const isDirty = heightCm !== (profile?.heightCm ?? null) || birthDate !== (profile?.birthDate ?? '') || sex !== (profile?.sex ?? null)
    || activityLevel !== (profile?.activityLevel ?? null) || goal !== (profile?.goal ?? null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    const { heightCm: height, age } = LIMITS
    if (!inRange(heightCm, height)) return setError(`Ingresá una altura entre ${height.min} y ${height.max} cm.`)
    if (birthDate === '' || !inRange(ageOn(birthDate, now), age)) return setError('Revisá la fecha de nacimiento.')
    if (!sex || !activityLevel || !goal) return setError('Elegí una opción en sexo, actividad y objetivo.')
    try {
      await onSave({ heightCm, birthDate, sex, activityLevel, goal })
    } catch {
      setError('No se pudo guardar. Probá de nuevo.')
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-5">
      <UnsavedChanges isDirty={isDirty} />
      <div className="grid grid-cols-2 gap-3">
        <div>
          <span aria-hidden className="mb-1 block text-suave">Altura (cm)</span>
          <NumberField label="Altura en centímetros" value={heightCm} onChange={setHeightCm} />
        </div>
        <DateField label="Nacimiento" value={birthDate} max={localDate(now)} onChange={setBirthDate} />
      </div>
      <Options name="sex" legend="Sexo para la fórmula" hint="La fórmula solo contempla estas dos opciones." options={SEXES} value={sex} onChange={setSex} />
      <Options name="activity" legend="Actividad" hint="Contá el entrenamiento. Si dudás entre dos, elegí la más baja." options={ACTIVITIES} value={activityLevel} onChange={setActivityLevel} />
      <Options name="goal" legend="Objetivo de peso" options={GOALS} value={goal} onChange={setGoal} />
      {error && <p role="alert">{error}</p>}
      <button type="submit" className={`w-full ${primary}`}>Guardar</button>
    </form>
  )
}

interface OptionsProps<T> {
  name: string
  legend: string
  hint?: string
  options: Option<T>[]
  value: T | null
  onChange: (value: T) => void
}

/** Con descripciones van una debajo de la otra; sin ellas, en una fila. */
function Options<T extends string>({ name, legend, hint, options, value, onChange }: OptionsProps<T>) {
  const isList = options.some((o) => o.hint)
  return (
    <fieldset className="min-w-0">
      <legend className="font-semibold">{legend}</legend>
      {hint && <p className="text-suave">{hint}</p>}
      <div className={`mt-2 ${isList ? 'space-y-2' : 'grid auto-cols-fr grid-flow-col gap-2'}`}>
        {options.map((option) => (
          <label
            key={option.value}
            className={`relative block min-h-12 cursor-pointer rounded-xl border border-borde px-2 py-2.5 has-checked:border-acento has-checked:bg-acento/15 has-focus-visible:outline-2 has-focus-visible:outline-acento ${isList ? '' : 'text-center'}`}
          >
            <input type="radio" name={name} value={option.value} checked={value === option.value} onChange={() => onChange(option.value)} className="sr-only" />
            <span className="font-semibold">{option.label}</span>
            {option.hint && <span className="block text-suave">{option.hint}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

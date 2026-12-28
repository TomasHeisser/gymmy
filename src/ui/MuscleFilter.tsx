import { MUSCLE_GROUPS, type MuscleGroup } from './muscles'

interface Props {
  value: MuscleGroup | null
  onChange: (group: MuscleGroup | null) => void
}

/** Tocar el elegido lo saca. */
export function MuscleFilter({ value, onChange }: Props) {
  return (
    <div role="group" aria-label="Filtrar por músculo" className="my-3 grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-2">
      {(Object.keys(MUSCLE_GROUPS) as MuscleGroup[]).map((group) => (
        <button
          key={group}
          type="button"
          aria-pressed={group === value}
          onClick={() => onChange(group === value ? null : group)}
          className="min-h-11 rounded-xl border border-borde px-2 text-suave aria-pressed:border-acento aria-pressed:font-semibold aria-pressed:text-texto"
        >
          {MUSCLE_GROUPS[group].label}
        </button>
      ))}
    </div>
  )
}

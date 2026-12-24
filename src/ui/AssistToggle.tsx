const OPTIONS = [{ label: 'Lastre', value: false }, { label: 'Ayuda', value: true }]

interface Props {
  isAssisted: boolean
  onChange: (isAssisted: boolean) => void
}

/** Qué significan los kilos en un ejercicio con peso corporal. La ayuda se guarda en negativo (RN-06). */
export function AssistToggle({ isAssisted, onChange }: Props) {
  return (
    <div role="group" aria-label="Kilos de lastre o de ayuda" className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-panel p-1">
      {OPTIONS.map(({ label, value }) => (
        <button
          key={label}
          aria-pressed={value === isAssisted}
          onClick={() => onChange(value)}
          className={`h-11 rounded-lg font-semibold ${value === isAssisted ? 'bg-linea' : 'text-suave'}`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

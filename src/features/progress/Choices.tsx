interface Props<T extends string> {
  label: string
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}

export function Choices<T extends string>({ label, options, value, onChange }: Props<T>) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.value}
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className="min-h-11 rounded-xl border border-linea px-4 text-suave aria-pressed:border-acento aria-pressed:font-semibold aria-pressed:text-texto"
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

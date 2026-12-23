interface Props {
  label: string
  hint: string
  on: boolean
  onChange: (on: boolean) => void
}

export function Switch({ label, hint, on, onChange }: Props) {
  return (
    <label className="relative flex min-h-16 cursor-pointer items-center justify-between gap-4 border-b border-linea py-2 has-focus-visible:outline-2 has-focus-visible:outline-acento">
      <span>
        <span className="block font-semibold">{label}</span>
        <span className="text-[0.9375rem] text-suave">{hint}</span>
      </span>
      <input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span
        aria-hidden
        className="flex h-8 w-14 shrink-0 items-center rounded-full bg-linea p-1 transition-colors after:size-6 after:rounded-full after:bg-suave after:transition-transform peer-checked:bg-acento peer-checked:after:translate-x-6 peer-checked:after:bg-sobre-acento"
      />
    </label>
  )
}

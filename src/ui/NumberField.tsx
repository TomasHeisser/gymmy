import { useState } from 'react'
import { formatKg, parseNumber } from './format'

interface Props {
  label: string
  value: number | null
  integer?: boolean
  onChange: (value: number | null) => void
}

/** Guarda en cada tecla. El borrador permite escribir "17," sin que se borre la coma. */
export function NumberField({ label, value, integer = false, onChange }: Props) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <input
      aria-label={label}
      type="text"
      inputMode={integer ? 'numeric' : 'decimal'}
      autoComplete="off"
      value={draft ?? (value === null ? '' : formatKg(value))}
      onFocus={(e) => {
        setDraft(e.target.value)
        e.target.select()
      }}
      onChange={(e) => {
        const text = e.target.value
        setDraft(text)
        const parsed = parseNumber(text)
        if (text.trim() === '') onChange(null)
        else if (parsed !== null && (!integer || Number.isInteger(parsed))) onChange(parsed)
      }}
      onBlur={() => setDraft(null)}
      className="h-12 w-full min-w-0 rounded-lg border border-linea bg-fondo text-center text-2xl font-bold tabular-nums focus:border-acento focus:outline-none"
    />
  )
}

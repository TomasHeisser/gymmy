import { useState } from 'react'
import { formatKg, parseNumber } from './format'

interface Props {
  label: string
  value: number | null
  integer?: boolean
  /** En la lista de series, el número va grande y sin recuadro; la que toca lleva fondo. */
  look?: keyof typeof LOOKS
  onChange: (value: number | null) => void
}

const LOOKS = {
  field: 'h-12 rounded-lg border border-linea bg-fondo text-2xl font-semibold focus:border-acento',
  set: 'h-13 rounded-lg font-titulo text-[2.375rem] leading-none font-bold focus:bg-panel',
  current: 'h-13 rounded-lg bg-sobre-acento font-titulo text-[2.375rem] leading-none font-bold text-texto focus:outline-2 focus:outline-texto',
}

/** Guarda en cada tecla. El borrador permite escribir "17," sin que se borre la coma. */
export function NumberField({ label, value, integer = false, look = 'field', onChange }: Props) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <input
      aria-label={label}
      type="text"
      inputMode={integer ? 'numeric' : 'decimal'}
      autoComplete="off"
      placeholder="–"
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
      className={`w-full min-w-0 text-center tabular-nums placeholder:text-suave focus:outline-none ${LOOKS[look]}`}
    />
  )
}

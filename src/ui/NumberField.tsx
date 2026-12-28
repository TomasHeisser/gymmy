import { useState } from 'react'
import { formatKg, parseNumber } from './format'

interface Props {
  label: string
  value: number | null
  integer?: boolean
  /** Lo que se escribe es un número negativo. El teclado numérico del iPhone no tiene el signo menos. */
  negative?: boolean
  /** En la lista de series, el número va grande y sin recuadro; la que toca lleva fondo. El tope es para la letra grande del iPhone. */
  look?: keyof typeof LOOKS
  onChange: (value: number | null) => void
}

interface Draft {
  text: string
  /** Valores que ya se mandaron a guardar desde que se tocó el campo. */
  sent: (number | null)[]
}

const LOOKS = {
  field: 'h-12 rounded-lg border border-borde bg-fondo text-2xl font-semibold focus:border-acento',
  set: 'h-13 rounded-lg font-titulo text-[min(2.375rem,16cqw)] leading-none font-bold focus:bg-panel',
  current: 'h-13 rounded-lg bg-sobre-acento font-titulo text-[min(2.375rem,16cqw)] leading-none font-bold text-texto focus:outline-2 focus:outline-texto',
}

/**
 * Guarda en cada tecla. El borrador permite escribir "17," sin que se borre la coma.
 * En iPhone, tocar un botón no saca el foco del campo: si el valor cambia por otra
 * cosa que lo escrito, como "+ 2,5", el borrador se descarta.
 */
export function NumberField({ label, value, integer = false, negative = false, look = 'field', onChange }: Props) {
  const [draft, setDraft] = useState<Draft | null>(null)
  const [shown, setShown] = useState(value)
  if (value !== shown) {
    setShown(value)
    // Lo escrito vuelve con demora, de a una tecla: por eso alcanza con que esté entre lo enviado.
    if (draft && !draft.sent.includes(value)) setDraft(null)
  }
  return (
    <input
      aria-label={label}
      type="text"
      inputMode={integer ? 'numeric' : 'decimal'}
      autoComplete="off"
      placeholder="–"
      value={draft?.text ?? (value === null ? '' : formatKg(value))}
      onFocus={(e) => {
        setDraft({ text: e.target.value, sent: [] })
        e.target.select()
      }}
      onChange={(e) => {
        const digits = e.target.value.replace(/[-−]/g, '')
        const isEmpty = digits.trim() === ''
        const text = negative && !isEmpty ? `−${digits}` : digits
        const size = isEmpty ? null : parseNumber(digits)
        // `|| 0`: evita el cero negativo.
        const parsed = size !== null && negative ? -size || 0 : size
        const isValid = isEmpty || (parsed !== null && (!integer || Number.isInteger(parsed)))
        setDraft({ text, sent: [...(draft?.sent ?? []), ...(isValid ? [parsed] : [])] })
        if (isValid) onChange(parsed)
      }}
      onBlur={() => setDraft(null)}
      className={`w-full min-w-0 text-center tabular-nums placeholder:text-suave focus:outline-none ${LOOKS[look]}`}
    />
  )
}

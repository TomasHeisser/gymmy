import { useState } from 'react'

export const primaryButton = 'h-12 rounded-xl bg-acento px-4 font-semibold text-sobre-acento'
const dangerButton = 'h-12 rounded-xl bg-peligro px-4 font-semibold text-fondo'
export const secondaryButton = 'h-12 rounded-xl border border-linea px-4 font-semibold'

interface DateFieldProps {
  label: string
  value: string
  max: string
  onChange: (value: string) => void
}

const MIN_DATE = '1900-01-01'

/**
 * Solo avisa fechas válidas. El borrador hace falta en la Mac: al escribir el
 * año, el navegador pasa por 0002, 0020 y 0202 antes de llegar a 2026.
 */
export function DateField({ label, value, max, onChange }: DateFieldProps) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-suave">{label}</span>
      <input
        type="date"
        value={draft ?? value}
        min={MIN_DATE}
        max={max}
        onChange={(e) => {
          const date = e.target.value
          setDraft(date)
          if (date >= MIN_DATE && date <= max) onChange(date)
        }}
        onBlur={() => setDraft(null)}
        // Sin appearance-none, en el iPhone el campo ignora el ancho y se sale de la pantalla.
        className="h-12 w-full min-w-0 appearance-none rounded-lg border border-linea bg-fondo px-3 text-base focus:border-acento focus:outline-none"
      />
    </label>
  )
}

interface ConfirmProps {
  question: string
  onCancel: () => void
  onConfirm: () => void
}

export function ConfirmDelete({ question, onCancel, onConfirm }: ConfirmProps) {
  return (
    <div role="group" aria-label={question}>
      <p className="mb-3">{question}</p>
      <div className="grid grid-cols-2 gap-3">
        <button autoFocus onClick={onCancel} className={secondaryButton}>Cancelar</button>
        <button onClick={onConfirm} className={dangerButton}>Borrar</button>
      </div>
    </div>
  )
}

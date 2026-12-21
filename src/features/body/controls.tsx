export const primaryButton = 'h-12 rounded-xl bg-acento px-4 font-semibold text-sobre-acento'
export const secondaryButton = 'h-12 rounded-xl border border-linea px-4 font-semibold'

interface DateFieldProps {
  label: string
  value: string
  max: string
  onChange: (value: string) => void
}

export function DateField({ label, value, max, onChange }: DateFieldProps) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-suave">{label}</span>
      <input
        type="date"
        value={value}
        max={max}
        onChange={(e) => onChange(e.target.value)}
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
        <button onClick={onConfirm} className={primaryButton}>Borrar</button>
      </div>
    </div>
  )
}

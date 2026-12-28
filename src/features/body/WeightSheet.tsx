import { useState } from 'react'
import { saveWeight } from '../../db/body'
import { type BodyWeight, db } from '../../db/schema'
import { inRange, LIMITS } from '../../domain/nutrition'
import { localDate } from '../../domain/week'
import { primary } from '../../ui/button-styles'
import { NumberField } from '../../ui/NumberField'
import { Sheet } from '../../ui/Sheet'
import { DateField } from './controls'
import { round } from './format'

interface Props {
  weights: BodyWeight[]
  /** Sin fecha, hoy. */
  date?: string
  onClose: () => void
}

/** Registrar o corregir un peso. Se abre desde Cuerpo y, una vez por semana, desde Hoy. */
export function WeightSheet({ weights, date, onClose }: Props) {
  const today = localDate(new Date())
  const [selected, setSelected] = useState(date ?? today)
  return (
    <Sheet title="Tu peso" onClose={onClose}>
      <p className="mb-3 text-suave">Pesate siempre en el mismo momento, mejor en ayunas.</p>
      <div className="mb-3"><DateField label="Fecha" value={selected} max={today} onChange={setSelected} /></div>
      {/* La clave trae el peso de esa fecha. La fecha queda afuera para no perder el foco. */}
      <WeightForm key={selected} weights={weights} date={selected} onSaved={onClose} />
    </Sheet>
  )
}

interface FormProps {
  weights: BodyWeight[]
  date: string
  onSaved: () => void
}

function WeightForm({ weights, date, onSaved }: FormProps) {
  const saved = weights.find((w) => w.date === date)?.weightKg
  const closest = saved ?? weights.findLast((w) => w.date < date)?.weightKg ?? weights[0]?.weightKg ?? null
  // `undefined` mientras no se tocó: así sigue mostrando lo guardado.
  const [draft, setDraft] = useState<number | null | undefined>(undefined)
  const [message, setMessage] = useState('')
  const value = draft === undefined ? closest : draft

  function change(next: number | null) {
    setDraft(next)
    setMessage('')
  }

  async function save() {
    if (!inRange(value, LIMITS.weightKg)) {
      setMessage(`Ingresá un peso entre ${LIMITS.weightKg.min} y ${LIMITS.weightKg.max} kg.`)
      return
    }
    try {
      await saveWeight(db, date, value)
      onSaved()
    } catch {
      setMessage('No se pudo guardar. Probá de nuevo.')
    }
  }

  const step = (amount: number) => change(Math.max(0, round((value ?? 0) + amount, 1)))
  const stepButton = 'h-12 rounded-full border border-borde text-2xl font-semibold disabled:opacity-50'

  return (
    <>
      <div className="grid grid-cols-[3.5rem_1fr_3.5rem] gap-2">
        <button aria-label="Bajar 100 gramos" disabled={value === null} onClick={() => step(-0.1)} className={stepButton}>−</button>
        <NumberField label="Peso en kilos" value={value} onChange={change} />
        <button aria-label="Subir 100 gramos" disabled={value === null} onClick={() => step(0.1)} className={stepButton}>+</button>
      </div>
      <button onClick={() => void save()} className={`mt-3 w-full ${primary}`}>{saved === undefined ? 'Guardar' : 'Corregir'}</button>
      <p role="alert" className={message ? 'mt-2' : undefined}>{message}</p>
    </>
  )
}

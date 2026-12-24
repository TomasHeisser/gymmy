import { useState } from 'react'
import { deleteMeasurement, type MeasurementSummary, type MeasurementType, saveMeasurement } from '../../db/body'
import { db } from '../../db/schema'
import { inRange } from '../../domain/nutrition'
import { localDate } from '../../domain/week'
import { formatKg } from '../../ui/format'
import { NumberField } from '../../ui/NumberField'
import { primary, secondary } from '../../ui/button-styles'
import { ConfirmDelete, DateField } from './controls'
import { formatChange, formatLongDate, formatShortDate } from './format'

const INFO: Record<MeasurementType, { name: string; min: number; max: number }> = {
  waist: { name: 'Cintura', min: 40, max: 200 },
  neck: { name: 'Cuello', min: 20, max: 80 },
  chest: { name: 'Pecho', min: 50, max: 200 },
  arm: { name: 'Brazo', min: 15, max: 80 },
  thigh: { name: 'Muslo', min: 25, max: 120 },
}

export function MeasurementsSection({ measurements, now }: { measurements: MeasurementSummary[]; now: Date }) {
  const [editing, setEditing] = useState<MeasurementType | null>(null)
  return (
    <section className="mt-8">
      <h2 className="text-xl font-bold">Medidas</h2>
      <p className="mb-2 text-suave">Opcionales. Medí siempre en el mismo lugar y del mismo lado.</p>
      <ul className="border-t border-linea">
        {measurements.map((m) => (
          <li key={m.type} className="border-b border-linea">
            <button
              onClick={() => setEditing(editing === m.type ? null : m.type)}
              aria-expanded={editing === m.type}
              className="flex min-h-15 w-full items-center justify-between gap-3 py-2 text-left active:bg-panel"
            >
              <span>
                <span className="block text-lg font-semibold leading-tight">{INFO[m.type].name}</span>
                <span className="text-[0.9375rem] text-suave">{describe(m)}</span>
              </span>
              {m.latest
                ? <span className="shrink-0 font-titulo text-3xl font-semibold leading-none">{formatKg(m.latest.valueCm)}<span className="text-lg text-suave"> cm</span></span>
                : <span className="shrink-0 font-semibold text-acento">Cargar</span>}
            </button>
            {editing === m.type && <MeasurementForm measurement={m} today={localDate(now)} onClose={() => setEditing(null)} />}
          </li>
        ))}
      </ul>
    </section>
  )
}

function describe({ latest, previous }: MeasurementSummary): string {
  if (!latest) return 'Sin datos'
  if (!previous) return formatShortDate(latest.date)
  return `${formatShortDate(latest.date)} · ${formatChange(latest.valueCm - previous.valueCm)} cm desde el ${formatShortDate(previous.date)}`
}

interface FormProps {
  measurement: MeasurementSummary
  today: string
  onClose: () => void
}

function MeasurementForm({ measurement: { type, latest }, today, onClose }: FormProps) {
  const { name, min, max } = INFO[type]
  const [value, setValue] = useState(latest?.valueCm ?? null)
  const [date, setDate] = useState(today)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')

  async function save() {
    if (!inRange(value, { min, max })) return setError(`Ingresá una medida entre ${min} y ${max} cm.`)
    try {
      await saveMeasurement(db, type, date, value)
      onClose()
    } catch {
      setError('No se pudo guardar. Probá de nuevo.')
    }
  }

  if (deleting && latest) {
    return (
      <div className="pb-4">
        <ConfirmDelete
          question={`¿Borrar la medida del ${formatLongDate(latest.date)}?`}
          onCancel={() => setDeleting(false)}
          onConfirm={() => void deleteMeasurement(db, type, latest.date).then(onClose)}
        />
      </div>
    )
  }
  return (
    <div className="space-y-3 pb-4">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <span aria-hidden className="mb-1 block text-suave">Centímetros</span>
          <NumberField label={`${name} en centímetros`} value={value} onChange={setValue} />
        </div>
        <DateField label="Fecha" value={date} max={today} onChange={setDate} />
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="flex gap-3">
        {latest && <button onClick={() => setDeleting(true)} className={`flex-1 ${secondary} text-peligro`}>Borrar última</button>}
        <button onClick={() => void save()} className={`flex-1 ${primary}`}>Guardar</button>
      </div>
    </div>
  )
}

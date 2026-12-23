import { useState } from 'react'
import { getWorkouts, type PastWorkout } from '../../db/history'
import { db } from '../../db/schema'
import { toCsv } from '../../domain/export'
import { localDate } from '../../domain/week'
import { PrintView } from './PrintView'
import { saveFile } from '../../ui/save-file'

/** Exportar el historial a otros formatos (RF-33). */
export function ExportSection() {
  const [message, setMessage] = useState('')
  const [printing, setPrinting] = useState<PastWorkout[] | null>(null)

  async function withWorkouts(action: (workouts: PastWorkout[]) => void | Promise<void>) {
    setMessage('')
    try {
      const workouts = (await getWorkouts(db)).filter((w) => w.exercises.some((e) => e.sets.length > 0))
      if (workouts.length === 0) setMessage('Todavía no hay entrenamientos terminados para exportar.')
      else await action(workouts)
    } catch {
      setMessage('No se pudo exportar. Tus datos no cambiaron.')
    }
  }

  const saveCsv = () => withWorkouts((workouts) =>
    // En la planilla, del más viejo al más nuevo: sirve así para hacer gráficos.
    saveFile(new File([toCsv(workouts.toReversed())], `gymmy-${localDate(new Date())}.csv`, { type: 'text/csv' })))

  const button = 'h-12 w-full rounded-xl border border-linea font-semibold active:bg-panel'
  return (
    <section className="mt-6">
      <h2 className="mb-2 text-xl font-bold">Exportar historial</h2>
      <p className="mb-4 text-suave">Para leerlo fuera de Gymmy. No reemplaza al backup: estos archivos no se pueden volver a importar.</p>
      <div className="space-y-3">
        <button onClick={() => void saveCsv()} className={button}>Exportar a planilla (CSV)</button>
        <button onClick={() => void withWorkouts(setPrinting)} className={button}>Imprimir o guardar PDF</button>
      </div>
      <p role="status" className="mt-4">{message}</p>
      {printing && <PrintView workouts={printing} onClose={() => setPrinting(null)} />}
    </section>
  )
}

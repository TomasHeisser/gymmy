import { type ChangeEvent, useState } from 'react'
import { exportBackup, FileError, type GymmyFile, importInitialWeights, parseFile, restoreBackup } from '../../db/backup'
import { db } from '../../db/schema'
import { paths } from '../../app/route'
import { AccountSection } from '../account/AccountSection'
import { ExportSection } from '../history/ExportSection'
import { localDate } from '../../domain/week'

export function DataScreen() {
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState<Extract<GymmyFile, { type: 'backup' }> | null>(null)

  async function save() {
    const backup = await exportBackup(db)
    const file = new File([JSON.stringify(backup)], `gymmy-${localDate(new Date())}.backup.json`, { type: 'application/json' })
    // En el iPhone, el menú Compartir permite guardar en Archivos o enviar a la Mac.
    if (navigator.canShare?.({ files: [file] }) && navigator.maxTouchPoints > 0) {
      try {
        await navigator.share({ files: [file] })
        return
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return
      }
    }
    const url = URL.createObjectURL(file)
    const link = Object.assign(document.createElement('a'), { href: url, download: file.name })
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }

  async function open(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target
    const selected = input.files?.[0]
    if (!selected) return
    setPending(null)
    setMessage('')
    try {
      const file = parseFile(db, await selected.text())
      if (file.type === 'backup') {
        setPending(file)
      } else {
        const { loaded, missing } = await importInitialWeights(db, file)
        setMessage(`Pesos cargados: ${loaded}.${missing.length > 0 ? ` No encontré: ${missing.join(', ')}.` : ''}`)
      }
    } catch (error) {
      setMessage(error instanceof FileError ? error.message : 'No se pudo leer el archivo. Tus datos no cambiaron.')
    } finally {
      input.value = '' // Permite elegir otra vez el mismo archivo.
    }
  }

  async function restore() {
    if (!pending) return
    try {
      await restoreBackup(db, pending)
      setMessage('Backup importado.')
    } catch {
      setMessage('No se pudo importar. Tus datos no cambiaron.')
    }
    setPending(null)
  }

  return (
    <>
      <h1 className="mb-4 text-3xl font-bold">Más</h1>
      <a href={paths.body} className="mb-6 flex min-h-14 items-center justify-between rounded-xl bg-panel px-4 text-lg font-semibold">Peso y calorías <span aria-hidden className="text-suave">›</span></a>
      <AccountSection />
      <h2 className="mb-2 text-xl font-bold">Backup</h2>
      <p className="mb-5 text-suave">Por ahora todo se guarda solo en este dispositivo. Si borrás la app, se pierde: exportá un backup cada tanto.</p>

      <button onClick={() => void save()} className="h-12 w-full rounded-xl bg-acento font-semibold text-sobre-acento">Exportar backup</button>
      <label className="mt-3 grid h-12 w-full cursor-pointer place-items-center rounded-xl border border-linea bg-panel font-semibold focus-within:border-acento">
        Importar archivo
        <input type="file" accept=".json,application/json" onChange={(e) => void open(e)} className="sr-only" />
      </label>

      {pending && (
        <div className="mt-4 rounded-xl bg-panel p-4">
          <p className="mb-3">
            Este backup es del {new Date(pending.exportedAt).toLocaleString('es-AR', { dateStyle: 'long', timeStyle: 'short' })}. Reemplaza todo lo que hay en este dispositivo.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <button onClick={() => setPending(null)} className="h-12 rounded-xl border border-linea font-semibold">Cancelar</button>
            <button onClick={() => void restore()} className="h-12 rounded-xl bg-acento font-semibold text-sobre-acento">Reemplazar</button>
          </div>
        </div>
      )}
      <p role="status" className="mt-4">{message}</p>
      <ExportSection />
    </>
  )
}

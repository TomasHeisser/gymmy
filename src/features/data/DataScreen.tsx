import { type ChangeEvent, useState } from 'react'
import { exportBackup, FileError, type GymmyFile, importInitialWeights, parseFile, restoreBackup } from '../../db/backup'
import { db } from '../../db/schema'
import { paths } from '../../app/route'
import { useScrollToTop } from '../../app/use-scroll-to-top'
import { AccountSection } from '../account/AccountSection'
import { ExportSection } from '../history/ExportSection'
import { KeepScreenOnSwitch } from '../rest/KeepScreenOn'
import { RestAlertSwitch } from '../rest/RestAlert'
import { isCloudConfigured } from '../../sync/start'
import { useCloudStatus } from '../../sync/status'
import { localDate } from '../../domain/week'
import { saveFile } from '../../ui/save-file'
import { Title } from '../../ui/Title'

export function DataScreen() {
  useScrollToTop()
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState<Extract<GymmyFile, { type: 'backup' }> | null>(null)
  const cloud = useCloudStatus()
  const signedIn = cloud.phase === 'signed-in'

  async function save() {
    const backup = await exportBackup(db)
    const file = new File([JSON.stringify(backup)], `gymmy-${localDate(new Date())}.backup.json`, { type: 'application/json' })
    await saveFile(file)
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
      <a href={paths.today} className="-ml-2 inline-block px-2 py-2.5 font-semibold text-acento">‹ Hoy</a>
      <Title className="mb-4">Ajustes</Title>
      <section className="mb-8">
        <h2 className="mb-2 text-xl font-bold">Al entrenar</h2>
        <KeepScreenOnSwitch />
        <RestAlertSwitch />
      </section>
      <AccountSection />
      <h2 className="mb-2 text-xl font-bold">Backup</h2>
      <p className="mb-5 text-suave">{isCloudConfigured ? 'Aunque uses la nube, exportá un backup cada tanto.' : 'Por ahora todo se guarda solo en este dispositivo. Si borrás la app, se pierde: exportá un backup cada tanto.'}</p>

      <button onClick={() => void save()} className="h-12 w-full rounded-xl border border-linea font-semibold active:bg-panel">Exportar backup</button>
      <label className="mt-3 grid h-12 w-full cursor-pointer place-items-center rounded-xl border border-linea font-semibold active:bg-panel focus-within:border-acento">
        Importar archivo
        <input type="file" accept=".json,application/json" onChange={(e) => void open(e)} className="sr-only" />
      </label>

      {pending && (
        <div className="mt-4 rounded-xl bg-panel p-4">
          <p className="mb-3">
            Este backup es del {new Date(pending.exportedAt).toLocaleString('es-AR', { dateStyle: 'long', timeStyle: 'short' })}. Reemplaza todo lo que hay en este dispositivo.
            {signedIn && ' Si la nube tiene algo más nuevo, después vas a poder elegir qué conservar.'}
          </p>
          <div className="grid grid-cols-2 gap-3">
            <button onClick={() => setPending(null)} className="h-12 rounded-xl border border-linea font-semibold">Cancelar</button>
            <button onClick={() => void restore()} className="h-12 rounded-xl bg-acento font-semibold text-sobre-acento">Reemplazar</button>
          </div>
        </div>
      )}
      <p role="status" className="mt-4">
        {message}
        {signedIn && cloud.activity === 'restored' && ' Falta un paso: arriba, en Cuenta, elegí qué datos conservar.'}
      </p>
      <ExportSection />
    </>
  )
}

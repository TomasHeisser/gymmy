import { type ChangeEvent, useState } from 'react'
import { exportBackup, FileError, type GymmyFile, importInitialWeights, parseFile, restoreBackup } from '../../db/backup'
import { db } from '../../db/schema'
import { paths } from '../../app/route'
import { Back } from '../../app/Back'
import { useCameFrom, usePlace } from '../../app/history'
import { AccountSection } from '../account/AccountSection'
import { ExportSection } from '../history/ExportSection'
import { KeepScreenOnSwitch } from '../rest/KeepScreenOn'
import { RestAlertSwitch } from '../rest/RestAlert'
import { isCloudConfigured } from '../../sync/start'
import { useCloudStatus } from '../../sync/status'
import { localDate } from '../../domain/week'
import { formatMoment } from '../../ui/format'
import { Reveal } from '../../ui/Reveal'
import { saveFile } from '../../ui/save-file'
import { Title } from '../../ui/Title'
import { primary, secondary } from '../../ui/button-styles'

export function DataScreen() {
  usePlace()
  const from = useCameFrom({ href: paths.today, label: 'Hoy' })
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
      <Back href={from.href}>{from.label}</Back>
      <Title className="mb-4">Ajustes</Title>
      <section className="mb-8">
        <h2 className="mb-2 text-xl font-bold">Al entrenar</h2>
        <KeepScreenOnSwitch />
        <RestAlertSwitch />
      </section>
      <AccountSection />
      <h2 className="mb-2 text-xl font-bold">Backup</h2>
      <p className="mb-5 text-suave">{isCloudConfigured ? 'Aunque uses la nube, exportá un backup cada tanto.' : 'Por ahora todo se guarda solo en este dispositivo. Si borrás la app, se pierde: exportá un backup cada tanto.'}</p>

      <button onClick={() => void save()} className={`${secondary} w-full`}>Exportar backup</button>
      <label className={`${secondary} mt-3 grid w-full cursor-pointer place-items-center focus-within:border-acento`}>
        Importar archivo
        <input type="file" accept=".json,application/json" onChange={(e) => void open(e)} className="sr-only" />
      </label>

      {pending && (
        <Reveal className="mt-4 rounded-xl bg-panel p-4">
          <p className="mb-3">
            Este backup es del {formatMoment(new Date(pending.exportedAt), 'long')}. Reemplaza todo lo que hay en este dispositivo.
            {signedIn && ' Si la nube tiene algo más nuevo, después vas a poder elegir qué conservar.'}
          </p>
          <div className="grid grid-cols-2 gap-3">
            <button onClick={() => setPending(null)} className={secondary}>Cancelar</button>
            <button onClick={() => void restore()} className={primary}>Reemplazar</button>
          </div>
        </Reveal>
      )}
      <p role="status" className="mt-4">
        {message}
        {signedIn && cloud.activity === 'restored' && ' Falta un paso: arriba, en Cuenta, elegí qué datos conservar.'}
      </p>
      <ExportSection />
    </>
  )
}

import type { SyncActivity } from '../../sync/status'

export const formatPending = (count: number) => (count === 1 ? '1 cambio sin subir' : `${count} cambios sin subir`)

export function describeSync(activity: SyncActivity, pending: number): string {
  const waiting = pending > 0 ? ` · ${formatPending(pending)}` : ''
  switch (activity) {
    case 'syncing': return 'Sincronizando…'
    case 'offline': return `Sin conexión${waiting}`
    case 'error': return `Hubo un problema${waiting}`
    case 'not-allowed': return 'Esta cuenta no está autorizada. Tus datos siguen solo en este dispositivo.'
    case 'other-account': return 'Sincronización en pausa'
    case 'restored': return 'Sincronización en pausa hasta que elijas'
    case 'idle': return pending > 0 ? formatPending(pending) : 'Todo sincronizado'
  }
}

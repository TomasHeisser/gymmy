import { type CloudStatus, useCloudStatus } from '../sync/status'
import { ICONS } from './icons'
import { paths } from './route'
import { Title } from '../ui/Title'

/** Título de las cuatro pestañas, con la entrada a la cuenta y los datos. */
export function ScreenTitle({ children }: { children: string }) {
  const hasProblem = needsAttention(useCloudStatus())
  return (
    <div className="flex items-start justify-between gap-3">
      <Title>{children}</Title>
      <a href={paths.data} aria-label={hasProblem ? 'Cuenta y datos: hay algo para revisar' : 'Cuenta y datos'} className="relative -mr-2 grid size-11 shrink-0 place-items-center text-suave">
        {ICONS.account}
        {hasProblem && <span aria-hidden className="absolute right-2 top-2 size-2.5 rounded-full bg-acento" />}
      </a>
    </div>
  )
}

/** Lo que no se arregla solo. Estar sin señal no cuenta: al volver, sincroniza. */
export const needsAttention = (status: CloudStatus) =>
  status.phase === 'signed-in' && ['error', 'not-allowed', 'other-account', 'restored'].includes(status.activity)

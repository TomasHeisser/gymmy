import type { ReactNode } from 'react'
import { type CloudStatus, useCloudStatus } from '../sync/status'
import { ICONS } from './icons'
import { paths } from './route'
import { Title } from '../ui/Title'

interface Props {
  children: string
  /** Botones propios de la pantalla, antes del de la cuenta. */
  actions?: ReactNode
}

/** Título de las cuatro pestañas, con la entrada a la cuenta y los ajustes. */
export function ScreenTitle({ children, actions }: Props) {
  const hasProblem = needsAttention(useCloudStatus())
  return (
    <div className="flex items-start justify-between gap-3">
      <Title>{children}</Title>
      <div className="-mr-2.5 flex shrink-0">
        {actions}
        <a href={paths.data} aria-label={hasProblem ? 'Cuenta y ajustes: hay algo para revisar' : 'Cuenta y ajustes'} className="relative grid size-11 place-items-center">
          {ICONS.account}
          {hasProblem && <span aria-hidden className="absolute right-2 top-2 size-2.5 rounded-full bg-acento" />}
        </a>
      </div>
    </div>
  )
}

/** Lo que no se arregla solo. Estar sin señal no cuenta: al volver, sincroniza. */
export const needsAttention = (status: CloudStatus) =>
  status.phase === 'signed-in' && ['error', 'not-allowed', 'other-account', 'restored'].includes(status.activity)

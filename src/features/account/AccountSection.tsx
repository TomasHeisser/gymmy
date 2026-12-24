import { lazy, Suspense } from 'react'
import { isCloudConfigured } from '../../sync/start'

const AccountPanel = lazy(() => import('./AccountPanel').then((m) => ({ default: m.AccountPanel })))
const People = lazy(() => import('./People').then((m) => ({ default: m.People })))

/** Cuenta y sincronización (Fase 2). Sin nube configurada no se muestra ni se descarga. */
export function AccountSection() {
  if (!isCloudConfigured) return null
  return (
    <Suspense fallback={null}>
      <AccountPanel />
      <People />
    </Suspense>
  )
}

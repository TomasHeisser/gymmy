import { Sheet } from '../ui/Sheet'
import { useLeaveGuard } from './leave-guard'

/** Va dentro de un formulario con botón de guardar: pregunta antes de perder lo cambiado. */
export function UnsavedChanges({ isDirty }: { isDirty: boolean }) {
  const { isAsking, stay, leave } = useLeaveGuard(isDirty)
  if (!isAsking) return null
  return (
    <Sheet title="Cambios sin guardar" onClose={stay}>
      <p className="mb-4 text-suave">Si salís ahora, se pierde lo que cambiaste.</p>
      <div className="grid gap-3">
        <button type="button" onClick={stay} className="min-h-12 rounded-xl bg-acento px-3 font-semibold text-sobre-acento">Seguir editando</button>
        <button type="button" onClick={leave} className="min-h-12 rounded-xl border border-linea px-3 font-semibold">Salir sin guardar</button>
      </div>
    </Sheet>
  )
}

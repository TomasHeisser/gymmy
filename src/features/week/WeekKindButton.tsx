import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { ICONS } from '../../app/icons'
import { db } from '../../db/schema'
import { getWeekKind, setBadDay, setWeekKind, type WeekKind } from '../../db/workouts'
import { Sheet } from '../../ui/Sheet'
import { Switch } from '../../ui/Switch'
import { Tick } from '../../ui/Tick'

const KINDS: { kind: WeekKind; label: string; hint: string }[] = [
  { kind: 'normal', label: 'Semana normal', hint: 'Con tus pesos de siempre' },
  { kind: 'deload', label: 'Descarga', hint: 'Menos peso. No cambia los de la próxima' },
  { kind: 'paused', label: 'En pausa', hint: 'Vacaciones o enfermedad. No corta la racha' },
]

/** Los tres puntos: todo lo que cambia cómo cuenta la semana o el día, en un solo lugar. */
export function WeekKindButton() {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <>
      <button onClick={() => setIsOpen(true)} aria-label="Tipo de semana" aria-haspopup="dialog" className="grid size-11 place-items-center">{ICONS.more}</button>
      {isOpen && <Sheet title="Esta semana" onClose={() => setIsOpen(false)}><Options /></Sheet>}
    </>
  )
}

function Options() {
  const week = useLiveQuery(() => getWeekKind(db), [])
  if (!week) return null
  return (
    <>
      <p className="mb-2 text-suave">Elegí cómo va a contar.</p>
      <div role="radiogroup" aria-label="Tipo de semana">
        {KINDS.map(({ kind, label, hint }) => (
          <button key={kind} role="radio" aria-checked={kind === week.kind} onClick={() => void setWeekKind(db, kind)} className="flex min-h-16 w-full items-center gap-3 border-t border-linea py-2 text-left">
            <span className="grow">
              <span className="block font-semibold">{label}</span>
              <span className="text-[0.9375rem] text-suave">{hint}</span>
            </span>
            {kind === week.kind && <Tick className="size-6 shrink-0 text-acento" />}
          </button>
        ))}
      </div>
      <div className="border-t border-linea">
        {week.isTraining
          ? <Switch label="Hoy es un día malo" hint="Cuenta que fuiste, pero no los pesos" on={week.isBadDay} onChange={(on) => void setBadDay(db, on)} />
          : <p className="py-4 text-suave">¿Un día malo? Aparece acá mientras entrenás, o en Historial → Corregir.</p>}
      </div>
    </>
  )
}

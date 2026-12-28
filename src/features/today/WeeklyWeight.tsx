import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { ICONS } from '../../app/icons'
import { getWeights } from '../../db/body'
import { db } from '../../db/schema'
import { needsWeight } from '../../domain/nutrition'
import { WeightSheet } from '../body/WeightSheet'

/** Recuerda el peso una vez por semana, solo a quien ya lo registra. Al cargarlo desaparece. */
export function WeeklyWeight({ now }: { now: Date }) {
  const weights = useLiveQuery(() => getWeights(db))
  const [isOpen, setIsOpen] = useState(false)
  if (!weights || (!isOpen && !needsWeight(weights, now))) return null
  return (
    <>
      <button onClick={() => setIsOpen(true)} className="mt-4 flex min-h-15 w-full items-center justify-between gap-3 rounded-2xl bg-panel px-3.5 py-2 text-left">
        <span>
          <span className="block font-semibold">Peso de esta semana</span>
          <span className="text-[0.9375rem] text-suave">Todavía no lo cargaste</span>
        </span>
        <span aria-hidden className="shrink-0 text-suave [&_svg]:size-5">{ICONS.next}</span>
      </button>
      {isOpen && <WeightSheet weights={weights} onClose={() => setIsOpen(false)} />}
    </>
  )
}

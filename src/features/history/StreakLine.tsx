import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { getStreak } from '../../db/metrics'
import { db } from '../../db/schema'
import { setPaused } from '../../db/workouts'
import { parseLocalDate } from '../../domain/week'
import { formatDays, formatWeek } from '../../ui/format'

/** La racha, y cómo pausar la semana que la cortó. La semana en curso se cambia desde los tres puntos. */
export function StreakLine() {
  const streak = useLiveQuery(() => getStreak(db, new Date()), [])
  // Para poder deshacerlo: al pausarla, deja de ser la que cortó la racha.
  const [justPaused, setJustPaused] = useState<string | null>(null)
  if (!streak) return null
  const { week } = streak

  function pausePast(week: string, isPaused: boolean) {
    setJustPaused(isPaused ? week : null)
    void setPaused(db, week, isPaused)
  }

  return (
    <section aria-label="Racha" className="mb-4">
      <p>
        <strong className="font-semibold">Racha de {formatDays(streak.days)}</strong>
        <span className="text-suave">{week && ` · ${week.done} de ${week.planned} esta semana`}{streak.isPaused && ' · En pausa'}</span>
      </p>
      {!streak.isPaused && streak.days > 0 && (
        <p className="text-[0.9375rem] text-suave">
          {streak.missing === 0 ? 'Ya sigue la semana que viene.' : `Con ${formatDays(streak.missing)} más, sigue la semana que viene.`}
        </p>
      )}
      {justPaused && <PastWeek text={`Pausaste la semana del ${formatWeek(parseLocalDate(justPaused))}.`} action="Deshacer" onClick={() => pausePast(justPaused, false)} />}
      {streak.cutBy && (
        <PastWeek
          text={`La semana del ${formatWeek(parseLocalDate(streak.cutBy))} cortó tu racha. ¿Vacaciones o enfermedad?`}
          action="Pausarla"
          onClick={() => pausePast(streak.cutBy!, true)}
        />
      )}
    </section>
  )
}

function PastWeek({ text, action, onClick }: { text: string; action: string; onClick: () => void }) {
  return (
    <p className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-panel px-3.5 py-2">
      <span>{text}</span>
      <button onClick={onClick} className="min-h-11 shrink-0 font-semibold">{action}</button>
    </p>
  )
}

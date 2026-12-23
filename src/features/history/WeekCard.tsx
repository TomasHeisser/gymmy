import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { getStreak } from '../../db/metrics'
import { db } from '../../db/schema'
import { getWeek } from '../../db/week'
import { setPaused } from '../../db/workouts'
import { parseLocalDate, weekStart } from '../../domain/week'
import { formatDays, formatWeek } from '../../ui/format'
import { Switch } from '../../ui/Switch'

/** Cómo viene la semana en curso y la racha. */
export function WeekCard() {
  const data = useLiveQuery(async () => {
    const now = new Date()
    const [week, streak] = await Promise.all([getWeek(db, now), getStreak(db, now)])
    return { days: week?.days ?? [], streak, monday: weekStart(now) }
  }, [])
  // Para poder deshacerlo: al pausarla, deja de ser la que cortó la racha.
  const [justPaused, setJustPaused] = useState<string | null>(null)
  if (!data?.streak) return null
  const { days, monday, streak } = data
  const done = days.filter((d) => d.status === 'trained' || d.status === 'recovered').length

  function pausePast(week: string, isPaused: boolean) {
    setJustPaused(isPaused ? week : null)
    void setPaused(db, week, isPaused)
  }

  return (
    <section aria-label="Esta semana" className="mx-auto mb-6 max-w-xl">
      <p className="mb-2 flex justify-between gap-3 font-semibold">
        <span>{done} de {days.length} días esta semana</span>
        <span className={streak.days > 0 ? 'text-acento' : 'text-suave'}>Racha: {formatDays(streak.days)}</span>
      </p>
      <div aria-hidden className="flex gap-1.5">
        {days.map((d, i) => <span key={d.id} className={`h-2 grow ${i < done ? 'bg-acento' : 'bg-linea'}`} />)}
      </div>
      {!streak.isPaused && (
        <p className="mt-2 text-suave">
          {streak.missing === 0 ? 'La racha ya sigue la semana que viene.' : `Con ${formatDays(streak.missing)} más, la racha sigue la semana que viene.`}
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
      <Switch label="Pausar esta semana" hint="Por vacaciones o enfermedad: no corta la racha ni baja la adherencia" on={streak.isPaused} onChange={(on) => void setPaused(db, monday, on)} />
    </section>
  )
}

function PastWeek({ text, action, onClick }: { text: string; action: string; onClick: () => void }) {
  return (
    <p className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-panel px-4 py-2">
      <span>{text}</span>
      <button onClick={onClick} className="min-h-11 shrink-0 font-semibold text-acento">{action}</button>
    </p>
  )
}

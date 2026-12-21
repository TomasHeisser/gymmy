import { useEffect, useState } from 'react'
import { useRoute } from './app/route'
import { db } from './db/schema'
import { seedIfEmpty } from './db/seed'
import { closeStaleSession } from './db/workouts'
import { Tabs } from './app/Tabs'
import { DataScreen } from './features/data/DataScreen'
import { ExerciseScreen } from './features/exercise/ExerciseScreen'
import { useKeepScreenOn } from './features/rest/KeepScreenOn'
import { RestBar } from './features/rest/RestBar'
import { TodayScreen } from './features/today/TodayScreen'
import { WeekScreen } from './features/week/WeekScreen'

export function App() {
  const route = useRoute()
  useKeepScreenOn()
  const [ready, setReady] = useState(false)
  const [now, setNow] = useState(() => new Date())
  const [selectedDayId, setSelectedDayId] = useState<string | null>(null)

  useEffect(() => {
    async function refresh() {
      await seedIfEmpty(db)
      await closeStaleSession(db)
      setNow(new Date())
      setReady(true)
    }
    function onVisible() {
      if (document.visibilityState === 'visible') void refresh()
    }
    void refresh()
    // Pide al navegador que no borre los datos si falta espacio.
    void navigator.storage?.persist?.()
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  if (!ready) return null
  return (
    <main className="mx-auto max-w-xl px-4 pb-48 pt-[calc(env(safe-area-inset-top)+1rem)]">
      {route.name === 'today' && <TodayScreen selectedDayId={selectedDayId} onSelectDay={setSelectedDayId} now={now} />}
      {route.name === 'exercise' && <ExerciseScreen key={route.id} id={route.id} />}
      {route.name === 'data' && <DataScreen />}
      {route.name === 'week' && <WeekScreen now={now} onSelectDay={setSelectedDayId} selectedDayId={selectedDayId} />}
      <div className="fixed inset-x-0 bottom-0 bg-fondo pb-[env(safe-area-inset-bottom)]">
        <RestBar />
        {route.name !== 'exercise' && <Tabs current={route.name} />}
      </div>
    </main>
  )
}

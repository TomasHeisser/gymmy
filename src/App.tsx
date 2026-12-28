import { lazy, Suspense, useEffect, useState } from 'react'
import { type Route, useRoute } from './app/route'
import { db } from './db/schema'
import { addNewExercises, seedIfEmpty } from './db/seed'
import { closeStaleSession } from './db/workouts'
import { localDate } from './domain/week'
import { Tabs } from './app/Tabs'
import { DataScreen } from './features/data/DataScreen'
import { ExerciseScreen } from './features/exercise/ExerciseScreen'
import { useKeepScreenOn } from './features/rest/KeepScreenOn'
import { useRestAlert } from './features/rest/RestAlert'
import { RestBar } from './features/rest/RestBar'
import { type SelectedDay, TodayScreen } from './features/today/TodayScreen'
import { useWelcome } from './features/welcome/use-welcome'
import { Welcome } from './features/welcome/Welcome'
import { startCloud } from './sync/start'

// Se descargan aparte para que Hoy abra rápido. El service worker igual las guarda para usar sin conexión.
const HistoryScreen = lazy(() => import('./features/history/HistoryScreen').then((m) => ({ default: m.HistoryScreen })))
const WorkoutScreen = lazy(() => import('./features/history/WorkoutScreen').then((m) => ({ default: m.WorkoutScreen })))
const SummaryScreen = lazy(() => import('./features/today/SummaryScreen').then((m) => ({ default: m.SummaryScreen })))
const RoutinesScreen = lazy(() => import('./features/routines/RoutinesScreen').then((m) => ({ default: m.RoutinesScreen })))
const RoutineScreen = lazy(() => import('./features/routines/RoutineScreen').then((m) => ({ default: m.RoutineScreen })))
const ProgressScreen = lazy(() => import('./features/progress/ProgressScreen').then((m) => ({ default: m.ProgressScreen })))
const ExerciseProgressScreen = lazy(() => import('./features/progress/ExerciseProgressScreen').then((m) => ({ default: m.ExerciseProgressScreen })))

/** Pantallas que en la Mac aprovechan el ancho. Las demás se leen mejor en una columna. */
const WIDTHS: Partial<Record<Route['name'], string>> = {
  history: 'lg:max-w-5xl', workout: 'lg:max-w-5xl', routines: 'lg:max-w-3xl', routine: 'lg:max-w-7xl', progress: 'lg:max-w-5xl', exerciseProgress: 'lg:max-w-5xl',
}

export function App() {
  const route = useRoute()
  useKeepScreenOn()
  useRestAlert()
  const [ready, setReady] = useState(false)
  const [now, setNow] = useState(() => new Date())
  const [selectedDay, setSelectedDay] = useState<SelectedDay | null>(null)
  const { isNew, finish } = useWelcome(ready)

  useEffect(() => {
    async function refresh() {
      await seedIfEmpty(db)
      await addNewExercises(db)
      await closeStaleSession(db)
      setNow((before) => {
        const today = new Date()
        // Un día elegido ayer no puede tapar el que toca hoy.
        if (localDate(before) !== localDate(today)) setSelectedDay(null)
        return today
      })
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

  useEffect(() => {
    if (ready) void startCloud()
  }, [ready])

  if (!ready || isNew === undefined) return null
  const isWelcome = isNew && route.name === 'today'
  return (
    // Desde 1024 px las secciones van en un menú lateral, y el contenido, siempre desde el mismo borde.
    <main className={`mx-auto max-w-xl px-4 pb-60 pt-[calc(env(safe-area-inset-top)+1rem)] ${isWelcome ? '' : `lg:mx-0 lg:box-content lg:pl-60 lg:pr-6 lg:pt-8 ${WIDTHS[route.name] ?? 'lg:max-w-2xl'}`}`}>
      {isWelcome && <Welcome onDone={finish} />}
      {route.name === 'today' && !isWelcome && <TodayScreen selected={selectedDay} onSelect={setSelectedDay} now={now} />}
      {route.name === 'exercise' && <ExerciseScreen key={route.id} id={route.id} onFinish={() => setSelectedDay(null)} />}
      {route.name === 'data' && <DataScreen />}
      <Suspense fallback={null}>
        {route.name === 'history' && <HistoryScreen view={route.view} />}
        {route.name === 'workout' && <WorkoutScreen key={route.id} id={route.id} />}
        {route.name === 'summary' && <SummaryScreen key={route.id} id={route.id} />}
        {route.name === 'routines' && <RoutinesScreen />}
        {route.name === 'routine' && <RoutineScreen key={route.id} id={route.id} />}
        {route.name === 'progress' && <ProgressScreen key={route.view} view={route.view} />}
        {route.name === 'exerciseProgress' && <ExerciseProgressScreen key={route.id} id={route.id} />}
      </Suspense>
      <div id="barra" className={`fixed inset-x-0 bottom-0 z-10 bg-fondo pb-[env(safe-area-inset-bottom)] ${isWelcome ? '' : 'lg:left-52'}`}>
        <RestBar currentId={route.name === 'exercise' ? route.id : null} />
        {!isWelcome && <Tabs current={route.name} isHidden={route.name === 'exercise'} onNavigate={() => { if (selectedDay?.isLooking) setSelectedDay(null) }} />}
      </div>
    </main>
  )
}

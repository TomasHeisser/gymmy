import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { Back } from '../../app/Back'
import { usePlace } from '../../app/history'
import { paths } from '../../app/route'
import { loadMetrics } from '../../db/metrics'
import { db } from '../../db/schema'
import { buildTracks, buildWeeks } from '../../domain/metrics'
import { weekStart } from '../../domain/week'
import { Title } from '../../ui/Title'
import { RoutineComparison } from './RoutineComparison'

/** Se abre desde Rutinas: se mira al cambiar de una a otra, no todas las semanas. */
export function CompareRoutines() {
  usePlace()
  const data = useLiveQuery(() => loadMetrics(db))
  const found = useMemo(() => data && { weeks: buildWeeks(data, weekStart(new Date()), data.currentPlan), tracks: buildTracks(data) }, [data])
  if (!data || !found) return null
  return (
    <>
      <Back href={paths.routines}>Rutinas</Back>
      <Title className="mb-4">Comparar rutinas</Title>
      <RoutineComparison {...found} routineNames={data.routineNames} gymNames={data.gymNames} />
    </>
  )
}

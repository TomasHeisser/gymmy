import { useLiveQuery } from 'dexie-react-hooks'
import { getMeasurements, getProfile, getWeights } from '../../db/body'
import { db } from '../../db/schema'
import { CaloriesSection } from './CaloriesSection'
import { MeasurementsSection } from './MeasurementsSection'
import { WeightSection } from './WeightSection'

/** Vista «Cuerpo» de Progreso. */
export function BodyView() {
  const data = useLiveQuery(async () => {
    const [weights, profile, measurements] = await Promise.all([getWeights(db), getProfile(db), getMeasurements(db)])
    return { weights, profile, measurements }
  })
  if (!data) return null
  const now = new Date()

  return (
    <>
      <WeightSection weights={data.weights} now={now} />
      <CaloriesSection weights={data.weights} profile={data.profile} now={now} />
      <MeasurementsSection measurements={data.measurements} now={now} />
    </>
  )
}

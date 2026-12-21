import { useLiveQuery } from 'dexie-react-hooks'
import { paths } from '../../app/route'
import { getMeasurements, getProfile, getWeights } from '../../db/body'
import { db } from '../../db/schema'
import { CaloriesSection } from './CaloriesSection'
import { MeasurementsSection } from './MeasurementsSection'
import { WeightSection } from './WeightSection'

export function BodyScreen() {
  const data = useLiveQuery(async () => {
    const [weights, profile, measurements] = await Promise.all([getWeights(db), getProfile(db), getMeasurements(db)])
    return { weights, profile, measurements }
  })
  if (!data) return null
  const now = new Date()

  return (
    <>
      <a href={paths.data} className="-ml-2 inline-block px-2 py-2.5 font-semibold text-acento">‹ Más</a>
      <h1 className="mb-4 text-3xl font-bold">Peso y calorías</h1>
      <WeightSection weights={data.weights} now={now} />
      <CaloriesSection weights={data.weights} profile={data.profile} now={now} />
      <MeasurementsSection measurements={data.measurements} now={now} />
    </>
  )
}

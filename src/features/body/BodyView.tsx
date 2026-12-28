import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Back } from '../../app/Back'
import { replaceWith, usePlace } from '../../app/history'
import { ICONS } from '../../app/icons'
import { allowLeaving } from '../../app/leave-guard'
import { paths } from '../../app/route'
import { getMeasurements, getProfile, getWeights, saveProfile } from '../../db/body'
import { db, type Goal } from '../../db/schema'
import { parseLocalDate, weekStart } from '../../domain/week'
import { weeklyAverages } from '../../domain/nutrition'
import { formatKg, formatWeek } from '../../ui/format'
import { primary } from '../../ui/button-styles'
import { Title } from '../../ui/Title'
import { Calories } from './Calories'
import { round, roundTo } from './format'
import { MeasurementsSection } from './MeasurementsSection'
import { bodyStatus } from './pace'
import { ProfileForm } from './ProfileForm'
import { WeightChart } from './WeightChart'
import { WeightHistory } from './WeightHistory'
import { WeightSheet } from './WeightSheet'

/** Lo que se toca cada tanto va a un paso, para que la vista abra con la respuesta. */
export const BODY_DETAILS = { calorias: 'Cuánto comer', pesos: 'Pesos cargados', medidas: 'Medidas', objetivo: 'Tu objetivo' }
export type BodyDetail = keyof typeof BODY_DETAILS

const GOAL: Record<Goal, string> = { bulk: 'Subir de peso', maintain: 'Mantener', cut: 'Bajar de peso' }

function useBody() {
  return useLiveQuery(async () => {
    const [weights, profile, measurements] = await Promise.all([getWeights(db), getProfile(db), getMeasurements(db)])
    return { weights, profile, measurements }
  })
}

/** Vista «Cuerpo» de Progreso. */
export function BodyView() {
  const data = useBody()
  const [weighing, setWeighing] = useState(false)
  if (!data) return null
  const { weights, profile } = data
  const now = new Date()
  const { weightKg, plan, adjustment, title, detail } = bodyStatus(weights, profile, now)
  const lastWeek = weeklyAverages(weights).at(-1)?.weekStart

  return (
    <>
      <section className="rounded-2xl bg-panel p-4">
        <h2 className="text-xl font-semibold leading-snug">{title}</h2>
        <p className="text-suave">{detail}</p>
        {weightKg !== null && lastWeek && (
          <>
            <p className="mt-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
              <span className="whitespace-nowrap font-titulo text-6xl font-bold leading-none tabular-nums">
                {formatKg(round(weightKg, 1))}<span className="text-2xl font-semibold text-suave"> kg</span>
              </span>
              <span className="text-[0.9375rem] text-suave">{lastWeek === weekStart(now) ? 'Promedio de esta semana' : `Promedio del ${formatWeek(parseLocalDate(lastWeek))}`}</span>
            </p>
            <WeightChart weights={weights} />
          </>
        )}
        <button onClick={() => setWeighing(true)} className={`${primary} mt-4 w-full`}>Registrar peso</button>
      </section>

      <a href={paths.progressView(profile ? 'calorias' : 'objetivo')} className="mt-3 block rounded-2xl bg-panel p-4">
        <span className="flex items-center justify-between gap-3 font-semibold">Cuánto comer por día <Next /></span>
        {plan ? (
          <span className="mt-2 flex flex-wrap gap-x-6 gap-y-2">
            <Amount value={plan.low === plan.high ? String(plan.low) : `${plan.low} a ${plan.high}`} unit="kcal" />
            <Amount value={`${roundTo(plan.proteinG, 5)} g`} unit="proteína" />
          </span>
        ) : <span className="block text-suave">{!profile ? 'Completá tu objetivo y tus datos para calcularlo' : weightKg === null ? 'Falta tu peso para calcularlo' : 'Ver por qué no se calcula'}</span>}
        {(adjustment?.status === 'add' || adjustment?.status === 'reduce') && (
          <span className="mt-3 block border-t border-linea pt-3">Propuesta: {adjustment.status === 'add' ? 'sumar' : 'restar'} {adjustment.kcal} kcal por día</span>
        )}
      </a>

      <nav className="mt-3 rounded-2xl bg-panel px-4">
        <Row view="medidas" label="Medidas" value="Opcional" />
        <Row view="objetivo" label="Tu objetivo" value={profile ? GOAL[profile.goal] : 'Sin completar'} />
        {weights.length > 0 && <Row view="pesos" label="Pesos cargados" value={String(weights.length)} />}
      </nav>
      {weighing && <WeightSheet weights={weights} onClose={() => setWeighing(false)} />}
    </>
  )
}

const Next = () => <span aria-hidden className="shrink-0 text-suave [&_svg]:size-5">{ICONS.next}</span>

function Amount({ value, unit }: { value: string; unit: string }) {
  return <span><span className="block font-titulo text-3xl font-bold leading-none tabular-nums">{value}</span><span className="text-[0.9375rem] text-suave">{unit}</span></span>
}

function Row({ view, label, value }: { view: BodyDetail; label: string; value: string }) {
  return (
    <a href={paths.progressView(view)} className="flex min-h-14 items-center justify-between gap-3 border-b border-linea py-2 last:border-transparent">
      <span className="font-semibold">{label}</span>
      <span className="flex items-center gap-2 text-right text-suave">{value}<Next /></span>
    </a>
  )
}

export function BodyDetailScreen({ view }: { view: BodyDetail }) {
  usePlace()
  const data = useBody()
  if (!data) return null
  const now = new Date()
  return (
    <>
      <Back href={paths.body}>Cuerpo</Back>
      <Title className="mb-4">{BODY_DETAILS[view]}</Title>
      {view === 'calorias' && <Calories weights={data.weights} profile={data.profile} now={now} />}
      {view === 'pesos' && <WeightHistory weights={data.weights} />}
      {view === 'medidas' && <MeasurementsSection measurements={data.measurements} now={now} />}
      {view === 'objetivo' && (
        <ProfileForm
          profile={data.profile}
          now={now}
          onSave={async (profile) => {
            await saveProfile(db, profile)
            allowLeaving()
            replaceWith(paths.body)
          }}
        />
      )}
    </>
  )
}

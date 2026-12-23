import { useState } from 'react'
import { adjustCalories, saveProfile } from '../../db/body'
import { type BodyWeight, db, type Goal, type Profile } from '../../db/schema'
import { type Adjustment, type CaloriePlan, caloriePlan, expectedRate, isAdult, suggestAdjustment, weeklyAverages, weightTrend } from '../../domain/nutrition'
import { localDate } from '../../domain/week'
import { formatKg } from '../../ui/format'
import { primaryButton, secondaryButton } from './controls'
import { formatChange, round } from './format'
import { ProfileForm } from './ProfileForm'

const GOAL_TEXT: Record<Goal, string> = { bulk: 'Para subir', maintain: 'Para mantener', cut: 'Para bajar' }

const factorFormat = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 3 })
const signedKcal = (kcal: number) => `${kcal < 0 ? '−' : '+'} ${Math.abs(kcal)} kcal`
const roundTo = (value: number, step: number) => Math.round(value / step) * step

interface Props {
  weights: BodyWeight[]
  profile: Profile | undefined
  now: Date
}

export function CaloriesSection({ weights, profile, now }: Props) {
  const [editing, setEditing] = useState(false)

  return (
    <section className="mt-8">
      <h2 className="mb-2 text-xl font-bold">Calorías</h2>
      {profile && !editing ? (
        <>
          <Calories weights={weights} profile={profile} now={now} />
          <button onClick={() => setEditing(true)} className={`mt-3 w-full ${secondaryButton}`}>Editar perfil y objetivo</button>
        </>
      ) : (
        <>
          {!profile && <p className="mb-3 text-suave">Completá tu perfil para estimar cuánto comer.</p>}
          <ProfileForm
            profile={profile}
            now={now}
            onCancel={profile && (() => setEditing(false))}
            onSave={async (data) => {
              await saveProfile(db, data)
              setEditing(false)
            }}
          />
        </>
      )}
    </section>
  )
}

function Calories({ weights, profile, now }: Props & { profile: Profile }) {
  if (!isAdult(profile.birthDate, now)) {
    return <p>Este cálculo es a partir de los 18 años. Para saber cuánto comer, consultá a un profesional de la nutrición.</p>
  }
  const weightKg = weeklyAverages(weights).at(-1)?.averageKg
  const plan = weightKg === undefined ? null : caloriePlan(profile, weightKg, now)
  if (weightKg === undefined || !plan) return <p>Cargá tu peso para ver el cálculo.</p>

  const macros = [['Proteína', plan.proteinG], ['Grasa', plan.fatG], ['Carbohidratos', plan.carbsG]] as const
  return (
    <div>
      <div className="border-b border-linea pb-4">
        <p className="text-suave">{GOAL_TEXT[plan.goal]}, por día</p>
        <p className="font-titulo text-5xl font-bold leading-none tabular-nums">
          {plan.low === plan.high ? plan.low : `${plan.low} a ${plan.high}`}<span className="text-2xl font-semibold text-suave"> kcal</span>
        </p>
        <dl className="mt-3">
          {macros.map(([name, value]) => (
            <div key={name} className="flex justify-between py-1">
              <dt className="text-suave">{name}</dt>
              <dd className="font-semibold tabular-nums">unos {roundTo(value, 5)} g</dd>
            </div>
          ))}
        </dl>
        {plan.isLowBmi && profile.goal === 'cut' && (
          <p className="mt-3">Con tu peso y altura actuales, Gymmy no propone bajar: el cálculo es para mantener. Si querés bajar, consultá antes a un profesional.</p>
        )}
        <p className="mt-3 text-suave">
          Es una estimación general, no una indicación médica ni nutricional. Si tenés una condición de salud, un embarazo o antecedentes de
          trastornos alimentarios, consultá a un profesional.
        </p>
      </div>
      <Calculation plan={plan} profile={profile} weightKg={weightKg} />
      <TrendAdjustment plan={plan} profile={profile} weights={weights} weightKg={weightKg} now={now} />
    </div>
  )
}

function Calculation({ plan, profile, weightKg }: { plan: CaloriePlan; profile: Profile; weightKg: number }) {
  const difference = roundTo(plan.target, 10) - roundTo(plan.expenditure, 10)
  const rows = [
    {
      name: 'En reposo',
      detail: `10 × ${formatKg(round(weightKg, 1))} kg + 6,25 × ${formatKg(profile.heightCm)} cm − 5 × ${plan.age} años ${profile.sex === 'male' ? '+ 5' : '− 161'}`,
      value: plan.resting,
    },
    { name: 'Con tu actividad', detail: `× ${factorFormat.format(plan.factor)}`, value: plan.expenditure - plan.adjustment },
    ...(plan.adjustment === 0 ? [] : [{ name: 'Ajuste según tu tendencia', detail: signedKcal(plan.adjustment), value: plan.expenditure }]),
    {
      name: GOAL_TEXT[plan.goal],
      detail: difference === 0 ? 'Sin cambios' : signedKcal(difference),
      value: plan.target,
    },
  ]
  return (
    <details className="border-b border-linea">
      <summary className="flex min-h-14 cursor-pointer items-center justify-between font-semibold">
        Cómo se calcula <span aria-hidden className="text-suave">⌄</span>
      </summary>
      <dl className="border-t border-linea pt-2">
        {rows.map((row) => (
          <div key={row.name} className="flex items-baseline justify-between gap-3 py-2">
            <dt>{row.name}<span className="block text-suave">{row.detail}</span></dt>
            <dd className="shrink-0 font-semibold tabular-nums">{roundTo(row.value, 10)} kcal</dd>
          </div>
        ))}
      </dl>
      <p className="pb-4 pt-2 text-suave">
        Fórmula de Mifflin-St Jeor, con el promedio de tu última semana con datos. Puede errar un 10 % o más: por eso es un rango.
        Proteína, {plan.goal === 'cut' ? '2' : '1,8'} g por kilo; grasa, al menos 0,8 g por kilo; el resto, carbohidratos.
      </p>
    </details>
  )
}

interface TrendProps {
  plan: CaloriePlan
  profile: Profile
  weights: BodyWeight[]
  weightKg: number
  now: Date
}

function TrendAdjustment({ plan, profile, weights, weightKg, now }: TrendProps) {
  // Cualquier cambio en el perfil cambia el objetivo: se mide desde ahí.
  const trend = weightTrend(weights, now, localDate(new Date(profile.updatedAt)))
  const suggestion = trend.status === 'ready' ? suggestAdjustment(plan, trend.kgPerWeek, weightKg) : null

  return (
    <div className="pt-4">
      <h3 className="font-semibold">Ajuste según tu tendencia</h3>
      {trend.status === 'ready' ? (
        <>
          <p className="text-suave">Tu ritmo: {formatChange(trend.kgPerWeek, 2)} kg por semana. Esperado: {formatChange(expectedRate(plan), 2)}.</p>
          <p className="mt-2">{describeAdjustment(plan, suggestion!)}</p>
          {(suggestion?.status === 'add' || suggestion?.status === 'reduce') && (
            <button
              onClick={() => void adjustCalories(db, suggestion.status === 'add' ? suggestion.kcal : -suggestion.kcal)}
              className={`mt-3 w-full ${primaryButton}`}
            >
              {suggestion.status === 'add' ? 'Sumar' : 'Restar'} {suggestion.kcal} kcal al objetivo
            </button>
          )}
          <p className="mt-2 text-suave">Gymmy no registra comidas: esto supone que comiste cerca del objetivo.</p>
        </>
      ) : (
        <p className="text-suave">
          {trend.status === 'stale' && 'Falta un peso reciente para comparar.'}
          {trend.status === 'missing_weeks' &&
            `${trend.weeks === 1 ? 'Falta 1 semana' : `Faltan ${trend.weeks} semanas`} con al menos un peso desde tu último cambio de perfil.`}
          {trend.status === 'missing_days' && `${trend.days === 1 ? 'Falta 1 día' : `Faltan ${trend.days} días`} para tener datos suficientes.`}
        </p>
      )}
      {plan.adjustment !== 0 && (
        <p className="mt-2 flex items-center justify-between gap-3">
          <span>Ajuste guardado: {signedKcal(plan.adjustment)}</span>
          <button onClick={() => void adjustCalories(db, null)} className="-mr-2 min-h-11 shrink-0 px-2 font-semibold text-acento">Quitar</button>
        </p>
      )}
    </div>
  )
}

function describeAdjustment(plan: CaloriePlan, adjustment: Adjustment): string {
  const later = 'y volvé a mirar en 2 o 3 semanas'
  switch (adjustment.status) {
    case 'on_track': return 'Vas al ritmo esperado: seguí igual.'
    case 'add': return `Probá sumar unas ${adjustment.kcal} kcal por día a lo que venís comiendo ${later}.`
    case 'reduce': return `Probá restar unas ${adjustment.kcal} kcal por día a lo que venís comiendo, sin bajar de ${Math.ceil(plan.floor / 50) * 50}, ${later}.`
    case 'at_limit': return 'Tu ritmo está por encima del esperado, pero Gymmy no propone comer menos que este objetivo. Si querés ajustarlo, consultá a un profesional.'
  }
}

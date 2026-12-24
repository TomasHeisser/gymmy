import { useLiveQuery } from 'dexie-react-hooks'
import type { ReactNode } from 'react'
import { paths } from '../../app/route'
import { useScrollToTop } from '../../app/use-scroll-to-top'
import { db } from '../../db/schema'
import { getSummary } from '../../db/summary'
import { parseLocalDate } from '../../domain/week'
import { formatDay, formatDays, formatKg } from '../../ui/format'
import { Title } from '../../ui/Title'
import { primary } from '../../ui/button-styles'

const whole = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 })

export function SummaryScreen({ id }: { id: string }) {
  useScrollToTop()
  const summary = useLiveQuery(async () => ({ found: await getSummary(db, id) }), [id])
  if (!summary) return null
  if (!summary.found) return <a href={paths.today} className="text-acento">Volver a Hoy</a>
  const { dayName, date, minutes, sets, volumeKg, isPartial, isNormal, improvements, raises, week, streakDays } = summary.found

  return (
    <>
      <header className="mb-5">
        <Title className="mb-1">{`${dayName} terminado`}</Title>
        <p className="text-suave">{formatDay(parseLocalDate(date))}</p>
      </header>

      <dl className="mb-6 flex justify-between gap-4 border-y border-linea py-4">
        <Total label="Minutos" value={whole.format(minutes)} />
        <Total label="Series" value={whole.format(sets)} />
        <Total label={isPartial ? 'Kilos (parcial)' : 'Kilos'} value={whole.format(volumeKg)} />
      </dl>

      {week && (
        <section className="mb-6" aria-label="Avance de la semana">
          <p className="mb-2 font-semibold">{week.done === week.planned ? 'Semana completa' : `${week.done} de ${week.planned} días esta semana`}</p>
          <div aria-hidden className="flex gap-1.5">
            {Array.from({ length: week.planned }, (_, i) => <span key={i} className={`h-2 grow ${i < week.done ? 'bg-acento' : 'bg-linea'}`} />)}
          </div>
          {streakDays !== null && <p className="mt-2 font-semibold text-acento">Racha: {formatDays(streakDays)}</p>}
        </section>
      )}

      {!isNormal && <p className="mb-6 rounded-xl bg-panel px-4 py-3 text-suave">Fue un día malo o una descarga: no se compara, y la próxima vez vas a ver los pesos del último entrenamiento normal.</p>}

      {improvements.length > 0 && (
        <List title={improvements.length === 1 ? 'Mejoraste en 1 ejercicio' : `Mejoraste en ${improvements.length} ejercicios`}>
          {improvements.map(({ name, before, now, isRecord }) => (
            <Row key={name} name={name} detail={isRecord ? 'Récord de 1RM estimado' : `Antes ${formatSet(before)}`}>
              <span className="font-semibold text-acento">{formatSet(now)}</span>
            </Row>
          ))}
        </List>
      )}
      {raises.length > 0 && (
        <List title={raises.length === 1 ? 'La próxima subís en 1' : `La próxima subís en ${raises.length}`}>
          {raises.map(({ name, weightKg }) => <Row key={name} name={name}><span className="font-semibold">{formatKg(weightKg)} kg</span></Row>)}
        </List>
      )}

      <a href={paths.today} className={`${primary} mt-2 grid place-items-center`}>Listo</a>
      <a href={paths.workout(id)} className="mt-2 grid min-h-12 place-items-center font-semibold text-acento">Ver o corregir las series</a>
    </>
  )
}

const formatSet = (s: { weightKg: number; reps: number }) => `${formatKg(s.weightKg)} × ${s.reps}`

function Total({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="text-sm text-suave">{label}</dt>
      <dd className="font-titulo text-5xl font-bold leading-none">{value}</dd>
    </div>
  )
}

function List({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-6">
      <h2 className="mb-2 text-xl font-bold">{title}</h2>
      <ul className="divide-y divide-linea border-y border-linea">{children}</ul>
    </section>
  )
}

function Row({ name, detail, children }: { name: string; detail?: string; children: ReactNode }) {
  return (
    <li className="flex min-h-14 items-center justify-between gap-3 py-2">
      <span>
        <span className="block leading-snug">{name}</span>
        {detail && <span className="block text-[0.9375rem] text-suave">{detail}</span>}
      </span>
      <span className="shrink-0 whitespace-nowrap font-titulo text-2xl">{children}</span>
    </li>
  )
}

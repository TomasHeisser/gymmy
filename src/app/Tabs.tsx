import { ICONS } from './icons'
import { paths, type Route } from './route'

const TABS: { label: string; icon: keyof typeof ICONS; href: string; routes: Route['name'][] }[] = [
  { label: 'Hoy', icon: 'dumbbell', href: paths.today, routes: ['today', 'summary'] },
  { label: 'Semana', icon: 'calendar', href: paths.week, routes: ['week', 'history', 'workout'] },
  { label: 'Rutinas', icon: 'list', href: paths.routines, routes: ['routines', 'routine'] },
  { label: 'Progreso', icon: 'chart', href: paths.progress, routes: ['progress', 'exerciseProgress'] },
  { label: 'Más', icon: 'more', href: paths.data, routes: ['data', 'body'] },
]

export function Tabs({ current }: { current: Route['name'] }) {
  return (
    <nav aria-label="Secciones" className="border-t border-linea">
      <div className="mx-auto grid max-w-xl grid-cols-5">
        {TABS.map(({ label, icon, href, routes }) => (
          <a
            key={href}
            href={href}
            aria-current={routes.includes(current) ? 'page' : undefined}
            className="flex h-15 flex-col items-center justify-center gap-0.5 text-[0.8125rem] text-suave aria-[current]:font-semibold aria-[current]:text-acento"
          >
            {ICONS[icon]}
            {label}
          </a>
        ))}
      </div>
    </nav>
  )
}

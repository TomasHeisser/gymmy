import { paths, type Route } from './route'

const TABS: { label: string; href: string; routes: Route['name'][] }[] = [
  { label: 'Hoy', href: paths.today, routes: ['today', 'summary'] },
  { label: 'Semana', href: paths.week, routes: ['week', 'history', 'workout'] },
  { label: 'Rutinas', href: paths.routines, routes: ['routines', 'routine'] },
  { label: 'Progreso', href: paths.progress, routes: ['progress', 'exerciseProgress'] },
  { label: 'Más', href: paths.data, routes: ['data', 'body'] },
]

export function Tabs({ current }: { current: Route['name'] }) {
  return (
    <nav aria-label="Secciones" className="border-t border-linea">
      <div className="mx-auto grid max-w-xl grid-cols-5">
        {TABS.map(({ label, href, routes }) => (
          <a
            key={href}
            href={href}
            aria-current={routes.includes(current) ? 'page' : undefined}
            className="grid h-14 place-items-center text-[0.9375rem] text-suave aria-[current]:font-semibold aria-[current]:text-acento"
          >
            {label}
          </a>
        ))}
      </div>
    </nav>
  )
}

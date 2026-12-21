import { paths, type Route } from './route'

const TABS = [
  { route: 'today', label: 'Hoy' },
  { route: 'week', label: 'Semana' },
  { route: 'data', label: 'Datos' },
] as const

export function Tabs({ current }: { current: Route['name'] }) {
  return (
    <nav aria-label="Secciones" className="border-t border-linea">
      <div className="mx-auto grid max-w-xl grid-cols-3">
        {TABS.map(({ route, label }) => (
          <a
            key={route}
            href={paths[route]}
            aria-current={current === route ? 'page' : undefined}
            className="grid h-14 place-items-center text-suave aria-[current]:font-semibold aria-[current]:text-acento"
          >
            {label}
          </a>
        ))}
      </div>
    </nav>
  )
}

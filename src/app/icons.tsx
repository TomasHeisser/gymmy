import type { ReactNode } from 'react'

const icon = (children: ReactNode) => (
  <svg aria-hidden viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
)

/** Dibujados acá para no sumar una librería por unos pocos íconos. */
export const ICONS = {
  dumbbell: icon(<path d="M8.5 12h7M6 6.5v11M8.5 6.5v11M15.5 6.5v11M18 6.5v11M6 6.5h2.5M6 17.5h2.5M15.5 6.5H18M15.5 17.5H18M3.5 10v4M20.5 10v4" />),
  calendar: icon(<><rect x="4" y="5.5" width="16" height="14.5" rx="2.5" /><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4M8.5 14.5l2 2 4-4" /></>),
  list: icon(<path d="M9.5 6.5H20M9.5 12H20M9.5 17.5H20M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01" />),
  chart: icon(<path d="M4 19.5h16M5 15l4.5-4.5 3.5 3L20 6.5M15.5 6.5H20V11" />),
  account: icon(<><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="10" r="2.8" /><path d="M6.5 18.2c1-2.4 3-3.7 5.5-3.7s4.5 1.3 5.5 3.7" /></>),
}

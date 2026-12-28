interface Props {
  children: string
  className?: string
}

/**
 * Título de pantalla. Los nombres largos van más chicos, para no empujar hacia abajo lo que importa.
 * El tope en `vw` es para la letra grande del iPhone: que entre una palabra entera.
 */
export function Title({ children, className = '' }: Props) {
  const size = children.length <= 14 ? 'text-[min(3.375rem,19vw)]' : children.length <= 26 ? 'text-[min(2.5rem,15vw)]' : 'text-[min(2rem,12vw)]'
  return <h1 className={`min-w-0 font-titulo font-bold uppercase leading-[0.95] text-balance wrap-anywhere ${size} ${className}`}>{children}</h1>
}

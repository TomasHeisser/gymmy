interface Props {
  children: string
  className?: string
}

/** Título de pantalla. Los nombres largos van más chicos, para no empujar hacia abajo lo que importa. */
export function Title({ children, className = '' }: Props) {
  const size = children.length <= 14 ? 'text-[3.375rem]' : children.length <= 26 ? 'text-[2.5rem]' : 'text-[2rem]'
  return <h1 className={`min-w-0 font-titulo font-bold uppercase leading-[0.95] text-balance wrap-anywhere ${size} ${className}`}>{children}</h1>
}

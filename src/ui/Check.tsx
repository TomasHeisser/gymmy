import { Tick } from './Tick'

/** Mide siempre lo mismo. Sin marcar toma el color del texto, para verse también sobre el ámbar. */
export function Check({ on }: { on: boolean }) {
  return (
    <span aria-hidden className={`grid size-7 shrink-0 place-items-center rounded-full border-[2.5px] ${on ? 'border-acento bg-acento text-sobre-acento' : 'border-current'}`}>
      {on && <Tick className="size-4.5" />}
    </span>
  )
}

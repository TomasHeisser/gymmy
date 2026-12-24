/**
 * Los botones de toda la app. El ancho y los márgenes los pone cada pantalla.
 * Cómo responden al tocarlos y el foco del teclado están en `src/index.css`.
 */
const base = 'min-h-12 rounded-xl px-3 font-semibold disabled:opacity-50'

export const primary = `${base} bg-acento text-sobre-acento`
export const secondary = `${base} border border-linea`
/** Borra. */
export const danger = `${base} bg-peligro text-fondo`
/** Abre la confirmación para borrar. */
export const dangerOutline = `${base} border border-linea text-peligro`

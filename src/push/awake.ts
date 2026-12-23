/**
 * Mantiene despierta la app en segundo plano durante el descanso, para que pueda
 * avisar sin internet (ADR 0010). iOS pausa las web apps al salir, salvo que
 * estén reproduciendo audio: se reproduce uno inaudible, mezclado con la música.
 */

/** Cuánto espera a que el toque inicie un descanso antes de soltar el audio. */
const GRACE_MS = 3_000

let audio: HTMLAudioElement | undefined
let isHeld = false
let grace: ReturnType<typeof setTimeout> | undefined

/** Solo Safari permite mezclarse con otra app; en los demás, el audio cortaría la música. */
const getAudioSession = () => (navigator as Navigator & { audioSession?: { type: string } }).audioSession

/** Si este dispositivo puede avisar sin la nube. */
export const canStayAwake = () => getAudioSession() !== undefined

/** Hay que llamarla directo desde el toque que confirma la serie: si no, iOS no deja reproducir. */
export function stayAwake(): void {
  const session = getAudioSession()
  if (!session) return
  session.type = 'ambient'
  audio ??= createQuietAudio()
  // Si iOS no lo permite, avisa la nube.
  if (audio.paused) audio.play().catch(console.error)
  if (isHeld) return
  clearTimeout(grace)
  grace = setTimeout(letSleep, GRACE_MS)
}

/** Empezó un descanso: sigue despierta hasta `letSleep`. */
export function holdAwake(): void {
  isHeld = true
  clearTimeout(grace)
}

export function letSleep(): void {
  isHeld = false
  clearTimeout(grace)
  audio?.pause()
}

export const isAwake = () => audio !== undefined && !audio.paused

/** Un segundo de WAV en bucle. No es silencio puro, para que iOS lo cuente como sonido. */
function createQuietAudio(): HTMLAudioElement {
  const rate = 8000
  const bytes = rate * 2
  const view = new DataView(new ArrayBuffer(44 + bytes))
  const text = (at: number, value: string) => [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF')
  view.setUint32(4, 36 + bytes, true)
  text(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true) // PCM
  view.setUint16(22, 1, true) // Mono
  view.setUint32(24, rate, true)
  view.setUint32(28, bytes, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true) // Bits por muestra
  text(36, 'data')
  view.setUint32(40, bytes, true)
  for (let i = 0; i < rate; i++) view.setInt16(44 + i * 2, i % 2, true)
  const element = new Audio(URL.createObjectURL(new Blob([view], { type: 'audio/wav' })))
  element.loop = true
  return element
}

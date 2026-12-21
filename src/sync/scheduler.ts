/**
 * `more`: quedó algo por subir. `retry`: falló y conviene insistir.
 * `stop`: no tiene sentido insistir hasta que la persona haga algo.
 */
export type Outcome = 'done' | 'more' | 'retry' | 'stop'

const AFTER_CHANGE_MS = 4_000
const FIRST_RETRY_MS = 5_000
const MAX_RETRY_MS = 5 * 60_000

/** Decide cuándo sincronizar. Nunca corre dos veces a la vez. */
export function createScheduler(run: () => Promise<Outcome>, random: () => number = Math.random) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let running: Promise<void> | undefined
  let failures = 0
  let stopped = false

  function schedule(delay: number) {
    clearTimeout(timer)
    timer = setTimeout(() => void now(), delay)
  }

  async function attempt() {
    const outcome = await run().catch((): Outcome => 'retry')
    failures = outcome === 'retry' ? failures + 1 : 0
    if (outcome === 'stop') stopped = true
    if (stopped) return
    if (outcome === 'more') schedule(AFTER_CHANGE_MS)
    // Con algo de azar, para que los dispositivos no insistan todos juntos.
    if (outcome === 'retry') schedule(Math.min(FIRST_RETRY_MS * 2 ** (failures - 1), MAX_RETRY_MS) * (0.5 + random() / 2))
  }

  /** Al abrir la app, al volver la señal o a pedido. */
  function now(): Promise<void> {
    if (running) return running
    clearTimeout(timer)
    timer = undefined
    stopped = false
    running = attempt().finally(() => (running = undefined))
    return running
  }

  return {
    now,
    /** Hubo un cambio local: espera un momento para juntar varios. */
    changed() {
      if (!running && !stopped && failures === 0) schedule(AFTER_CHANGE_MS)
    },
    /** La app pasa a segundo plano: intenta subir lo que estaba esperando. */
    flush() {
      if (timer !== undefined && failures === 0) void now()
    },
    stop() {
      stopped = true
      clearTimeout(timer)
      timer = undefined
    },
  }
}

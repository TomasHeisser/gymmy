import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createScheduler, type Outcome } from './scheduler'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

/** Con `random` en 1 las esperas son exactas. */
function setup(...outcomes: Outcome[]) {
  const run = vi.fn(async () => outcomes.shift() ?? 'done')
  return { run, scheduler: createScheduler(run, () => 1) }
}

it('junta varios cambios seguidos en un solo envío', async () => {
  const { run, scheduler } = setup()
  for (let i = 0; i < 5; i++) {
    scheduler.changed()
    await vi.advanceTimersByTimeAsync(1_000)
  }
  expect(run).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(4_000)
  expect(run).toHaveBeenCalledTimes(1)
})

it('reintenta esperando cada vez más, y un cambio local no lo acelera', async () => {
  const { run, scheduler } = setup('retry', 'retry', 'retry', 'done')
  await scheduler.now()
  scheduler.changed()
  await vi.advanceTimersByTimeAsync(4_900)
  expect(run).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(100)
  expect(run).toHaveBeenCalledTimes(2)
  await vi.advanceTimersByTimeAsync(10_000)
  expect(run).toHaveBeenCalledTimes(3)
  await vi.advanceTimersByTimeAsync(20_000)
  expect(run).toHaveBeenCalledTimes(4)
  await vi.advanceTimersByTimeAsync(3_600_000)
  expect(run).toHaveBeenCalledTimes(4)
})

it('la espera tiene un máximo de 5 minutos', async () => {
  const { run, scheduler } = setup(...Array.from({ length: 50 }, (): Outcome => 'retry'))
  await scheduler.now()
  await vi.advanceTimersByTimeAsync(3_600_000)
  const calls = run.mock.calls.length
  await vi.advanceTimersByTimeAsync(300_000)
  expect(run).toHaveBeenCalledTimes(calls + 1)
})

it('después de "stop" espera a la persona', async () => {
  const { run, scheduler } = setup('stop')
  await scheduler.now()
  scheduler.changed()
  await vi.advanceTimersByTimeAsync(3_600_000)
  expect(run).toHaveBeenCalledTimes(1)
  await scheduler.now()
  expect(run).toHaveBeenCalledTimes(2)
})

it('nunca corre dos veces a la vez', async () => {
  let finish = () => {}
  const run = vi.fn(() => new Promise<Outcome>((resolve) => (finish = () => resolve('done'))))
  const scheduler = createScheduler(run)
  const first = scheduler.now()
  void scheduler.now()
  expect(run).toHaveBeenCalledTimes(1)
  finish()
  await first
})

it('al pasar a segundo plano sube lo que estaba esperando', async () => {
  const { run, scheduler } = setup()
  scheduler.flush()
  expect(run).not.toHaveBeenCalled()
  scheduler.changed()
  scheduler.flush()
  expect(run).toHaveBeenCalledTimes(1)
})

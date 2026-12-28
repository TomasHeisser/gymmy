import { beforeEach, describe, expect, it, vi } from 'vitest'

let update: typeof import('./update')
const settle = vi.fn(async () => undefined)
const flush = () => new Promise((resolve) => setTimeout(resolve))

function open({ installed = true } = {}) {
  const store = new Map<string, string>()
  const registration = Object.assign(new EventTarget(), {
    waiting: null as { postMessage: (message: unknown) => void } | null,
    installing: new EventTarget(),
    update: vi.fn(async () => undefined),
  })
  const document = Object.assign(new EventTarget(), { visibilityState: 'visible' })
  const serviceWorker = Object.assign(new EventTarget(), { controller: installed ? {} : null, ready: Promise.resolve(registration) })
  const reload = vi.fn()
  const win = Object.assign(new EventTarget(), {
    document, navigator: { serviceWorker }, location: { reload },
    sessionStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) },
  })
  update.applyUpdates(settle, win as unknown as Window)
  const navigate = (isTrusted = true) => win.dispatchEvent(Object.defineProperty(new Event('hashchange'), 'isTrusted', { value: isTrusted }))
  const takeControl = () => serviceWorker.dispatchEvent(new Event('controllerchange'))
  /** Se publica una versión: queda descargada y en espera. Al pedirla, toma el control. */
  const publish = () => {
    registration.dispatchEvent(new Event('updatefound'))
    registration.waiting = { postMessage: takeControl }
    registration.installing.dispatchEvent(new Event('statechange'))
  }
  const comeBack = () => document.dispatchEvent(new Event('visibilitychange'))
  return { reload, navigate, publish, takeControl, comeBack, checks: registration.update, failLoad: () => win.dispatchEvent(new Event('vite:preloadError')) }
}

beforeEach(async () => {
  vi.resetModules()
  settle.mockReset().mockResolvedValue(undefined)
  update = await import('./update')
})

describe('applyUpdates', () => {
  it('avisa de la versión nueva y no recarga hasta que se la pide', async () => {
    const app = open()
    await flush()
    app.publish()
    app.navigate()
    await flush()
    expect(update.hasUpdate()).toBe(true)
    expect(app.reload).not.toHaveBeenCalled()
    update.switchVersion()
    await flush()
    expect(app.reload).toHaveBeenCalledTimes(1)
  })

  it('la primera instalación no es una versión nueva', async () => {
    const app = open({ installed: false })
    await flush()
    app.publish()
    expect(update.hasUpdate()).toBe(false)
  })

  it('al volver a la app pregunta si hay una nueva, sin repetirlo a cada rato', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const app = open()
    await flush()
    app.comeBack()
    expect(app.checks).not.toHaveBeenCalled()
    vi.setSystemTime(Date.now() + 11 * 60_000)
    app.comeBack()
    app.comeBack()
    expect(app.checks).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })

  it('si se actualizó desde otra ventana, recarga al cambiar de pantalla', async () => {
    const app = open()
    app.navigate()
    app.takeControl()
    await flush()
    expect(app.reload).not.toHaveBeenCalled()
    app.navigate()
    await flush()
    expect(app.reload).toHaveBeenCalledTimes(1)
  })

  it('espera a que termine de guardar', async () => {
    let saved = () => {}
    settle.mockReturnValue(new Promise<undefined>((resolve) => { saved = () => resolve(undefined) }))
    const app = open()
    app.takeControl()
    app.navigate()
    await flush()
    expect(update.isReloading()).toBe(true)
    expect(app.reload).not.toHaveBeenCalled()
    saved()
    await flush()
    expect(app.reload).toHaveBeenCalled()
  })

  it('no recarga por la primera instalación ni en medio del inicio de sesión', async () => {
    const first = open({ installed: false })
    first.takeControl()
    first.navigate()
    const app = open()
    app.takeControl()
    app.navigate(false)
    await flush()
    expect(first.reload).not.toHaveBeenCalled()
    expect(app.reload).not.toHaveBeenCalled()
  })

  it('si falla la descarga de una pantalla, recarga una sola vez', async () => {
    const app = open()
    app.failLoad()
    app.failLoad()
    await flush()
    expect(app.reload).toHaveBeenCalledTimes(1)
  })
})

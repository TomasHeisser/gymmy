import { beforeEach, describe, expect, it, vi } from 'vitest'

let update: typeof import('./update')
const settle = vi.fn(async () => undefined)
const flush = () => new Promise((resolve) => setTimeout(resolve))

function open({ installed = true } = {}) {
  const store = new Map<string, string>()
  const serviceWorker = Object.assign(new EventTarget(), { controller: installed ? {} : null })
  const reload = vi.fn()
  const win = Object.assign(new EventTarget(), {
    navigator: { serviceWorker }, location: { reload },
    sessionStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) },
  })
  update.applyUpdates(settle, win as unknown as Window)
  const navigate = (isTrusted = true) => win.dispatchEvent(Object.defineProperty(new Event('hashchange'), 'isTrusted', { value: isTrusted }))
  return { reload, navigate, publish: () => serviceWorker.dispatchEvent(new Event('controllerchange')), failLoad: () => win.dispatchEvent(new Event('vite:preloadError')) }
}

beforeEach(async () => {
  vi.resetModules()
  settle.mockReset().mockResolvedValue(undefined)
  update = await import('./update')
})

describe('applyUpdates', () => {
  it('recarga al cambiar de pantalla, y recién si hay una versión nueva', async () => {
    const app = open()
    app.navigate()
    app.publish()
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
    app.publish()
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
    first.publish()
    first.navigate()
    const app = open()
    app.publish()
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

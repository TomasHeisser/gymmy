import 'fake-indexeddb/auto'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { exportBackup, restoreBackup } from '../db/backup'
import { alive, GymmyDb, newRow } from '../db/schema'
import { seedIfEmpty, SETTINGS_ID } from '../db/seed'
import { updatePlanned } from '../db/routines'
import { changeSets, closeStaleSession, finishSession, getOpenSession, setDeload, setPaused } from '../db/workouts'
import { chooseRestore, countPending, resetDevice, sync } from './engine'
import { type Remote, RemoteError } from './remote'
import { getMeta, SyncDb } from './state'
import { createServer, type TestServer } from './test-server'

const HACK = 'seed-day-1-hack'
const CURL = 'seed-day-1-legCurl'
/** Lunes a la tarde. Los tests avanzan el reloj en horas desde acá. */
const start = new Date(2026, 11, 21, 18)
const at = (hours: number) => new Date(start.getTime() + hours * 3_600_000)

let server: TestServer
let user: string
let remote: Remote

/** Un dispositivo con la app recién instalada. */
async function install(installedAt = at(0)) {
  const device = { db: new GymmyDb(`db-${crypto.randomUUID()}`), state: new SyncDb(`sync-${crypto.randomUUID()}`) }
  await seedIfEmpty(device.db, installedAt)
  return device
}
type Device = Awaited<ReturnType<typeof install>>

const run = (device: Device, hours: number, via = remote, as = user) => sync(device, via, as, () => at(hours))
const train = (device: Device, id: string, hours: number, kg = 50) =>
  changeSets(device.db, id, (sets) => sets.map((s) => ({ ...s, weightKg: kg, reps: 10, completedAt: at(hours).toISOString() })), at(hours))
const content = async (device: Device) => (await exportBackup(device.db, start)).tables
const rename = (device: Device, name: string, hours: number) =>
  device.db.routines.update('seed-routine', { name, updatedAt: at(hours).toISOString() })
const routineName = async (device: Device) => (await device.db.routines.get('seed-routine'))?.name

async function expectSame(a: Device, b: Device) {
  expect(await content(a)).toEqual(await content(b))
  expect(await countPending(a)).toBe(0)
  expect(await countPending(b)).toBe(0)
}

beforeAll(async () => {
  server = await createServer()
})

beforeEach(async () => {
  user = await server.addUser(`${crypto.randomUUID()}@example.com`)
  remote = server.remoteFor(user)
})

/** iPhone con la rutina editada, un entrenamiento y todo subido. */
async function phoneInCloud() {
  const phone = await install()
  await rename(phone, 'Mi rutina', 1)
  await train(phone, HACK, 1)
  await finishSession(phone.db, at(2))
  await run(phone, 2)
  return phone
}

describe('primer inicio de sesión', () => {
  it('a: iPhone con historial y nube vacía sube todo', async () => {
    const phone = await install()
    await train(phone, HACK, 1)
    const before = await content(phone)
    expect(await run(phone, 2)).toEqual({ status: 'done', rejected: [] })
    expect(await content(phone)).toEqual(before)
    expect(await countPending(phone)).toBe(0)
    const mac = await install(at(3))
    await run(mac, 3)
    await expectSame(phone, mac)
  })

  it('b: la rutina inicial de una Mac nueva no pisa lo editado, aunque sea más nueva', async () => {
    const phone = await phoneInCloud()
    await phone.db.routineExercises.update(CURL, { deletedAt: at(2).toISOString(), updatedAt: at(2).toISOString() })
    await phone.db.settings.update(SETTINGS_ID, { keepScreenOn: true, updatedAt: at(2).toISOString() })
    await run(phone, 2)
    const before = await content(phone)

    const mac = await install(at(100))
    await run(mac, 101)
    await run(phone, 102)
    expect(await content(phone)).toEqual(before)
    await expectSame(phone, mac)
  })

  it('b: la rutina inicial intacta de la nube tampoco pisa lo editado en este dispositivo', async () => {
    const mac = await install(at(5))
    await run(mac, 5)
    const phone = await install()
    await rename(phone, 'Mi rutina', 1)
    await run(phone, 6)
    await run(mac, 7)
    expect(await routineName(mac)).toBe('Mi rutina')
    await expectSame(phone, mac)
  })

  it('c: con datos en los dos lados se suman, y ante la misma fila gana la última edición', async () => {
    const phone = await phoneInCloud()
    const mac = await install()
    await rename(mac, 'De la Mac', 3)
    await train(mac, CURL, 4)
    await finishSession(mac.db, at(5))
    await run(mac, 5)
    await run(phone, 6)
    expect(await phone.db.sessions.filter(alive).count()).toBe(2)
    expect(await routineName(phone)).toBe('De la Mac')
    await expectSame(phone, mac)
  })

  it('c: la misma semana creada en los dos no queda repetida', async () => {
    const phone = await phoneInCloud()
    const mac = await install()
    await setDeload(mac.db, true, at(3))
    await setPaused(mac.db, '2026-12-21', true, at(3))
    await run(mac, 4)
    await run(phone, 5)
    await run(mac, 6)
    expect(await mac.db.trainingWeeks.filter(alive).toArray()).toMatchObject([{ isDeload: true, isPaused: true }])
    await expectSame(phone, mac)
  })

  it('d: con otra cuenta no sube ni baja nada hasta que se confirma', async () => {
    const phone = await phoneInCloud()
    await train(phone, CURL, 3)
    const before = await content(phone)
    const other = await server.addUser(`${crypto.randomUUID()}@example.com`)
    const otherRemote = server.remoteFor(other)

    expect(await run(phone, 4, otherRemote, other)).toEqual({ status: 'other-account' })
    expect(await content(phone)).toEqual(before)
    expect(await otherRemote.pull(other, 0, 10)).toEqual([])

    await resetDevice(phone)
    expect(await run(phone, 5, otherRemote, other)).toMatchObject({ status: 'done' })
    expect(await phone.db.sessions.count()).toBe(0)
    expect(await routineName(phone)).toBe('UL PPL')

    // La primera cuenta sigue intacta en la nube.
    const mac = await install()
    await run(mac, 6)
    expect(await mac.db.sessions.count()).toBe(1)
    expect(await routineName(mac)).toBe('Mi rutina')
  })

  it('d: volver con la misma cuenta sube lo hecho sin sesión iniciada', async () => {
    const phone = await phoneInCloud()
    await train(phone, CURL, 3)
    expect(await run(phone, 4)).toMatchObject({ status: 'done' })
    const mac = await install()
    await run(mac, 5)
    await expectSame(phone, mac)
  })

  it('d: una cuenta no autorizada no toca los datos ni queda como dueña', async () => {
    const phone = await install()
    const before = await content(phone)
    const eva = await server.addUser('eva@example.com', { allowed: false })
    await expect(run(phone, 1, server.remoteFor(eva), eva)).rejects.toMatchObject({ kind: 'not-allowed' })
    expect(await content(phone)).toEqual(before)
    expect((await getMeta(phone.state)).owner).toBeNull()

    // Con datos de otra cuenta, tampoco se le ofrece reemplazarlos.
    await run(phone, 2)
    await expect(run(phone, 3, server.remoteFor(eva), eva)).rejects.toMatchObject({ kind: 'not-allowed' })
  })
})

describe('e: importar un backup viejo', () => {
  let phone: Device
  let mac: Device
  let current: Awaited<ReturnType<typeof content>>

  beforeEach(async () => {
    phone = await phoneInCloud()
    const old = await exportBackup(phone.db, at(2))
    await rename(phone, 'Rutina nueva', 24)
    await train(phone, CURL, 25)
    await finishSession(phone.db, at(26))
    await run(phone, 26)
    mac = await install()
    await run(mac, 27)
    current = await content(mac)
    await restoreBackup(phone.db, old)
  })

  it('no sube ni baja nada hasta elegir', async () => {
    const before = await content(phone)
    expect(await run(phone, 28)).toEqual({ status: 'restored' })
    expect(await content(phone)).toEqual(before)
    await run(mac, 29)
    expect(await content(mac)).toEqual(current)
  })

  it('combinar conserva lo más nuevo y no pierde entrenamientos', async () => {
    await chooseRestore(phone, 'merge')
    expect(await run(phone, 28)).toMatchObject({ status: 'done' })
    await run(mac, 29)
    expect(await content(mac)).toEqual(current)
    await expectSame(phone, mac)
  })

  it('volver al backup también lo aplica en el otro dispositivo', async () => {
    await chooseRestore(phone, 'replace')
    expect(await run(phone, 28)).toMatchObject({ status: 'done' })
    await run(mac, 29)
    expect(await routineName(mac)).toBe('Mi rutina')
    expect(await mac.db.sessions.filter(alive).count()).toBe(1)
    expect(await run(phone, 30)).toMatchObject({ status: 'done' })
    await expectSame(phone, mac)
  })

  it('la elección sobrevive a un corte', async () => {
    await chooseRestore(phone, 'replace')
    const offline: Remote = { ...remote, pull: () => Promise.reject(new RemoteError('network', '')) }
    await expect(run(phone, 28, offline)).rejects.toThrow()
    await run(phone, 29)
    await run(mac, 30)
    expect(await routineName(mac)).toBe('Mi rutina')
  })
})

describe('uso diario', () => {
  let phone: Device
  let mac: Device

  beforeEach(async () => {
    phone = await phoneInCloud()
    mac = await install()
    await run(mac, 3)
  })

  it('aplicar cambios remotos no los vuelve a subir', async () => {
    let pushed = 0
    const spy: Remote = { ...remote, push: (id, changes) => ((pushed += changes.length), remote.push(id, changes)) }
    await train(phone, CURL, 4)
    await run(phone, 4)
    await run(mac, 5, spy)
    await run(mac, 6, spy)
    expect(pushed).toBe(0)
    await expectSame(phone, mac)
  })

  it('las reps por serie llegan al otro dispositivo, y también al sacarlas', async () => {
    const edit = (repsBySet: number[] | null, hours: number) => updatePlanned(phone.db, HACK, { sets: 3, repsMin: 6, repsMax: 10, repsBySet, restSeconds: null, initialWeightKg: null }, at(hours))
    const onMac = async () => (await mac.db.routineExercises.get(HACK))?.repsBySet ?? null
    await edit([12, 11, 10], 4)
    await run(phone, 4)
    await run(mac, 5)
    expect(await onMac()).toEqual([12, 11, 10])
    await edit(null, 6)
    await run(phone, 6)
    await run(mac, 7)
    expect(await onMac()).toBeNull()
  })

  it('un borrado llega al otro dispositivo', async () => {
    const [session] = await mac.db.sessions.toArray()
    await mac.db.sessions.update(session!.id, { deletedAt: at(4).toISOString(), updatedAt: at(4).toISOString() })
    await run(mac, 4)
    await run(phone, 5)
    expect(await phone.db.sessions.filter(alive).count()).toBe(0)
    await expectSame(phone, mac)
  })

  it('un registro borrado y vuelto a cargar con el mismo id revive en el otro dispositivo', async () => {
    const id = 'weight-2026-12-21'
    await phone.db.bodyWeights.add({ ...newRow(at(4), id), date: '2026-12-21', weightKg: 70 })
    await run(phone, 4)
    await phone.db.bodyWeights.update(id, { deletedAt: at(5).toISOString(), updatedAt: at(5).toISOString() })
    await run(phone, 5)
    await run(mac, 5)
    expect((await mac.db.bodyWeights.get(id))?.deletedAt).toBe(at(5).toISOString())
    await phone.db.bodyWeights.put({ ...newRow(at(6), id), date: '2026-12-21', weightKg: 71 })
    await run(phone, 6)
    await run(mac, 7)
    expect(await mac.db.bodyWeights.toArray()).toMatchObject([{ weightKg: 71, deletedAt: null }])
    await expectSame(phone, mac)
  })

  it('el mismo día cargado en los dos sin conexión queda una sola vez, con el último', async () => {
    const id = 'weight-2026-12-21'
    await phone.db.bodyWeights.add({ ...newRow(at(4), id), date: '2026-12-21', weightKg: 70 })
    await mac.db.bodyWeights.add({ ...newRow(at(5), id), date: '2026-12-21', weightKg: 71 })
    await run(mac, 6)
    await run(phone, 7)
    expect(await phone.db.bodyWeights.toArray()).toMatchObject([{ weightKg: 71 }])
    await expectSame(phone, mac)
  })

  it('gana la última edición, sin importar quién sincroniza primero', async () => {
    await rename(phone, 'Más nueva', 6)
    await rename(mac, 'Más vieja', 5)
    await run(phone, 7)
    await run(mac, 8)
    expect(await routineName(mac)).toBe('Más nueva')
    await rename(phone, 'Vieja', 9)
    await rename(mac, 'Nueva', 10)
    await run(phone, 11)
    await run(mac, 12)
    await run(phone, 13)
    expect(await routineName(phone)).toBe('Nueva')
    await expectSame(phone, mac)
  })

  it('un reloj atrasado no pierde una edición sin conflicto', async () => {
    await rename(phone, 'Hora buena', 10)
    await run(phone, 10)
    await run(mac, 10)
    await rename(mac, 'Reloj atrasado', 10 - 1 / 60)
    await run(mac, 10)
    await run(phone, 11)
    expect(await routineName(phone)).toBe('Reloj atrasado')
    await expectSame(phone, mac)
  })

  it('si otro sube en el medio, vuelve a bajar y resuelve', async () => {
    await rename(mac, 'De la Mac', 5)
    await rename(phone, 'Del iPhone', 6)
    let raced = false
    const race: Remote = {
      ...remote,
      async push(id, changes) {
        if (!raced) {
          raced = true
          await run(phone, 6)
        }
        return remote.push(id, changes)
      },
    }
    await run(mac, 7, race)
    expect(await routineName(mac)).toBe('Del iPhone')
    await expectSame(phone, mac)
  })

  it('una edición hecha durante el envío queda pendiente', async () => {
    await rename(mac, 'Primera', 5)
    const slow: Remote = {
      ...remote,
      async push(id, changes) {
        const result = await remote.push(id, changes)
        await rename(mac, 'Segunda', 6)
        return result
      },
    }
    await run(mac, 5, slow)
    expect(await countPending(mac)).toBe(1)
    await run(mac, 7)
    await run(phone, 8)
    expect(await routineName(phone)).toBe('Segunda')
  })

  it('si se pierde la respuesta del servidor, repetir no duplica ni choca', async () => {
    await train(phone, CURL, 4)
    const lost: Remote = {
      ...remote,
      async push(id, changes) {
        await remote.push(id, changes)
        throw new RemoteError('network', 'se cortó')
      },
    }
    await expect(run(phone, 4, lost)).rejects.toThrow('se cortó')
    expect(await countPending(phone)).toBeGreaterThan(0)
    await run(phone, 5)
    await run(mac, 6)
    await expectSame(phone, mac)
  })

  it('si la app se cierra después de guardar lo bajado, se recupera sola', async () => {
    await train(phone, CURL, 4)
    await run(phone, 4)
    const before = await mac.state.versions.toArray()
    const meta = await getMeta(mac.state)
    await run(mac, 5)
    await mac.state.versions.clear()
    await mac.state.versions.bulkPut(before)
    await mac.state.meta.put(meta)
    await run(mac, 6)
    await expectSame(phone, mac)
  })

  it('informa una fila rechazada y sube el resto', async () => {
    await phone.db.gyms.add({ ...newRow(at(4)), name: null as unknown as string })
    await rename(phone, 'Igual llega', 4)
    const result = await run(phone, 4)
    expect(result).toMatchObject({ status: 'done', rejected: [expect.stringContaining('gyms')] })
    expect(await countPending(phone)).toBe(1)
    await run(mac, 5)
    expect(await routineName(mac)).toBe('Igual llega')
  })

  it('sube y baja miles de filas en lotes', async () => {
    const rows = Array.from({ length: 2300 }, (_, i) => ({ ...newRow(at(4), `peso-${i}`), date: '2026-12-21', weightKg: 70 }))
    await phone.db.bodyWeights.bulkAdd(rows)
    const sizes: number[] = []
    const spy: Remote = { ...remote, push: (id, changes) => (sizes.push(changes.length), remote.push(id, changes)) }
    await run(phone, 5, spy)
    expect(sizes.length).toBeGreaterThan(10)
    expect(Math.max(...sizes)).toBeLessThanOrEqual(200)
    await run(mac, 6)
    expect(await mac.db.bodyWeights.count()).toBe(2300)
    await expectSame(phone, mac)
  })
})

describe('cierre automático en un dispositivo desactualizado', () => {
  let phone: Device
  let mac: Device

  /** La Mac vio empezar el entrenamiento y quedó abierta mientras seguía en el iPhone. */
  beforeEach(async () => {
    phone = await install()
    mac = await install()
  })

  it('no acorta un entrenamiento que siguió en el iPhone', async () => {
    await train(phone, HACK, 0)
    await run(phone, 0)
    await run(mac, 0)
    await train(phone, CURL, 1)
    await finishSession(phone.db, at(1.5))
    await run(phone, 1.5)

    await closeStaleSession(mac.db, at(5))
    await run(mac, 5)
    await run(phone, 6)
    expect(await phone.db.sessions.toArray()).toMatchObject([{ finishedAt: at(1.5).toISOString() }])
    await expectSame(phone, mac)
  })

  it('no descarta un entrenamiento cuyas series todavía no conocía', async () => {
    await changeSets(phone.db, HACK, (sets) => sets, at(0))
    await run(phone, 0)
    await run(mac, 0)
    await train(phone, HACK, 1)
    await finishSession(phone.db, at(1.5))

    // La Mac lo descarta y lo sube antes de que el iPhone recupere la señal.
    await closeStaleSession(mac.db, at(5))
    expect(await getOpenSession(mac.db)).toBeUndefined()
    await run(mac, 5)
    await run(phone, 6)
    await run(mac, 7)
    expect(await mac.db.sessions.filter(alive).count()).toBe(1)
    await expectSame(phone, mac)
  })
})

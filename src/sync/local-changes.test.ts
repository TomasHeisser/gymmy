import 'fake-indexeddb/auto'
import { expect, it, vi } from 'vitest'
import { GymmyDb, newRow } from '../db/schema'
import { onLocalChange } from './local-changes'
import { getMeta, SyncDb } from './state'

it('avisa los cambios de la app y no los del estado de la sincronización', async () => {
  const db = new GymmyDb('gymmy')
  const state = new SyncDb('gymmy-sync')
  await db.open() // Al abrir la base, Dexie avisa una vez por todas las tablas.
  const notify = vi.fn()
  onLocalChange(db, notify)
  await state.meta.put(await getMeta(state))
  await db.gyms.toArray()
  expect(notify).not.toHaveBeenCalled()
  await db.transaction('rw', db.gyms, () => db.gyms.add({ ...newRow(new Date()), name: 'x' }))
  await vi.waitFor(() => expect(notify).toHaveBeenCalled())
})

import Dexie from 'dexie'

/** Avisa cada escritura confirmada en `db`, venga de la pantalla o pestaña que venga. */
export function onLocalChange(db: Dexie, notify: () => void): void {
  Dexie.on('storagemutated', (parts) => {
    if (Object.keys(parts).some((part) => part.startsWith(`idb://${db.name}/`))) notify()
  })
}

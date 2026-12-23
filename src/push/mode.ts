import { useSyncExternalStore } from 'react'

export type AlertMode = 'off' | 'silent' | 'sound'

// En localStorage y no en la base: es de cada dispositivo, no se sincroniza ni va al backup.
const KEY = 'gymmy-aviso'
const listeners = new Set<() => void>()

export function getMode(): AlertMode {
  const saved = localStorage.getItem(KEY)
  return saved === 'silent' || saved === 'sound' ? saved : 'off'
}

export function setMode(mode: AlertMode): void {
  localStorage.setItem(KEY, mode)
  listeners.forEach((notify) => notify())
}

// Temporal: para comprobar que el aviso sin internet alcanza por sí solo (ADR 0010).
const NO_CLOUD_KEY = 'gymmy-aviso-sin-nube'

/** Avisa solo este dispositivo, aunque haya internet. */
export const isCloudOff = () => localStorage.getItem(NO_CLOUD_KEY) === 'true'

export function setCloudOff(off: boolean): void {
  localStorage.setItem(NO_CLOUD_KEY, String(off))
  listeners.forEach((notify) => notify())
}

function subscribe(notify: () => void) {
  listeners.add(notify)
  return () => listeners.delete(notify)
}

export const useAlertMode = () => useSyncExternalStore(subscribe, getMode)
export const useCloudOff = () => useSyncExternalStore(subscribe, isCloudOff)

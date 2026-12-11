import { useSyncExternalStore } from 'react'
import { deviceKindOf, type DeviceAction, type DeviceState } from '../core/devices'
import type { Fixture } from '../core/model'
import { allProviders, getProvider } from '../infra/devices'

/**
 * Brücke zwischen Oberfläche und Geräte-Anbietern. Komponenten lesen Zustände und senden Befehle
 * nur über diese Funktionen, nie direkt an ein Gerät.
 */

const subscribe = (fn: () => void) => {
  const offs = allProviders().map((p) => p.subscribe(fn))
  return () => offs.forEach((off) => off())
}
const snapshot = () => allProviders().reduce((n, p) => n + p.version, 0)

/** Zählt bei jeder Geräteänderung hoch. Wer ihn liest, wird bei Änderungen neu gezeichnet. */
export const useDeviceVersion = () => useSyncExternalStore(subscribe, snapshot, snapshot)

export function deviceState(f: Fixture): DeviceState | undefined {
  if (!f.device) return undefined
  return getProvider(f.device.provider)?.get(f.device.ref, deviceKindOf(f))
}

export function control(f: Fixture, action: DeviceAction): void {
  if (!f.device) return
  void getProvider(f.device.provider)?.send(f.device.ref, deviceKindOf(f), action)
}

export const providerLabel = (f: Fixture) => (f.device ? (getProvider(f.device.provider)?.label ?? 'Nicht verfügbar') : 'Kein Gerät')

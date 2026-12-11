import { useSyncExternalStore } from 'react'
import { deviceKindOf, type Controllable, type DeviceAction, type DeviceState } from '../core/devices'
import type { Home } from '../core/model'
import { SAMPLE_DEVICE_STATES } from '../core/sample'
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

export function deviceState(f: Controllable): DeviceState | undefined {
  if (!f.device) return undefined
  return getProvider(f.device.provider)?.get(f.device.ref, deviceKindOf(f))
}

export function control(f: Controllable, action: DeviceAction): void {
  if (!f.device) return
  void getProvider(f.device.provider)?.send(f.device.ref, deviceKindOf(f), action)
}

export const providerLabel = (f: Controllable) => (f.device ? (getProvider(f.device.provider)?.label ?? 'Nicht verfügbar') : 'Kein Gerät')

/** Demo-Geräte der Beispielwohnung vorbelegen (Licht an, Rollläden teils zu), solange sie noch nie geschaltet wurden */
export function seedDemoDevices(home: Home): void {
  for (const floor of home.floors)
    for (const f of floor.fixtures) {
      const preset = SAMPLE_DEVICE_STATES[f.name]
      if (!preset || !f.device || deviceKindOf(f) !== preset.kind) continue
      getProvider(f.device.provider)?.seed?.(f.device.ref, preset)
    }
}

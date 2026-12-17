import { useSyncExternalStore } from 'react'
import { clampTemp, deviceKindOf, isActive, isClimate, switchAction, type Controllable, type DeviceAction, type DeviceKind, type DeviceState } from '../core/devices'
import { devicesOfKind } from '../core/hub'
import { setVacation, type Command } from '../core/commands'
import { sceneSteps, type SceneId } from '../core/scenes'
import { PREHEAT_TEMP, vacationStartSteps } from '../core/vacation'
import type { Home } from '../core/model'
import { SAMPLE_DEVICE_STATES } from '../core/sample'
import { allProviders, getProvider, onProvidersChange, providersVersion } from '../infra/devices'
import { playClick } from './sound'

/**
 * Brücke zwischen Oberfläche und Geräte-Anbietern. Komponenten lesen Zustände und senden Befehle
 * nur über diese Funktionen, nie direkt an ein Gerät.
 */

const subscribe = (fn: () => void) => {
  let offs = allProviders().map((p) => p.subscribe(fn))
  // Kommt ein Anbieter dazu (Home Assistant verbunden) oder fällt weg, neu abonnieren
  const offRegistry = onProvidersChange(() => {
    offs.forEach((off) => off())
    offs = allProviders().map((p) => p.subscribe(fn))
    fn()
  })
  return () => {
    offRegistry()
    offs.forEach((off) => off())
  }
}
const snapshot = () => allProviders().reduce((n, p) => n + p.version, providersVersion() * 1_000_000)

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

/** Antippen eines Geräts: umschalten, mit Klick wie beim echten Schalter */
export function press(f: Controllable): void {
  const before = deviceState(f)
  if (!before) return
  control(f, { type: 'toggle' })
  playClick(before.kind === 'cover' ? 'on' : isActive(before) ? 'off' : 'on')
}

/** Sammelschaltung für die Hauszentrale, z. B. alle Lichter aus oder alle Rollläden runter */
export function switchAll(home: Home, kinds: readonly DeviceKind[], to: 'on' | 'off'): number {
  const list = devicesOfKind(home, kinds)
  for (const d of list) control(d.item, switchAction(d.kind, to))
  if (list.length) playClick('soft')
  return list.length
}

/** Raumklima: Solltemperatur für alle Heizkörper und Klimaanlagen eines Raums auf einmal setzen (schaltet sie ein) */
export function setTemperatureAll(items: readonly Controllable[], value: number): void {
  for (const f of items) {
    const s = deviceState(f)
    if (isClimate(s)) control(f, { type: 'set_temperature', value: clampTemp(s.kind, value) })
  }
}

/** Raumklima: alle Heizkörper und Klimaanlagen eines Raums ein- oder ausschalten */
export function switchClimateAll(items: readonly Controllable[], to: 'on' | 'off'): void {
  for (const f of items) if (isClimate(deviceState(f))) control(f, { type: to === 'on' ? 'turn_on' : 'turn_off' })
  playClick(to === 'on' ? 'on' : 'off')
}

/** Szene ausführen, z. B. „Filmabend“. Gibt die Zahl der Befehle zurück. */
export function runScene(home: Home, id: SceneId): number {
  const steps = sceneSteps(home, id)
  for (const { item, action } of steps) control(item, action)
  if (steps.length) playClick('soft')
  return steps.length
}

/** Urlaubsmodus starten: als Befehl am Haus speichern und die Szene „Abwesend“ ausführen */
export function startVacation(home: Home, dispatch: (c: Command) => void, returnAt?: string): void {
  dispatch(setVacation({ active: true, returnAt }))
  for (const { item, action } of vacationStartSteps(home)) control(item, action)
  playClick('soft')
}

/** Urlaubsmodus beenden: Heizungen auf Wohlfühltemperatur, Lichter der Simulation aus */
export function endVacation(home: Home, dispatch: (c: Command) => void, stateOf: typeof deviceState): void {
  dispatch(setVacation({ active: false }))
  for (const d of devicesOfKind(home, ['heater'])) if (stateOf(d.item)) control(d.item, { type: 'set_temperature', value: PREHEAT_TEMP })
  playClick('soft')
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

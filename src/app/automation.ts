import { useEffect, useRef, useSyncExternalStore } from 'react'
import { actionSteps, allDevices, dueAutomations, sensorAutomations } from '../core/automations'
import { deviceKindOf, isSensor, switchAction, type Controllable } from '../core/devices'
import type { Home } from '../core/model'
import { windowRule } from '../core/rules'
import { vacationSteps } from '../core/vacation'
import { dueEntries } from '../core/schedule'
import { control, deviceState } from './devices'
import { tickEnergy } from './energy'
import { playClick } from './sound'

/**
 * Timer und Zeitpläne der Demo-Geräte. Sie laufen im Browser, solange die App offen ist.
 * Mit echten Geräten übernimmt das später die Zentrale (z. B. Home Assistant), damit es auch ohne App läuft.
 */

export interface DeviceTimer {
  /** Zeitpunkt in ms seit 1970 */
  due: number
  /** on = einschalten bzw. hochfahren, off = ausschalten bzw. runterfahren */
  to: 'on' | 'off'
  minutes: number
  item: Controllable
}

const timers = new Map<string, DeviceTimer>()
/** Zeitpunkt der letzten Prüfung, Grundlage für die Countdown-Anzeige */
let clock = Date.now()
const listeners = new Set<() => void>()
let version = 0
const changed = () => {
  version++
  listeners.forEach((l) => l())
}

const keyOf = (f: Controllable) => (f.device ? `${f.device.provider}:${f.device.ref}` : `none:${f.id}`)

export function startTimer(item: Controllable, minutes: number, to: 'on' | 'off', now = Date.now()): void {
  clock = now
  timers.set(keyOf(item), { due: now + minutes * 60_000, to, minutes, item })
  changed()
}

export function cancelTimer(item: Controllable): void {
  if (timers.delete(keyOf(item))) changed()
}

export const timerOf = (item: Controllable): DeviceTimer | undefined => timers.get(keyOf(item))

/** Fällige Timer ausführen. Gibt die Anzahl ausgelöster Timer zurück. */
export function runTimers(now = Date.now()): number {
  clock = now
  let n = 0
  for (const [k, t] of timers) {
    if (t.due > now) continue
    timers.delete(k)
    control(t.item, switchAction(deviceKindOf(t.item), t.to))
    n++
  }
  if (n) playClick('soft')
  // Countdown-Anzeigen sekündlich auffrischen
  if (n || timers.size) changed()
  return n
}

/** Zeitpläne aller Geräte des Hauses für die Spanne (from, to] ausführen */
export function runSchedules(home: Home, from: Date, to: Date): number {
  let n = 0
  for (const floor of home.floors)
    for (const item of [...floor.fixtures, ...floor.furniture]) {
      if (!item.device || !item.schedule?.length) continue
      for (const e of dueEntries(item.schedule, from, to)) {
        if (!deviceState(item)) continue
        control(item, switchAction(deviceKindOf(item), e.action))
        n++
      }
    }
  if (n) playClick('soft')
  return n
}

/** Von der Fensterregel ausgeschaltete Heizkörper und Klimaanlagen (Geräte-IDs) */
let pausedByWindow: ReadonlySet<string> = new Set()

/** Fenster offen: Heizung und Klimaanlage im Raum aus, nach dem Schließen wieder an */
export function runWindowRule(home: Home): number {
  const r = windowRule(home, deviceState, pausedByWindow)
  pausedByWindow = r.paused
  for (const f of r.pause) control(f, { type: 'turn_off' })
  for (const f of r.resume) control(f, { type: 'turn_on' })
  if (r.pause.length || r.resume.length) playClick('soft')
  return r.pause.length + r.resume.length
}

/** Letzter bekannter Zustand der Melder (aktiv?), um Änderungen zu erkennen */
let lastSensors = new Map<string, boolean>()

/** Automationen ausführen: fällige Zeit- und Sonnenregeln sowie Melder, die sich seit der letzten Prüfung geändert haben */
export function runAutomations(home: Home, from: Date, to: Date): number {
  const now = new Map<string, boolean>()
  for (const d of allDevices(home)) {
    const s = deviceState(d)
    if (isSensor(s)) now.set(d.id, s.active)
  }
  const changes = new Map<string, boolean>()
  // Beim ersten Durchlauf nur merken, nicht auslösen
  if (lastSensors.size) for (const [id, active] of now) if (lastSensors.has(id) && lastSensors.get(id) !== active) changes.set(id, active)
  lastSensors = now
  let n = 0
  for (const a of [...dueAutomations(home.automations, from, to), ...sensorAutomations(home.automations, changes)])
    for (const step of actionSteps(home, a.action)) {
      control(step.item, step.action)
      n++
    }
  if (n) playClick('soft')
  return n
}

/** Urlaubsmodus: Anwesenheitssimulation und Vorheizen */
export function runVacation(home: Home, now: Date): number {
  const steps = vacationSteps(home, now, deviceState)
  for (const s of steps) control(s.item, s.action)
  return steps.length
}

/** Hat die Fensterregel dieses Gerät gerade ausgeschaltet? */
export const pausedByOpenWindow = (item: Controllable): boolean => pausedByWindow.has(item.id)

const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
const snapshot = () => version

/** Timer eines Geräts mit Restzeit in ms, wird bei jeder Änderung und sekündlich während des Countdowns neu gelesen */
export function useTimer(item: Controllable): (DeviceTimer & { left: number }) | undefined {
  useSyncExternalStore(subscribe, snapshot, snapshot)
  const t = timerOf(item)
  return t && { ...t, left: t.due - clock }
}

/** Läuft einmal in der App: prüft jede Sekunde Timer und Zeitpläne des geöffneten Hauses */
export function useAutomation(home: Home | null): void {
  // Immer das aktuelle Haus lesen, ohne den Takt bei jeder Änderung neu zu starten
  const current = useRef(home)
  useEffect(() => {
    current.current = home
  }, [home])
  useEffect(() => {
    let last = new Date()
    const id = setInterval(() => {
      const now = new Date()
      runTimers(now.getTime())
      if (current.current) {
        runSchedules(current.current, last, now)
        runAutomations(current.current, last, now)
        runVacation(current.current, now)
        runWindowRule(current.current)
        tickEnergy(current.current, now)
      }
      last = now
    }, 1000)
    return () => clearInterval(id)
  }, [])
}

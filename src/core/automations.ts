import { actionLabel, deviceKindOf, isSensorKind, SENSOR_TEXT, switchAction, type Controllable, type DeviceKind } from './devices'
import { devicesOfKind } from './hub'
import type { Automation, AutomationAction, AutomationTrigger, Home } from './model'
import { describeDays } from './schedule'
import { SCENES, sceneSteps, type SceneStep } from './scenes'

/**
 * Automationen: „Wenn …, dann …“-Regeln des Hauses. Reine Logik ohne Uhr und ohne Geräte:
 * Wer prüft, gibt die Zeitspanne seit der letzten Prüfung bzw. die Melder-Änderungen mit.
 */

/** Standort für Sonnenauf- und -untergang: Mitte Deutschlands (genau genug für ganz Deutschland, ± 20 min) */
export const DEFAULT_LOCATION = { lat: 51.2, lon: 10.4 }

const RAD = Math.PI / 180

/**
 * Sonnenaufgang und -untergang am Kalendertag von day (Ortszeit), nach der NOAA-Näherung (± 2 min).
 * Gibt undefined zurück, wenn die Sonne an dem Tag nicht auf- oder untergeht (Polargebiete).
 */
/** Sonnendeklination (rad) und Zeitgleichung (min) für den Kalendertag, NOAA-Näherung */
export function solarDay(day: Date): { decl: number; eqTime: number; midnightUtc: number } {
  const midnightUtc = Date.UTC(day.getFullYear(), day.getMonth(), day.getDate())
  const n = Math.round((midnightUtc - Date.UTC(day.getFullYear(), 0, 1)) / 86_400_000) + 1
  const g = ((2 * Math.PI) / 365) * (n - 1)
  const eqTime = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g))
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g)
  return { decl, eqTime, midnightUtc }
}

export function sunTimes(day: Date, loc = DEFAULT_LOCATION): { sunrise: Date; sunset: Date } | undefined {
  const { decl, eqTime, midnightUtc } = solarDay(day)
  const lat = loc.lat * RAD
  const cosHa = Math.cos(90.833 * RAD) / (Math.cos(lat) * Math.cos(decl)) - Math.tan(lat) * Math.tan(decl)
  if (cosHa < -1 || cosHa > 1) return undefined
  const ha = Math.acos(cosHa) / RAD
  const at = (minutes: number) => new Date(midnightUtc + minutes * 60_000)
  return { sunrise: at(720 - 4 * (loc.lon + ha) - eqTime), sunset: at(720 - 4 * (loc.lon - ha) - eqTime) }
}

/** Zeitpunkt, an dem ein Zeit- oder Sonnen-Auslöser an diesem Kalendertag feuert (sonst undefined) */
export function triggerTime(t: AutomationTrigger, day: Date): Date | undefined {
  if (t.type === 'sensor' || !t.days.includes(day.getDay())) return undefined
  if (t.type === 'time') {
    const [h, min] = t.time.split(':').map(Number)
    return new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, min)
  }
  const sun = sunTimes(day)
  if (!sun) return undefined
  const base = t.event === 'sunrise' ? sun.sunrise : sun.sunset
  // Auf volle Minuten, damit die sekündliche Prüfung genau einmal trifft
  const at = new Date(base.getTime() + t.offset * 60_000)
  at.setSeconds(0, 0)
  return at
}

/** Längste Lücke, die nachgeholt wird (z. B. nach einem schlafenden Tab): eine Stunde */
const MAX_CATCH_UP_MS = 60 * 60 * 1000

/** Eingeschaltete Zeit- und Sonnen-Automationen, die in der Spanne (from, to] fällig sind, in zeitlicher Reihenfolge */
export function dueAutomations(list: readonly Automation[] | undefined, from: Date, to: Date): Automation[] {
  if (!list?.length || to <= from) return []
  const start = Math.max(from.getTime(), to.getTime() - MAX_CATCH_UP_MS)
  const hits: { at: number; a: Automation }[] = []
  for (const a of list) {
    if (!a.enabled || a.trigger.type === 'sensor') continue
    // Die Spanne berührt höchstens zwei Kalendertage
    for (const day of [new Date(start), to]) {
      const at = triggerTime(a.trigger, day)?.getTime()
      if (at !== undefined && at > start && at <= to.getTime() && !hits.some((h) => h.a === a && h.at === at)) hits.push({ at, a })
    }
  }
  return hits.sort((x, y) => x.at - y.at).map((h) => h.a)
}

/** Eingeschaltete Melder-Automationen, die zu den Änderungen passen (Melder-ID → jetzt aktiv?) */
export function sensorAutomations(list: readonly Automation[] | undefined, changes: ReadonlyMap<string, boolean>): Automation[] {
  if (!list?.length || !changes.size) return []
  return list.filter((a) => a.enabled && a.trigger.type === 'sensor' && changes.has(a.trigger.deviceId) && changes.get(a.trigger.deviceId) === (a.trigger.to === 'active'))
}

/** Alle Geräte (Schalter und Möbel mit Gerät) des Hauses */
export function allDevices(home: Home): Controllable[] {
  return home.floors.flatMap((f) => [...f.fixtures.filter((x) => x.device), ...f.furniture.filter((x) => x.device)])
}

const findDevice = (home: Home, id: string) => allDevices(home).find((d) => d.id === id)

/** Befehle einer Aktion für das Haus */
export function actionSteps(home: Home, action: AutomationAction): SceneStep[] {
  if (action.type === 'scene') return sceneSteps(home, action.scene)
  if (action.type === 'all') return devicesOfKind(home, [action.kind]).map((d) => ({ item: d.item, action: switchAction(d.kind, action.to) }))
  const item = findDevice(home, action.deviceId)
  if (!item || isSensorKind(deviceKindOf(item))) return []
  return [{ item, action: switchAction(deviceKindOf(item), action.to) }]
}

/** Geräteart im Plural für „Alle …“ */
export const KIND_PLURAL: Record<Exclude<DeviceKind, 'contact' | 'smoke' | 'motion'>, string> = {
  light: 'Lichter',
  cover: 'Rollläden',
  heater: 'Heizungen',
  ac: 'Klimaanlagen',
  outlet: 'Steckdosen',
  media: 'Fernseher',
}

const offsetText = (min: number) => (min === 0 ? '' : `${Math.abs(min)} min ${min < 0 ? 'vor' : 'nach'} `)

/** Lesbare Beschreibung, z. B. { when: „Täglich, 30 min nach Sonnenuntergang“, then: „Alle Rollläden runterfahren“ } */
export function describeAutomation(home: Home, a: Automation): { when: string; then: string } {
  const t = a.trigger
  let when: string
  if (t.type === 'time') when = `${describeDays(t.days)} um ${t.time}`
  else if (t.type === 'sun') when = `${describeDays(t.days)}, ${offsetText(t.offset)}${t.event === 'sunrise' ? 'Sonnenaufgang' : 'Sonnenuntergang'}`.replace(', S', ', bei S')
  else {
    const dev = findDevice(home, t.deviceId)
    const kind = dev ? deviceKindOf(dev) : undefined
    const text = kind && isSensorKind(kind) ? SENSOR_TEXT[kind][t.to === 'active' ? 1 : 0] : t.to === 'active' ? 'meldet' : 'ruhig'
    when = `${dev?.name ?? 'Entfernter Melder'}: ${text}`
  }
  const act = a.action
  let then: string
  if (act.type === 'scene') then = `Szene „${SCENES.find((s) => s.id === act.scene)?.label ?? act.scene}“`
  else if (act.type === 'all') then = `Alle ${KIND_PLURAL[act.kind]} ${actionLabel(act.kind, act.to).toLowerCase()}`
  else {
    const dev = findDevice(home, act.deviceId)
    then = dev ? `${dev.name} ${actionLabel(deviceKindOf(dev), act.to).toLowerCase()}` : 'Entferntes Gerät'
  }
  return { when, then }
}

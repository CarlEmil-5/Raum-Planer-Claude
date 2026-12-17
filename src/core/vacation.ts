import { isActive, type Controllable, type DeviceAction, type DeviceState } from './devices'
import { hubFloors } from './hub'
import type { Home } from './model'
import { sceneSteps, type SceneStep } from './scenes'

/**
 * Urlaubsmodus: Beim Einschalten geht alles aus, Rollläden runter, Heizung auf 17 °C (Szene „Abwesend“).
 * Abends schaltet die Anwesenheitssimulation einzelne Lichter in Wohnräumen zu wechselnden Zeiten an und aus,
 * damit das Haus bewohnt wirkt. Zwei Stunden vor der Rückkehr wird auf 21 °C vorgeheizt.
 */

export const PREHEAT_H = 2
export const PREHEAT_TEMP = 21
/** Simulation zwischen 18:00 und 23:30 */
const EVENING = { from: 18 * 60, to: 23 * 60 + 30 }

/** Kleiner, fester Zufall aus Text (gleiche Eingabe, gleiche Zahl 0 bis 1), damit der Plan je Tag und Licht stabil bleibt */
export function hash01(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return ((h >>> 0) % 10_000) / 10_000
}

/** Lichter, die die Simulation nutzt: alle Lichter außer Bad (dort fiele ein langes Licht eher auf) */
export function simulationLights(home: Home): Controllable[] {
  return hubFloors(home).flatMap((f) => f.rooms.filter((r) => r.id && !/bad|wc/i.test(r.name)).flatMap((r) => r.devices.filter((d) => d.kind === 'light').map((d) => d.item)))
}

/** Soll das Licht laut Simulation gerade an sein? Je Tag und Licht ein Zeitfenster von 30 bis 120 min im Abend. */
export function simulatedOn(item: Controllable, now: Date): boolean {
  const dayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}:${item.id}`
  // Nicht jedes Licht jeden Abend
  if (hash01(dayKey + ':use') < 0.35) return false
  const length = 30 + Math.round(hash01(dayKey + ':len') * 90)
  const start = EVENING.from + Math.round(hash01(dayKey + ':start') * (EVENING.to - EVENING.from - length))
  const minute = now.getHours() * 60 + now.getMinutes()
  return minute >= start && minute < start + length
}

/** Befehle beim Einschalten des Urlaubsmodus */
export const vacationStartSteps = (home: Home): SceneStep[] => sceneSteps(home, 'away')

/** Befehle für den aktuellen Moment: Simulation abgleichen und vor der Rückkehr vorheizen. Nur Abweichungen. */
export function vacationSteps(home: Home, now: Date, stateOf: (f: Controllable) => DeviceState | undefined): SceneStep[] {
  const v = home.vacation
  if (!v?.active) return []
  const steps: SceneStep[] = []
  for (const item of simulationLights(home)) {
    const s = stateOf(item)
    const want = simulatedOn(item, now)
    if (s && isActive(s) !== want) steps.push({ item, action: want ? { type: 'set_brightness', value: 70 } : { type: 'turn_off' } })
  }
  const back = v.returnAt ? new Date(v.returnAt).getTime() : NaN
  if (Number.isFinite(back) && now.getTime() >= back - PREHEAT_H * 3_600_000) {
    for (const f of hubFloors(home))
      for (const r of f.rooms)
        for (const d of r.devices) {
          const s = stateOf(d.item)
          const heat: DeviceAction = { type: 'set_temperature', value: PREHEAT_TEMP }
          if (s?.kind === 'heater' && (!s.on || s.target !== PREHEAT_TEMP)) steps.push({ item: d.item, action: heat })
        }
  }
  return steps
}

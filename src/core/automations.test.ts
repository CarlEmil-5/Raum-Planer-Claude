import { describe, expect, it } from 'vitest'
import { actionSteps, describeAutomation, dueAutomations, sensorAutomations, sunTimes, triggerTime } from './automations'
import { addAutomation, apply, deleteAutomation, setVacation, updateAutomation } from './commands'
import { defaultState, deviceKindOf, type Controllable, type DeviceState } from './devices'
import { migrateHome } from './migrate'
import { createHome, SCHEMA_VERSION, type Automation } from './model'
import { createSampleHome } from './sample'
import { hash01, PREHEAT_TEMP, simulatedOn, simulationLights, vacationStartSteps, vacationSteps } from './vacation'

const ALL = [0, 1, 2, 3, 4, 5, 6]
const auto = (patch: Partial<Automation>): Automation => ({ id: 'a1', enabled: true, trigger: { type: 'time', time: '07:00', days: ALL }, action: { type: 'all', kind: 'light', to: 'off' }, ...patch })

describe('Automationen', () => {
  it('Sonnenauf- und -untergang in Deutschland sind plausibel', () => {
    const winter = sunTimes(new Date(2026, 11, 21))!
    const summer = sunTimes(new Date(2026, 5, 21))!
    const hours = (a: Date, b: Date) => (b.getTime() - a.getTime()) / 3_600_000
    expect(hours(winter.sunrise, winter.sunset)).toBeGreaterThan(7.5)
    expect(hours(winter.sunrise, winter.sunset)).toBeLessThan(8.5)
    expect(hours(summer.sunrise, summer.sunset)).toBeGreaterThan(16)
    expect(hours(summer.sunrise, summer.sunset)).toBeLessThan(17)
    // Mittag (Mitte zwischen Auf- und Untergang) gegen 12:20 Uhr MEZ
    const noonUtcMin = ((winter.sunrise.getTime() + winter.sunset.getTime()) / 2 - Date.UTC(2026, 11, 21)) / 60_000
    expect(noonUtcMin).toBeGreaterThan(11 * 60)
    expect(noonUtcMin).toBeLessThan(11 * 60 + 40)
  })

  it('Zeit-Auslöser feuert genau einmal in seiner Minute und nur an gewählten Tagen', () => {
    const a = auto({ trigger: { type: 'time', time: '07:00', days: [4] } })
    // 17.12.2026 ist ein Donnerstag
    expect(dueAutomations([a], new Date(2026, 11, 17, 6, 59, 59), new Date(2026, 11, 17, 7, 0, 0))).toEqual([a])
    expect(dueAutomations([a], new Date(2026, 11, 17, 7, 0, 0), new Date(2026, 11, 17, 7, 0, 1))).toEqual([])
    expect(dueAutomations([a], new Date(2026, 11, 18, 6, 59, 59), new Date(2026, 11, 18, 7, 0, 0))).toEqual([])
    expect(dueAutomations([{ ...a, enabled: false }], new Date(2026, 11, 17, 6, 59), new Date(2026, 11, 17, 7, 1))).toEqual([])
    // Nach langer Pause wird nichts nachgeholt, das älter als eine Stunde ist
    expect(dueAutomations([a], new Date(2026, 11, 17, 5, 0), new Date(2026, 11, 17, 9, 0))).toEqual([])
  })

  it('Sonnen-Auslöser mit Versatz', () => {
    const day = new Date(2026, 11, 17)
    const t = triggerTime({ type: 'sun', event: 'sunset', offset: 30, days: ALL }, day)!
    const sunset = sunTimes(day)!.sunset
    expect(Math.abs(t.getTime() - sunset.getTime() - 30 * 60_000)).toBeLessThan(60_000)
    expect(t.getSeconds()).toBe(0)
  })

  it('Melder-Auslöser passt zur Richtung', () => {
    const a = auto({ trigger: { type: 'sensor', deviceId: 'm1', to: 'active' } })
    expect(sensorAutomations([a], new Map([['m1', true]]))).toEqual([a])
    expect(sensorAutomations([a], new Map([['m1', false]]))).toEqual([])
    expect(sensorAutomations([a], new Map([['x', true]]))).toEqual([])
  })

  it('Beispielwohnung: Rollläden bei Sonnenuntergang, Flurlicht bei Bewegung', () => {
    const home = createSampleHome()
    expect(home.automations).toHaveLength(2)
    const [sunset, motion] = home.automations!
    expect(describeAutomation(home, sunset)).toEqual({ when: 'Täglich, bei Sonnenuntergang', then: 'Alle Rollläden runterfahren' })
    expect(describeAutomation(home, motion)).toEqual({ when: 'Bewegungsmelder Flur: Bewegung erkannt', then: 'Licht Flur einschalten' })
    // 11 Rollläden und die Poolabdeckung
    expect(actionSteps(home, sunset.action)).toHaveLength(12)
    const [step] = actionSteps(home, motion.action)
    expect(step.action).toEqual({ type: 'turn_on' })
    expect(describeAutomation(home, auto({ trigger: { type: 'sun', event: 'sunrise', offset: -15, days: [1, 2, 3, 4, 5] }, action: { type: 'scene', scene: 'morning' } }))).toEqual({
      when: 'Mo bis Fr, 15 min vor Sonnenaufgang',
      then: 'Szene „Guten Morgen“',
    })
  })

  it('Befehle zum Anlegen, Ändern und Löschen; Schema 8', () => {
    let h = createHome('Test')
    h = apply(h, addAutomation({ trigger: { type: 'time', time: '08:00', days: ALL }, action: { type: 'scene', scene: 'night' }, enabled: true }, 'x'))
    expect(h.automations).toHaveLength(1)
    h = apply(h, updateAutomation('x', { enabled: false }))
    expect(h.automations![0].enabled).toBe(false)
    expect(apply(h, updateAutomation('fehlt', { enabled: true }))).toBe(h)
    h = apply(h, deleteAutomation('x'))
    expect(h.automations).toEqual([])
    expect(SCHEMA_VERSION).toBeGreaterThanOrEqual(8)
    expect(migrateHome({ ...createHome('Alt'), schemaVersion: 7 }).schemaVersion).toBe(SCHEMA_VERSION)
  })
})

describe('Urlaubsmodus', () => {
  const world = () => {
    const states = new Map<string, DeviceState>()
    return (f: Controllable) => {
      if (!states.has(f.id)) states.set(f.id, defaultState(deviceKindOf(f)))
      return states.get(f.id)
    }
  }

  it('Simulation: stabil je Tag, nur abends, ohne Bad', () => {
    const home = createSampleHome()
    const lights = simulationLights(home)
    expect(lights.length).toBeGreaterThan(3)
    expect(lights.some((l) => l.name.includes('Bad'))).toBe(false)
    expect(hash01('a')).toBe(hash01('a'))
    for (const l of lights) {
      expect(simulatedOn(l, new Date(2026, 11, 17, 12, 0))).toBe(false)
      expect(simulatedOn(l, new Date(2026, 11, 17, 23, 45))).toBe(false)
    }
    // Über eine Woche brennt abends mindestens einmal ein Licht
    let any = false
    for (let d = 10; d < 17; d++) for (let m = 18 * 60; m < 23 * 60 + 30; m += 10) for (const l of lights) any ||= simulatedOn(l, new Date(2026, 11, d, 0, m))
    expect(any).toBe(true)
  })

  it('heizt zwei Stunden vor der Rückkehr vor, vorher nicht', () => {
    const base = createSampleHome()
    const home = apply(base, setVacation({ active: true, returnAt: new Date(2026, 11, 20, 18, 0).toISOString() }))
    const stateOf = world()
    const heats = (d: Date) => vacationSteps(home, d, stateOf).filter((s) => s.action.type === 'set_temperature')
    expect(heats(new Date(2026, 11, 20, 15, 59))).toEqual([])
    const h = heats(new Date(2026, 11, 20, 16, 0))
    // Sechs Heizkörper unten, einer im Gästezimmer
    expect(h.length).toBe(7)
    expect(h[0].action).toEqual({ type: 'set_temperature', value: PREHEAT_TEMP })
    expect(vacationSteps(base, new Date(2026, 11, 20, 16, 0), stateOf)).toEqual([])
    expect(vacationStartSteps(home).length).toBeGreaterThan(10)
  })
})

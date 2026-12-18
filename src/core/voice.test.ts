import { describe, expect, it } from 'vitest'
import { formatKwh, formatWatts, housePower, powerOf } from './energy'
import { createSampleHome } from './sample'
import { parseVoiceCommand } from './voice'
import { defaultState, deviceKindOf, type Controllable } from './devices'

const home = createSampleHome()
const names = (r: ReturnType<typeof parseVoiceCommand>) => r.steps.map((s) => s.item.name)

describe('Sprachbefehle', () => {
  it('Licht in einem Raum, auch mit Synonym', () => {
    const r = parseVoiceCommand('Licht im Wohnzimmer an', home)
    expect(r.understood).toBe(true)
    expect(names(r)).toEqual(['Licht Wohnen & Essen'])
    expect(r.steps[0].action).toEqual({ type: 'turn_on' })
    expect(parseVoiceCommand('Mach das Licht in der Küche aus', home).steps[0].action).toEqual({ type: 'turn_off' })
  })

  it('Temperatur für einen Raum', () => {
    const r = parseVoiceCommand('Bad auf 23 Grad', home)
    expect(names(r)).toEqual(['Heizung Bad'])
    expect(r.steps[0].action).toEqual({ type: 'set_temperature', value: 23 })
    expect(parseVoiceCommand('Schlafzimmer auf 19,5 Grad', home).steps.every((s) => s.action.type === 'set_temperature' && s.action.value === 19.5)).toBe(true)
  })

  it('alle Rollläden runter, Rollladen im Schlafzimmer hoch', () => {
    const r = parseVoiceCommand('Alle Rollläden runter', home)
    // 11 Rollläden und die Poolabdeckung
    expect(r.steps).toHaveLength(12)
    expect(r.steps.every((s) => s.action.type === 'close')).toBe(true)
    const bed = parseVoiceCommand('Rollladen im Schlafzimmer hoch', home)
    expect(bed.steps).toHaveLength(1)
    expect(bed.steps[0].action).toEqual({ type: 'open' })
  })

  it('dimmen, Fernseher und Szenen', () => {
    expect(parseVoiceCommand('Wohnzimmer Licht auf 30 Prozent', home).steps[0].action).toEqual({ type: 'set_brightness', value: 30 })
    expect(parseVoiceCommand('Fernseher an', home).steps[0].action).toEqual({ type: 'turn_on' })
    const movie = parseVoiceCommand('Filmabend', home)
    expect(movie.reply).toBe('Szene „Filmabend“')
    expect(movie.steps.length).toBeGreaterThan(3)
    expect(parseVoiceCommand('Gute Nacht', home).understood).toBe(true)
  })

  it('fragt nach, wenn etwas fehlt oder unklar ist', () => {
    expect(parseVoiceCommand('Wie ist das Wetter', home).understood).toBe(false)
    const r = parseVoiceCommand('Licht an', home)
    expect(r.understood).toBe(false)
    expect(r.reply).toMatch(/Welcher Raum/)
    expect(parseVoiceCommand('', home).understood).toBe(false)
  })
})

describe('Energieanzeige', () => {
  it('schätzt Leistung je Gerät', () => {
    expect(powerOf({ kind: 'light', on: true, brightness: 50 })).toBe(6)
    expect(powerOf({ kind: 'light', on: false, brightness: 50 })).toBe(0.5)
    expect(powerOf({ kind: 'cover', position: 50, target: 0 })).toBe(120)
    expect(powerOf({ kind: 'heater', on: true, target: 22, current: 19 })).toBe(800)
    expect(powerOf({ kind: 'heater', on: true, target: 22, current: 22 })).toBe(150)
    expect(powerOf({ kind: 'contact', active: true, since: 1 })).toBe(0)
  })

  it('summiert je Raum und formatiert', () => {
    const stateOf = (f: Controllable) => defaultState(deviceKindOf(f))
    const p = housePower(home, stateOf)
    expect(p.rooms.length).toBeGreaterThan(4)
    expect(p.total).toBeCloseTo(p.rooms.reduce((n, r) => n + r.watts, 0))
    expect(formatWatts(240)).toBe('240 W')
    expect(formatWatts(1250)).toBe('1,3 kW')
    expect(formatKwh(350)).toBe('0,35 kWh')
  })
})

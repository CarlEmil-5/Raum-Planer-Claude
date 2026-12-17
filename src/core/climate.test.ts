import { describe, expect, it } from 'vitest'
import { actionLabel, AMBIENT, clampTemp, defaultState, deviceKindOf, describeState, formatTemp, isActive, reduceDevice, stepClimate, summarizeClimate, switchAction, tapOpensOptions, timerTarget, type ClimateState } from './devices'
import { switchOnWall } from './fixtures'
import { devicesOfKind, hubFloors } from './hub'
import { migrateHome } from './migrate'
import { createHome, Home, SCHEMA_VERSION } from './model'
import { createSampleHome, SAMPLE_DEVICE_STATES } from './sample'

const heater = (patch: Partial<ClimateState> = {}): ClimateState => ({ kind: 'heater', on: true, target: 21, current: 19, ...patch })

describe('Heizung und Klimaanlage', () => {
  it('stellt die Solltemperatur in halben Grad im erlaubten Bereich ein und schaltet dabei ein', () => {
    const off = defaultState('heater') as ClimateState
    expect(off).toEqual({ kind: 'heater', on: false, target: 21, current: AMBIENT.heater })
    expect(reduceDevice(off, { type: 'set_temperature', value: 22.3 })).toEqual({ ...off, on: true, target: 22.5 })
    expect(reduceDevice(off, { type: 'set_temperature', value: 99 })).toMatchObject({ target: 28 })
    expect(reduceDevice(off, { type: 'set_temperature', value: 0 })).toMatchObject({ target: 7 })
    expect(clampTemp('ac', 10)).toBe(16)
    // Ausschalten behält die Solltemperatur
    const on = heater({ target: 23 })
    expect(reduceDevice(on, { type: 'toggle' })).toEqual({ ...on, on: false })
    expect(reduceDevice(on, { type: 'set_temperature', value: 23 })).toBe(on)
    expect(reduceDevice(on, { type: 'set_brightness', value: 40 })).toBe(on)
  })

  it('Heizung heizt nur, Klimaanlage kühlt nur, aus pendelt sich auf die Umgebung ein', () => {
    let h = heater({ current: 19, target: 21 })
    for (let i = 0; i < 100; i++) h = stepClimate(h, 0.5)
    expect(h.current).toBe(21)
    expect(stepClimate(h, 1)).toBe(h)
    // Unter der Umgebung kann die Heizung nicht kühlen
    let cold = heater({ current: 20, target: 12 })
    for (let i = 0; i < 100; i++) cold = stepClimate(cold, 1)
    expect(cold.current).toBe(AMBIENT.heater)
    let ac: ClimateState = { kind: 'ac', on: true, target: 22, current: 27 }
    ac = stepClimate(ac, 10)
    expect(ac.current).toBeCloseTo(26)
    let acOff: ClimateState = { kind: 'ac', on: false, target: 22, current: 23 }
    for (let i = 0; i < 100; i++) acOff = stepClimate(acOff, 1)
    expect(acOff.current).toBe(AMBIENT.ac)
  })

  it('beschreibt den Zustand und passt Timer, Zeitplan und Sammelschaltung an', () => {
    expect(formatTemp(21.5)).toBe('21,5 °C')
    expect(describeState(heater())).toBe('Heizt auf 21,0 °C · ist 19,0 °C')
    expect(describeState(heater({ current: 21 }))).toBe('Hält 21,0 °C · ist 21,0 °C')
    expect(describeState({ kind: 'ac', on: true, target: 22, current: 25 })).toBe('Kühlt auf 22,0 °C · ist 25,0 °C')
    expect(describeState(heater({ on: false }))).toBe('Aus · 19,0 °C')
    expect(isActive(heater())).toBe(true)
    expect(timerTarget(heater())).toBe('off')
    expect(switchAction('heater', 'on')).toEqual({ type: 'turn_on' })
    expect(actionLabel('ac', 'off')).toBe('Ausschalten')
  })

  it('fasst das Raumklima zusammen', () => {
    expect(summarizeClimate([undefined, { kind: 'light', on: true, brightness: 50 }])).toBeUndefined()
    const sum = summarizeClimate([heater({ on: false, target: 18, current: 18 }), heater({ target: 22, current: 20 }), { kind: 'ac', on: false, target: 24, current: 22 }])!
    expect(sum).toEqual({ current: 20, target: 22, on: true, heating: true, cooling: false })
  })

  it('setzt Heizkörper und Klimaanlage auf die Wand, mit eigenem Demo-Gerät, und öffnet beim Tippen den Regler', () => {
    const home = createSampleHome()
    const floor = home.floors[0]
    const wall = floor.walls.find((w) => w.a.x === 0 && w.a.y === 0 && w.b.x === 6)!
    const h = switchOnWall(floor, 'heater', wall, 3, { x: 3, y: 0.3 }, 'h1234567x')
    expect(h).toMatchObject({ kind: 'heater', mountHeight: 0.45, device: { provider: 'demo', ref: 'climate.h1234567' } })
    expect(h.name).toBe('Heizung Wohnen & Essen 3')
    const ac = switchOnWall(floor, 'ac', { ...wall, height: 2.3 }, 3, { x: 3, y: 0.3 }, 'a1')
    expect(ac.mountHeight).toBeCloseTo(2.05)
    expect(deviceKindOf(h)).toBe('heater')
    expect(deviceKindOf(ac)).toBe('ac')
    expect(tapOpensOptions(h)).toBe(true)
    expect(tapOpensOptions(floor.fixtures.find((f) => f.kind === 'switch')!)).toBe(false)
  })

  it('Beispielwohnung hat Heizkörper in jedem Wohnraum und zwei Klimaanlagen', () => {
    const home = createSampleHome()
    expect(() => Home.parse(home)).not.toThrow()
    const rooms = hubFloors(home)[0].rooms
    for (const name of ['Wohnen & Essen', 'Küche', 'Schlafzimmer', 'Bad', 'Arbeitszimmer']) expect(rooms.find((r) => r.name === name)?.devices.some((d) => d.kind === 'heater')).toBe(true)
    expect(devicesOfKind(home, ['ac']).map((d) => d.item.name)).toEqual(['Klimaanlage Wohnen & Essen', 'Klimaanlage Schlafzimmer'])
    const names = new Set(home.floors[0].fixtures.map((f) => f.name))
    for (const n of Object.keys(SAMPLE_DEVICE_STATES)) expect(names.has(n)).toBe(true)
  })

  it('migriert Schema 5 auf 6', () => {
    expect(SCHEMA_VERSION).toBeGreaterThanOrEqual(6)
    expect(migrateHome({ ...createHome('Alt'), schemaVersion: 5 }).schemaVersion).toBe(SCHEMA_VERSION)
  })
})

describe('Beispielwohnung: Fernseher frei', () => {
  it('kein Vorhangschal hängt vor dem Fernseher', () => {
    const furn = createSampleHome().floors[0].furniture
    const tv = furn.find((f) => f.shape === 'tv-wall')!
    const span = (x: number, w: number) => [x - w / 2, x + w / 2]
    const [t0, t1] = span(tv.position.x, tv.size.w)
    for (const c of furn.filter((f) => f.shape === 'curtain' && f.rotation === 0 && Math.abs(f.position.y - tv.position.y) < 0.3)) {
      // Schals: je bis 45 cm breit an den Enden der Vorhangstange
      const pw = Math.min(0.45, c.size.w / 3)
      const [c0, c1] = span(c.position.x, c.size.w)
      for (const [a, b] of [[c0, c0 + pw], [c1 - pw, c1]]) expect(b <= t0 || a >= t1).toBe(true)
    }
  })
})

import { describe, expect, it } from 'vitest'
import { defaultState, describeState, deviceKindOf, isActive, MOTION_HOLD_S, reduceDevice, stepSensor, tapOpensOptions, type Controllable, type DeviceAction, type DeviceState, type SensorState } from './devices'
import { switchOnWall, windowsOfRoom } from './fixtures'
import { hubFloors } from './hub'
import { migrateHome } from './migrate'
import { createHome, SCHEMA_VERSION } from './model'
import { roomsWithOpenWindow, smokeAlarms, windowRule } from './rules'
import { createSampleHome } from './sample'
import { MOVIE_BRIGHTNESS, sceneActive, sceneSteps } from './scenes'

/** Kleine Gerätewelt für die Tests: Zustände in einer Map, Befehle über reduceDevice */
function world() {
  const states = new Map<string, DeviceState>()
  const stateOf = (f: Controllable) => {
    if (!f.device) return undefined
    const k = f.id
    if (!states.has(k)) states.set(k, defaultState(deviceKindOf(f)))
    return states.get(k)
  }
  const send = (f: Controllable, a: DeviceAction) => states.set(f.id, reduceDevice(stateOf(f)!, a, 1000))
  return { states, stateOf, send }
}

describe('Melder', () => {
  it('Fensterkontakt, Rauch- und Bewegungsmelder melden Ereignisse, die Demo simuliert sie per Antippen', () => {
    const c = defaultState('contact') as SensorState
    expect(c).toEqual({ kind: 'contact', active: false, since: null })
    expect(describeState(c)).toBe('Fenster zu')
    const open = reduceDevice(c, { type: 'toggle' }, 5000)
    expect(open).toEqual({ kind: 'contact', active: true, since: 5000 })
    expect(describeState(open)).toBe('Fenster offen')
    expect(isActive(open)).toBe(true)
    expect(reduceDevice(open, { type: 'turn_on' }, 6000)).toBe(open)
    expect(reduceDevice(open, { type: 'set_brightness', value: 3 })).toBe(open)
    expect(describeState(reduceDevice(defaultState('smoke'), { type: 'turn_on' }))).toBe('Rauchalarm!')
  })

  it('Bewegungsmelder fällt nach der Haltezeit zurück, neue Bewegung verlängert sie', () => {
    const m = reduceDevice(defaultState('motion'), { type: 'turn_on' }, 0) as SensorState
    expect(stepSensor(m, (MOTION_HOLD_S - 1) * 1000)).toBe(m)
    const again = reduceDevice(m, { type: 'turn_on' }, 20_000) as SensorState
    expect(again.since).toBe(20_000)
    expect(stepSensor(again, (MOTION_HOLD_S + 1) * 1000).active).toBe(true)
    expect(stepSensor(again, 20_000 + MOTION_HOLD_S * 1000)).toEqual({ kind: 'motion', active: false, since: null })
  })

  it('Fensterkontakt wird dem nächsten Fenster im Raum zugeordnet und sitzt unter dem Sturz', () => {
    const home = createSampleHome()
    const floor = home.floors[0]
    const contacts = floor.fixtures.filter((f) => f.kind === 'contact')
    expect(contacts).toHaveLength(3)
    for (const c of contacts) {
      expect(c.targets).toHaveLength(1)
      expect(windowsOfRoom(floor, c.roomId!).map((o) => o.id)).toContain(c.targets![0])
      expect(c.device?.ref).toMatch(/^binary_sensor\./)
      expect(tapOpensOptions(c)).toBe(true)
    }
    const smoke = floor.fixtures.filter((f) => f.kind === 'smoke')
    expect(smoke.length).toBeGreaterThanOrEqual(3)
    for (const s of smoke) expect(s.mountHeight).toBeLessThanOrEqual(floor.walls.find((w) => w.id === s.wallId)!.height - 0.3)
  })

  it('Melder unter niedriger Decke rutschen mit nach unten', () => {
    const home = createSampleHome()
    const floor = home.floors[0]
    const low = { ...floor.walls[0], height: 2.2 }
    expect(switchOnWall(floor, 'smoke', low, 1, { x: 1, y: 1 }).mountHeight).toBeCloseTo(1.85)
  })

  it('migriert Schema 6 auf 7', () => {
    expect(SCHEMA_VERSION).toBeGreaterThanOrEqual(7)
    expect(migrateHome({ ...createHome('Alt'), schemaVersion: 6 }).schemaVersion).toBe(SCHEMA_VERSION)
  })
})

describe('Fensterregel', () => {
  it('Fenster offen: Heizung im Raum aus, nach dem Schließen wieder an; andere Räume bleiben', () => {
    const home = createSampleHome()
    const floor = home.floors[0]
    const w = world()
    const bed = floor.rooms.find((r) => r.name === 'Schlafzimmer')!
    const office = floor.rooms.find((r) => r.name === 'Arbeitszimmer')!
    const heaterBed = floor.fixtures.find((f) => f.kind === 'heater' && f.roomId === bed.id)!
    const heaterOffice = floor.fixtures.find((f) => f.kind === 'heater' && f.roomId === office.id)!
    const contactBed = floor.fixtures.find((f) => f.kind === 'contact' && f.roomId === bed.id)!
    w.send(heaterBed, { type: 'turn_on' })
    w.send(heaterOffice, { type: 'turn_on' })

    let r = windowRule(home, w.stateOf, new Set())
    expect(r.pause).toEqual([])

    w.send(contactBed, { type: 'toggle' })
    expect(roomsWithOpenWindow(home, w.stateOf)).toEqual(new Set([`${floor.id}:${bed.id}`]))
    r = windowRule(home, w.stateOf, r.paused)
    expect(r.pause.map((f) => f.id)).toEqual([heaterBed.id])
    for (const f of r.pause) w.send(f, { type: 'turn_off' })
    // Solange das Fenster offen ist, passiert nichts weiter
    r = windowRule(home, w.stateOf, r.paused)
    expect(r.pause).toEqual([])
    expect(r.resume).toEqual([])

    w.send(contactBed, { type: 'toggle' })
    r = windowRule(home, w.stateOf, r.paused)
    expect(r.resume.map((f) => f.id)).toEqual([heaterBed.id])
    expect(r.paused.size).toBe(0)
    expect((w.stateOf(heaterOffice) as { on: boolean }).on).toBe(true)
  })

  it('von Hand ausgeschaltete Heizung bleibt nach dem Schließen aus', () => {
    const home = createSampleHome()
    const floor = home.floors[0]
    const w = world()
    const bath = floor.rooms.find((r) => r.name === 'Bad')!
    const contact = floor.fixtures.find((f) => f.kind === 'contact' && f.roomId === bath.id)!
    w.send(contact, { type: 'toggle' })
    const r = windowRule(home, w.stateOf, new Set())
    expect(r.pause).toEqual([])
    w.send(contact, { type: 'toggle' })
    expect(windowRule(home, w.stateOf, r.paused).resume).toEqual([])
  })

  it('meldet Rauchalarm mit Raum', () => {
    const home = createSampleHome()
    const w = world()
    expect(smokeAlarms(home, w.stateOf)).toEqual([])
    const smoke = home.floors[0].fixtures.find((f) => f.kind === 'smoke')!
    w.send(smoke, { type: 'toggle' })
    const alarms = smokeAlarms(home, w.stateOf)
    expect(alarms).toHaveLength(1)
    expect(alarms[0].room).toBeTruthy()
  })
})

describe('Szenen', () => {
  it('Filmabend dimmt nur beim Fernseher, schaltet ihn ein und macht sonst das Licht aus', () => {
    const home = createSampleHome()
    const steps = sceneSteps(home, 'movie')
    // Räume mit Fernseher oder Leinwand: Wohnzimmer und Kino
    const rooms = hubFloors(home).flatMap((f) => f.rooms)
    // (der PC-Bildschirm im Arbeitszimmer zählt nicht als Fernseher und wird nicht eingeschaltet)
    const withTv = rooms.filter((r) => r.devices.some((d) => d.kind === 'media' && !('shape' in d.item && d.item.shape === 'monitor')))
    expect(steps.some((s) => 'shape' in s.item && s.item.shape === 'monitor')).toBe(false)
    expect(withTv.map((r) => r.name)).toEqual(['Wohnen & Essen', 'Kino'])
    const inLiving = new Set(withTv.flatMap((r) => r.devices.map((d) => d.item.id)))
    expect(steps.find((s) => 'kind' in s.item === false)?.action).toEqual({ type: 'turn_on' })
    for (const s of steps) {
      if (!('kind' in s.item) || s.item.kind !== 'switch') continue
      expect(s.action).toEqual(inLiving.has(s.item.id) ? { type: 'set_brightness', value: MOVIE_BRIGHTNESS } : { type: 'turn_off' })
    }
    // Melder werden nie geschaltet
    expect(steps.some((s) => 'kind' in s.item && ['contact', 'smoke', 'motion'].includes(s.item.kind))).toBe(false)
  })

  it('erkennt, ob eine Szene umgesetzt ist', () => {
    const home = createSampleHome()
    const w = world()
    expect(sceneActive(home, 'night', w.stateOf, (s, a) => reduceDevice(s, a, 1000))).toBe(false)
    for (const s of sceneSteps(home, 'night')) w.send(s.item, s.action)
    expect(sceneActive(home, 'night', w.stateOf, (s, a) => reduceDevice(s, a, 1000))).toBe(true)
    expect(sceneActive(home, 'morning', w.stateOf, (s, a) => reduceDevice(s, a, 1000))).toBe(false)
  })

  it('Guten Morgen öffnet alle Rollläden und stellt die Heizung auf 21 °C', () => {
    const steps = sceneSteps(createSampleHome(), 'morning')
    const covers = steps.filter((s) => s.action.type === 'open')
    expect(covers.length).toBe(12)
    expect(steps.filter((s) => s.action.type === 'set_temperature').every((s) => s.action.type === 'set_temperature' && s.action.value === 21)).toBe(true)
  })
})

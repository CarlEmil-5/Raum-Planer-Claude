import { describe, expect, it } from 'vitest'
import { addFixture, deleteElement, moveVertex, updateFixture } from './commands'
import { defaultState, describeState, isTvShape, reduceDevice, roomLighting, shutterClosure, stepCover, type CoverState, type DeviceState } from './devices'
import { fixturePose, switchOnWall, windowsOfRoom } from './fixtures'
import { exec, startHistory } from './history'
import { migrateHome } from './migrate'
import { createHome, Home, SCHEMA_VERSION, type Fixture } from './model'
import { createSampleHome } from './sample'

describe('Schalter im Plan', () => {
  const home = createSampleHome(new Date('2026-12-10T20:00:00Z'))
  const floor = home.floors[0]

  it('Beispielwohnung hat Licht- und Rollladenschalter mit Raum und Fenstern', () => {
    expect(() => Home.parse(home)).not.toThrow()
    const lights = floor.fixtures.filter((f) => f.kind === 'switch')
    const blinds = floor.fixtures.filter((f) => f.kind === 'blind')
    expect(lights).toHaveLength(6)
    expect(blinds).toHaveLength(3)
    // Jeder Lichtschalter gehört zu einem anderen Raum
    expect(new Set(lights.map((f) => f.roomId)).size).toBe(6)
    const living = floor.rooms.find((r) => r.name === 'Wohnen & Essen')!
    const livingBlind = blinds.find((f) => f.roomId === living.id)!
    expect(livingBlind.name).toBe('Rollladen Wohnen & Essen')
    // Wohnzimmer: zwei Fenster oben, eins links
    expect(livingBlind.targets).toHaveLength(3)
    expect(windowsOfRoom(floor, living.id)).toHaveLength(3)
  })

  it('setzt den Schalter auf die Raumseite der Wand und folgt der Wand', () => {
    const f = floor.id
    const fl = floor
    const wall = fl.walls.find((w) => Math.abs(w.a.x - 6) < 1e-9 && w.a.y === 3 && w.b.x === 6)!
    // Tipp knapp links der Wand (Wohnzimmerseite)
    const fx = switchOnWall(fl, 'switch', wall, 1.0, { x: 5.95, y: 4.0 }, 'sx')
    const pose = fixturePose(fl, fx)
    expect(pose.point.x).toBeCloseTo(6 - wall.thickness / 2)
    expect(pose.point.y).toBeCloseTo(4)
    expect(pose.normal.x).toBeCloseTo(-1)
    expect(fl.rooms.find((r) => r.id === fx.roomId)?.name).toBe('Wohnen & Essen')
    expect(fx.mountHeight).toBe(1.05)
    expect(fx.device?.provider).toBe('demo')
    // Wand verschieben: der Schalter wandert mit
    let h = exec(startHistory(home), addFixture(f, fx))
    h = exec(h, moveVertex(f, { x: 6, y: 3 }, { x: 6.5, y: 3 }))
    const moved = h.present.floors[0]
    const p2 = fixturePose(moved, moved.fixtures.find((x) => x.id === 'sx')!)
    expect(p2.point.x).toBeGreaterThan(6)
  })

  it('wählt die Seite mit Raum, wenn auf der Außenseite getippt wird', () => {
    const outer = floor.walls.find((w) => w.a.x === 0 && w.a.y === 0 && w.b.x === 6)!
    const fx = switchOnWall(floor, 'blind', outer, 1.0, { x: 1, y: -0.5 })
    expect(fx.roomId).toBe(floor.rooms.find((r) => r.name === 'Wohnen & Essen')!.id)
    expect(fixturePose(floor, fx).point.y).toBeGreaterThan(0)
  })

  it('ändert, ignoriert leere Änderungen und löscht Schalter mit ihrer Wand', () => {
    const fx = floor.fixtures[0]
    let h = startHistory(home)
    const same = exec(h, updateFixture(floor.id, fx.id, { name: fx.name }))
    expect(same).toBe(h)
    h = exec(h, updateFixture(floor.id, fx.id, { name: 'Deckenlicht', dimmable: false }))
    expect(h.present.floors[0].fixtures[0]).toMatchObject({ name: 'Deckenlicht', dimmable: false })
    h = exec(h, deleteElement(floor.id, 'wall', fx.wallId!))
    expect(h.present.floors[0].fixtures.find((x) => x.id === fx.id)).toBeUndefined()
  })

  it('migriert Häuser aus Schema 2', () => {
    const old = { ...createHome('Alt'), schemaVersion: 2 }
    expect(migrateHome(old).schemaVersion).toBe(SCHEMA_VERSION)
  })
})

describe('Gerätezustand', () => {
  it('schaltet und dimmt Licht', () => {
    let s = defaultState('light')
    expect(describeState(s)).toBe('Aus')
    s = reduceDevice(s, { type: 'toggle' })
    expect(describeState(s)).toBe('An · 80 %')
    s = reduceDevice(s, { type: 'set_brightness', value: 35.4 })
    expect(s).toMatchObject({ on: true, brightness: 35 })
    s = reduceDevice(s, { type: 'set_brightness', value: 0 })
    expect(s).toMatchObject({ on: false, brightness: 35 })
    // Rollladenbefehle ändern ein Licht nicht
    expect(reduceDevice(s, { type: 'open' })).toBe(s)
  })

  it('fährt Rollläden schrittweise und hält an', () => {
    let s = defaultState('cover') as CoverState
    expect(describeState(s)).toBe('Offen')
    s = reduceDevice(s, { type: 'close' }) as CoverState
    expect(s.target).toBe(0)
    s = stepCover(s, 1.5)
    expect(s.position).toBeCloseTo(75)
    expect(describeState(s)).toBe('Fährt runter · 75 % offen')
    s = reduceDevice(s, { type: 'stop' }) as CoverState
    expect(s).toEqual({ kind: 'cover', position: 75, target: null })
    s = reduceDevice(s, { type: 'set_position', value: 30 }) as CoverState
    s = stepCover(s, 100)
    expect(s).toEqual({ kind: 'cover', position: 30, target: null })
    // Umschalten: unter 50 % fährt er auf, während der Fahrt hält er an
    s = reduceDevice(s, { type: 'toggle' }) as CoverState
    expect(s.target).toBe(100)
    expect((reduceDevice(s, { type: 'toggle' }) as CoverState).target).toBeNull()
  })

  it('ermittelt Raumlicht und geschlossene Fenster aus den Schaltern', () => {
    const home = createSampleHome()
    const floor = home.floors[0]
    const states = new Map<string, DeviceState>()
    for (const f of floor.fixtures) {
      if (f.kind === 'switch') states.set(f.id, { kind: 'light', on: f.name.includes('Küche'), brightness: 60 })
      if (f.kind === 'blind') states.set(f.id, { kind: 'cover', position: 25, target: null })
    }
    const stateOf = (f: Fixture) => states.get(f.id)
    const light = roomLighting(floor, stateOf)
    expect([...light.values()]).toEqual([0.6])
    expect(light.get(floor.rooms.find((r) => r.name === 'Küche')!.id)).toBe(0.6)
    const shut = shutterClosure(floor, stateOf)
    expect(shut.size).toBe(5) // 3 Wohnzimmer, 1 Schlafzimmer, 1 Arbeitszimmer
    expect([...shut.values()].every((v) => v === 0.75)).toBe(true)
  })
})

describe('Fernseher', () => {
  it('schaltet ein und aus, ignoriert Licht- und Rollladenbefehle', () => {
    let s = defaultState('media')
    expect(describeState(s)).toBe('Aus')
    s = reduceDevice(s, { type: 'toggle' })
    expect(s).toEqual({ kind: 'media', on: true })
    expect(reduceDevice(s, { type: 'turn_on' })).toBe(s)
    expect(reduceDevice(s, { type: 'close' })).toBe(s)
    expect(reduceDevice(s, { type: 'turn_off' })).toEqual({ kind: 'media', on: false })
  })

  it('Beispielwohnung hat einen steuerbaren Fernseher im Wohnzimmer', () => {
    const tvs = createSampleHome().floors[0].furniture.filter((f) => isTvShape(f.shape))
    expect(tvs).toHaveLength(1)
    expect(tvs[0].device).toMatchObject({ provider: 'demo' })
    expect(tvs[0].device!.ref).toMatch(/^media_player\./)
  })

  it('migriert Häuser aus Schema 3', () => {
    expect(migrateHome({ ...createHome('Alt'), schemaVersion: 3 }).schemaVersion).toBe(SCHEMA_VERSION)
  })
})

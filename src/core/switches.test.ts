import { describe, expect, it } from 'vitest'
import { addFixture, deleteElement, moveVertex, updateFixture } from './commands'
import { actionLabel, defaultState, describeState, isActive, isTvShape, reduceDevice, roomLighting, shutterClosure, stepCover, switchAction, timerTarget, type CoverState, type DeviceState } from './devices'
import { describeDays, dueEntries, formatCountdown, newScheduleEntry } from './schedule'
import { devicesOfKind, hubFloors } from './hub'
import { fixturePose, switchOnWall, windowsOfRoom } from './fixtures'
import { exec, startHistory } from './history'
import { migrateHome } from './migrate'
import { createHome, Home, SCHEMA_VERSION, type Fixture } from './model'
import { createSampleHome, isOutdatedSample, refreshSample, SAMPLE_VERSION } from './sample'

describe('Schalter im Plan', () => {
  const home = createSampleHome(new Date('2026-12-10T20:00:00Z'))
  const floor = home.floors[0]

  it('Beispielwohnung hat Licht- und Rollladenschalter mit Raum und Fenstern', () => {
    expect(() => Home.parse(home)).not.toThrow()
    const lights = floor.fixtures.filter((f) => f.kind === 'switch')
    const blinds = floor.fixtures.filter((f) => f.kind === 'blind')
    // Sechs Räume der Wohnung, Diele, Garten, Pooldeck und Terrasse
    expect(lights).toHaveLength(10)
    // Jedes Fenster hat seinen eigenen Rollladenschalter
    const windows = floor.openings.filter((o) => o.kind === 'window')
    expect(blinds).toHaveLength(windows.length)
    expect(new Set(blinds.flatMap((b) => b.targets ?? []))).toEqual(new Set(windows.map((w) => w.id)))
    expect(blinds.every((b) => b.targets?.length === 1)).toBe(true)
    // Jeder Lichtschalter gehört zu einem anderen Raum
    expect(new Set(lights.map((f) => f.roomId)).size).toBe(10)
    const living = floor.rooms.find((r) => r.name === 'Wohnen & Essen')!
    // Wohnzimmer: zwei Fenster oben, eins links, je ein Schalter
    expect(windowsOfRoom(floor, living.id)).toHaveLength(3)
    expect(blinds.filter((f) => f.roomId === living.id).map((f) => f.name)).toEqual(['Rollladen Wohnen & Essen', 'Rollladen Wohnen & Essen 2', 'Rollladen Wohnen & Essen 3'])
  })

  it('Rollladenschalter steuert das Fenster, neben dem er hängt', () => {
    const top = floor.walls.find((w) => w.a.x === 0 && w.a.y === 0 && w.b.x === 6)!
    const near = (along: number) => floor.openings.find((o) => o.id === switchOnWall(floor, 'blind', top, along, { x: along, y: 0.3 }).targets![0])!
    expect(near(0.5).offset).toBeCloseTo(1.6)
    expect(near(5.5).offset).toBeCloseTo(4.4)
  })

  it('Beispielwohnung hat Steckdosen und ein Hauspanel im Flur', () => {
    const sockets = floor.fixtures.filter((f) => f.kind === 'socket')
    expect(sockets).toHaveLength(5)
    expect(sockets.every((s) => s.mountHeight === 0.3 && s.device?.ref.startsWith('switch.'))).toBe(true)
    const panels = floor.fixtures.filter((f) => f.kind === 'panel')
    expect(panels).toHaveLength(1)
    expect(panels[0].device).toBeUndefined()
    expect(floor.rooms.find((r) => r.id === panels[0].roomId)?.name).toBe('Flur')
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
    expect(shut.size).toBe(9) // alle Fenster im Erdgeschoss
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
    const tvs = createSampleHome().floors[0].furniture.filter((f) => isTvShape(f.shape) && f.shape !== 'monitor')
    expect(tvs).toHaveLength(1)
    expect(tvs[0].device).toMatchObject({ provider: 'demo' })
    expect(tvs[0].device!.ref).toMatch(/^media_player\./)
  })

  it('Bildschirm im Arbeitszimmer lässt sich ein- und ausschalten', () => {
    const pcs = createSampleHome().floors[0].furniture.filter((f) => f.shape === 'monitor')
    expect(pcs).toHaveLength(1)
    expect(pcs[0].device!.ref).toMatch(/^media_player\./)
  })

  it('migriert Häuser aus Schema 3', () => {
    expect(migrateHome({ ...createHome('Alt'), schemaVersion: 3 }).schemaVersion).toBe(SCHEMA_VERSION)
  })
})

describe('Steckdosen und Zeitpläne', () => {
  it('Steckdose schaltet an und aus', () => {
    let s = defaultState('outlet')
    expect(describeState(s)).toBe('Aus')
    s = reduceDevice(s, { type: 'toggle' })
    expect(s).toEqual({ kind: 'outlet', on: true })
    expect(isActive(s)).toBe(true)
    expect(reduceDevice(s, { type: 'set_brightness', value: 20 })).toBe(s)
  })

  it('Timer schaltet in die Gegenrichtung, Zeitplan-Aktionen passen zur Geräteart', () => {
    expect(timerTarget({ kind: 'light', on: true, brightness: 50 })).toBe('off')
    expect(timerTarget({ kind: 'outlet', on: false })).toBe('on')
    expect(timerTarget({ kind: 'cover', position: 100, target: null })).toBe('off')
    expect(timerTarget({ kind: 'cover', position: 100, target: 0 })).toBe('on')
    expect(switchAction('cover', 'on')).toEqual({ type: 'open' })
    expect(switchAction('light', 'off')).toEqual({ type: 'turn_off' })
    expect(actionLabel('cover', 'off')).toBe('Runterfahren')
  })

  it('findet fällige Schaltzeiten nur an den gewählten Tagen', () => {
    const e = { ...newScheduleEntry('on', '07:00'), days: [1, 2, 3, 4, 5] }
    // Montag, 14.12.2026, 06:59:30 bis 07:00:10 Ortszeit
    const mon = (h: number, m: number, s = 0) => new Date(2026, 11, 14, h, m, s)
    expect(dueEntries([e], mon(6, 59, 30), mon(7, 0, 10))).toEqual([e])
    expect(dueEntries([e], mon(7, 0, 10), mon(7, 0, 50))).toEqual([])
    // Samstag nicht
    expect(dueEntries([e], new Date(2026, 11, 19, 6, 59), new Date(2026, 11, 19, 7, 1))).toEqual([])
    // Ausgeschaltete Einträge nicht
    expect(dueEntries([{ ...e, enabled: false }], mon(6, 59), mon(7, 1))).toEqual([])
    // Lange Pause: höchstens die letzte Stunde wird nachgeholt
    expect(dueEntries([e], mon(1, 0), mon(9, 0))).toEqual([])
    expect(describeDays([1, 2, 3, 4, 5])).toBe('Mo bis Fr')
    expect(describeDays([0, 1, 2, 3, 4, 5, 6])).toBe('Täglich')
    expect(describeDays([1, 3])).toBe('Mo, Mi')
    expect(formatCountdown(65_000)).toBe('01:05')
    expect(formatCountdown(3_725_000)).toBe('1:02:05')
  })

  it('speichert Zeitpläne am Schalter und migriert Schema 4', () => {
    const home = createSampleHome()
    const fx = home.floors[0].fixtures[0]
    const entry = newScheduleEntry('off', '23:15')
    const h = exec(startHistory(home), updateFixture(home.floors[0].id, fx.id, { schedule: [entry] }))
    expect(() => Home.parse(h.present)).not.toThrow()
    expect(h.present.floors[0].fixtures[0].schedule).toEqual([entry])
    expect(migrateHome({ ...createHome('Alt'), schemaVersion: 4 }).schemaVersion).toBe(SCHEMA_VERSION)
  })

  it('erneuert eine alte Beispielwohnung und behält Kennung und Namen', () => {
    const old = { ...createSampleHome(), template: undefined }
    expect(isOutdatedSample(old)).toBe(true)
    expect(isOutdatedSample(createSampleHome())).toBe(false)
    expect(isOutdatedSample(createHome('Mein Zuhause'))).toBe(false)
    const fresh = refreshSample({ ...old, id: 'x1', revision: 7 })
    expect(fresh).toMatchObject({ id: 'x1', name: 'Beispielwohnung', revision: 8, template: { id: 'sample', version: SAMPLE_VERSION } })
    expect(isOutdatedSample(fresh)).toBe(false)
  })
})

describe('Hauszentrale', () => {
  it('listet alle Geräte nach Raum, ohne Hauspanel', () => {
    const home = createSampleHome()
    const floors = hubFloors(home)
    // Erdgeschoss, Obergeschoss und Dachterrasse
    expect(floors).toHaveLength(3)
    const living = floors[0].rooms.find((r) => r.name === 'Wohnen & Essen')!
    // Licht, 3 Rollläden, 2 Heizkörper, Klimaanlage, 2 Steckdosen, Fernseher
    expect(living.devices.map((d) => d.kind)).toEqual(['light', 'cover', 'cover', 'cover', 'heater', 'heater', 'ac', 'outlet', 'outlet', 'media', 'smoke'])
    const all = floors[0].rooms.flatMap((r) => r.devices)
    expect(all.some((d) => 'kind' in d.item && d.item.kind === 'panel')).toBe(false)
    // 10 im Erdgeschoss, 6 oben, 2 auf dem Dach
    expect(devicesOfKind(home, ['light'])).toHaveLength(18)
    // 9 Rollläden unten, 2 oben und die Poolabdeckung
    expect(devicesOfKind(home, ['cover'])).toHaveLength(12)
  })
})

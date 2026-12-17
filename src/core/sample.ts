import { CATALOG } from './catalog'
import { addAutomation, addFixture, addFurniture, addOpening, addRoom, addWall, apply, updateWall, type Command } from './commands'
import { switchOnWall, type SwitchKind } from './fixtures'
import { demoTv, isTvShape, type DeviceState } from './devices'
import { createHome, newId, type Home } from './model'

/** Stand der Vorlage. Erhöhen, wenn die Beispielwohnung neue Funktionen zeigt: gespeicherte Beispielwohnungen werden dann beim Öffnen erneuert. */
export const SAMPLE_VERSION = 7

/**
 * Beispielwohnung (ca. 75 m²) zum Ausprobieren: Wände, Räume, Türen, Fenster und Möbel.
 * Wird komplett über Befehle aufgebaut, damit sie dieselben Regeln einhält wie selbst gezeichnete Pläne.
 */
export function createSampleHome(now = new Date()): Home {
  let home = createHome('Beispielwohnung', now)
  const f = home.floors[0].id
  const run = (cmd: Command) => {
    home = apply(home, cmd, now)
  }
  const wall = (a: [number, number], b: [number, number], outer = false) => {
    const id = newId()
    run(addWall(f, { x: a[0], y: a[1] }, { x: b[0], y: b[1] }, id))
    if (outer) run(updateWall(f, id, { thickness: 0.3 }))
    return id
  }

  // Außenwände im Uhrzeigersinn, an jeder Abzweigung geteilt
  const ring: [number, number][] = [
    [0, 0],
    [6, 0],
    [10, 0],
    [10, 3],
    [10, 4.5],
    [10, 7.5],
    [7.5, 7.5],
    [5, 7.5],
    [0, 7.5],
    [0, 4.5],
  ]
  const outer = ring.map((p, i) => wall(p, ring[(i + 1) % ring.length], true))
  const [wTop1, wTop2, wRightKitchen, wEntry, wRightOffice, wBotOffice, wBotBath, wBotBed, wLeftBed, wLeftLiving] = outer
  const wKitchen = wall([6, 0], [6, 3])
  const wHallLiving = wall([6, 3], [6, 4.5])
  wall([6, 3], [10, 3])
  const wBedLiving = wall([0, 4.5], [5, 4.5])
  wall([5, 4.5], [6, 4.5])
  const wHallBath = wall([6, 4.5], [7.5, 4.5])
  const wHallOffice = wall([7.5, 4.5], [10, 4.5])
  wall([5, 4.5], [5, 7.5])
  const wRightBath = wall([7.5, 4.5], [7.5, 7.5])

  const door = (wallId: string, offset: number, width = 0.885) => run(addOpening(f, { wallId, kind: 'door', offset, width, height: 2.01, sill: 0 }))
  const win = (wallId: string, offset: number, width: number, sill = 0.9, height = 1.26) => run(addOpening(f, { wallId, kind: 'window', offset, width, height, sill }))
  door(wEntry, 0.75, 1.01)
  door(wHallLiving, 0.75)
  door(wBedLiving, 4.2)
  door(wHallBath, 0.75, 0.76)
  door(wHallOffice, 1.0)
  run(addOpening(f, { wallId: wKitchen, kind: 'opening', offset: 1.6, width: 1.4, height: 2.1, sill: 0 }))
  win(wTop1, 1.6, 1.4)
  win(wTop1, 4.4, 1.4)
  win(wTop2, 2.2, 1.2)
  win(wLeftLiving, 2.5, 1.6)
  win(wBotBed, 2.5, 1.4)
  win(wBotBath, 1.25, 0.6, 1.4, 0.8)
  win(wBotOffice, 1.25, 1.2)

  const room = (name: string, pts: [number, number][]) => run(addRoom(f, name, pts.map(([x, y]) => ({ x, y }))))
  room('Wohnen & Essen', [[0, 0], [6, 0], [6, 4.5], [0, 4.5]])
  room('Küche', [[6, 0], [10, 0], [10, 3], [6, 3]])
  room('Flur', [[6, 3], [10, 3], [10, 4.5], [6, 4.5]])
  room('Schlafzimmer', [[0, 4.5], [5, 4.5], [5, 7.5], [0, 7.5]])
  room('Bad', [[5, 4.5], [7.5, 4.5], [7.5, 7.5], [5, 7.5]])
  room('Arbeitszimmer', [[7.5, 4.5], [10, 4.5], [10, 7.5], [7.5, 7.5]])

  // Wandelemente auf der Raumseite: tap ist ein Punkt auf der gewünschten Seite der Wand
  const sw = (kind: SwitchKind, wallId: string, offset: number, x: number, y: number) => {
    const fl = home.floors[0]
    const w = fl.walls.find((x) => x.id === wallId)
    if (w) run(addFixture(f, switchOnWall(fl, kind, w, offset, { x, y })))
  }
  // Lichtschalter neben den Türen
  sw('switch', wHallLiving, 1.3, 5.8, 4.3)
  sw('switch', wKitchen, 2.75, 6.2, 2.75)
  sw('switch', wEntry, 1.38, 9.8, 4.38)
  sw('switch', wBedLiving, 3.55, 3.55, 4.7)
  sw('switch', wHallBath, 1.3, 7.3, 4.7)
  sw('switch', wHallOffice, 1.6, 9.1, 4.7)
  // Jedes Fenster hat einen Rollladen und daneben einen eigenen Schalter (Außenwände: Raumseite wird automatisch gewählt)
  sw('blind', wTop1, 0.7, 0.7, 0.2)
  sw('blind', wTop1, 5.3, 5.3, 0.2)
  sw('blind', wLeftLiving, 3.5, 0.2, 1.0)
  sw('blind', wTop2, 1.4, 7.4, 0.2)
  sw('blind', wBotBed, 1.5, 3.5, 7.3)
  sw('blind', wBotBath, 1.75, 5.75, 7.3)
  sw('blind', wBotOffice, 2.05, 7.95, 7.3)
  // Heizkörper, wo möglich unter den Fenstern
  sw('heater', wTop1, 1.6, 1.6, 0.2)
  sw('heater', wLeftLiving, 2.5, 0.2, 2.0)
  sw('heater', wRightKitchen, 1.6, 9.8, 1.6)
  sw('heater', wLeftBed, 0.6, 0.2, 6.9)
  sw('heater', wRightBath, 2.2, 7.3, 6.7)
  sw('heater', wRightOffice, 2.1, 9.8, 6.6)
  // Klimaanlagen knapp unter der Decke im Wohnzimmer und im Schlafzimmer
  sw('ac', wBedLiving, 1.8, 1.8, 4.3)
  sw('ac', wBedLiving, 2.5, 2.5, 4.7)
  // Steckdosen auf 30 cm
  sw('socket', wTop1, 2.3, 2.3, 0.2)
  sw('socket', wLeftLiving, 0.6, 0.2, 3.9)
  sw('socket', wKitchen, 2.5, 6.2, 2.5)
  sw('socket', wBedLiving, 2.0, 2.0, 4.7)
  sw('socket', wBotOffice, 0.4, 9.6, 7.3)
  // Fensterkontakte neben den Fenstern von Schlafzimmer, Bad und Arbeitszimmer (knapp unter dem Fenstersturz)
  sw('contact', wBotBed, 3.4, 2.5, 7.3)
  sw('contact', wBotBath, 0.75, 6.25, 7.3)
  sw('contact', wBotOffice, 1.95, 8.75, 7.3)
  // Rauchmelder in Schlafzimmer, Wohnzimmer und Flur (Pflicht in Schlafräumen und Fluren), Bewegungsmelder am Eingang
  sw('smoke', wLeftBed, 1.5, 0.2, 6.0)
  sw('smoke', wBedLiving, 0.6, 0.6, 4.3)
  sw('smoke', wHallOffice, 2.2, 9.7, 4.3)
  sw('motion', wEntry, 1.4, 9.8, 3.75)
  // Hauspanel (Tablet) im Flur zwischen Bad- und Arbeitszimmertür: öffnet die Hauszentrale.
  // Liegt so, dass man es sieht, sobald man den Flur betritt
  sw('panel', wHallOffice, 0.2, 7.7, 4.3)

  /** Möbel aus der Bibliothek; size ändert einzelne Maße (z. B. Vorhang passend zur Fensterbreite) */
  const put = (catalogId: string, x: number, y: number, rotation = 0, size?: Partial<{ w: number; d: number; h: number }>) => {
    const item = CATALOG.find((c) => c.id === catalogId)
    if (!item) throw new Error(`Unbekannte Vorlage ${catalogId}`)
    const id = newId()
    run(addFurniture(f, { name: item.name, shape: item.shape, size: { ...item.size, ...size }, position: { x, y }, rotation, note: '', ...(isTvShape(item.shape) ? { device: demoTv(id) } : {}) }, id))
  }
  // Fernseher mittig zwischen den beiden Fenstern, damit kein Vorhang davor hängt; Sitzecke davor
  put('rug', 3.3, 2.0)
  put('tv-board', 3.0, 0.38, 0, { w: 1.1 })
  put('sofa-3', 3.3, 3.2, 180)
  put('coffee-table', 3.3, 2.0)
  put('armchair', 4.85, 2.0, 90)
  put('dining-table', 1.2, 2.2, 90)
  put('chair', 0.55, 1.8, -90)
  put('chair', 0.55, 2.6, -90)
  put('chair', 1.85, 1.8, 90)
  put('chair', 1.85, 2.6, 90)
  put('plant', 0.55, 0.55)
  put('floor-lamp', 5.65, 2.75)
  // 49-Zoll-Fernseher zwischen den Vorhängen
  put('tv-wall', 3.0, 0.19, 0, { w: 1.09 })
  put('table-plant', 2.62, 0.38)
  // Vorhänge so breit wie das Fenster plus je 10 cm
  put('curtain', 1.6, 0.23, 0, { w: 1.6 })
  put('curtain', 4.4, 0.23, 0, { w: 1.6 })
  put('curtain', 0.23, 2.0, -90, { w: 1.8 })
  put('pendant', 1.2, 2.2)
  put('shelf', 0.6, 4.265, 180)

  put('counter-60', 6.4, 0.45)
  put('kitchen-sink', 7.1, 0.45)
  put('stove', 7.8, 0.45)
  put('counter-60', 8.4, 0.45)
  put('fridge', 9.0, 0.475)
  put('wall-cabinet', 6.4, 0.325)
  put('wall-cabinet', 7.0, 0.325)
  put('wall-cabinet', 8.4, 0.325)
  put('round-table', 8.6, 2.2)
  put('pendant', 8.6, 2.2)
  put('plant', 6.35, 2.6)
  put('chair', 7.75, 2.2, -90)
  put('chair', 9.45, 2.2, 90)

  put('bed-160', 2.5, 6.3, 180)
  put('nightstand', 1.4, 7.12, 180)
  put('nightstand', 3.6, 7.12, 180)
  put('wardrobe-4', 0.45, 5.6, -90)
  put('rug', 2.5, 6.0)
  put('bedside-lamp', 1.4, 7.12, 180)
  put('bedside-lamp', 3.6, 7.12, 180)
  put('curtain', 2.5, 7.29, 180, { w: 1.6 })
  put('art', 4.92, 5.6, 90)
  put('plant', 4.6, 6.85)

  put('bathtub', 6.25, 6.97)
  put('toilet', 5.36, 5.3, -90)
  put('washbasin', 7.21, 5.4, 90)
  put('mirror', 7.425, 5.4, 90)

  put('desk', 8.7, 7.0, 180)
  put('office-chair', 8.7, 6.35)
  put('shelf', 9.675, 5.3, 90)
  put('monitor', 8.7, 7.15, 180)
  put('desk-lamp', 9.2, 7.12, 180)
  put('art', 7.58, 5.7, -90)
  put('plant', 7.85, 6.0)

  put('coat-rack', 8.3, 3.25)
  put('art', 7.0, 3.08)

  // Zwei Beispiel-Automationen: Rollläden bei Sonnenuntergang runter, Flurlicht bei Bewegung an
  const byName = (name: string) => home.floors[0].fixtures.find((x) => x.name === name)
  run(addAutomation({ trigger: { type: 'sun', event: 'sunset', offset: 0, days: [0, 1, 2, 3, 4, 5, 6] }, action: { type: 'all', kind: 'cover', to: 'off' }, enabled: true }))
  const motion = byName('Bewegungsmelder Flur')
  const hallLight = byName('Licht Flur')
  if (motion && hallLight) run(addAutomation({ trigger: { type: 'sensor', deviceId: motion.id, to: 'active' }, action: { type: 'device', deviceId: hallLight.id, to: 'on' }, enabled: true }))

  return { ...home, revision: 1, template: { id: 'sample', version: SAMPLE_VERSION } }
}

/** Gespeicherte Beispielwohnung von einem älteren Vorlagenstand? Ältere Stände kennen die Vorlagen-Kennung noch nicht. */
export const isOutdatedSample = (home: Home): boolean => (home.template ? home.template.id === 'sample' && home.template.version < SAMPLE_VERSION : home.name === 'Beispielwohnung')

/** Beispielwohnung neu aufbauen und dabei Kennung, Namen und Anlagedatum behalten */
export function refreshSample(home: Home, now = new Date()): Home {
  const fresh = createSampleHome(now)
  return { ...fresh, id: home.id, name: home.name, createdAt: home.createdAt, revision: home.revision + 1 }
}

/**
 * So steht die Beispielwohnung beim ersten Öffnen da: abends im Wohnzimmer und in der Küche Licht an,
 * im Schlafzimmer der Rollladen fast zu, im Arbeitszimmer halb, eine Steckdose im Wohnzimmer an.
 * Die Heizung im Wohnzimmer heizt gerade auf, im Bad ist es schon warm. Gilt nur, solange die Geräte noch nie geschaltet wurden.
 */
export const SAMPLE_DEVICE_STATES: Record<string, DeviceState> = {
  'Licht Wohnen & Essen': { kind: 'light', on: true, brightness: 75 },
  'Licht Küche': { kind: 'light', on: true, brightness: 100 },
  'Rollladen Wohnen & Essen': { kind: 'cover', position: 100, target: null },
  'Rollladen Schlafzimmer': { kind: 'cover', position: 20, target: null },
  'Rollladen Arbeitszimmer': { kind: 'cover', position: 55, target: null },
  'Steckdose Wohnen & Essen': { kind: 'outlet', on: true },
  'Heizung Wohnen & Essen': { kind: 'heater', on: true, target: 21, current: 19.2 },
  'Heizung Wohnen & Essen 2': { kind: 'heater', on: true, target: 21, current: 19.4 },
  'Heizung Bad': { kind: 'heater', on: true, target: 23, current: 23 },
  'Heizung Schlafzimmer': { kind: 'heater', on: false, target: 18, current: 17 },
}

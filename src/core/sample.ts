import { CATALOG } from './catalog'
import { addAutomation, addFixture, addFloor, addFurniture, addOpening, addRoom, addWall, apply, updateFloorProps, updateRoom, updateWall, type Command } from './commands'
import { switchOnWall, type SwitchKind } from './fixtures'
import { demoDeviceFor, type DeviceState } from './devices'
import { createFloor, createHome, newId, type Home, type Room } from './model'

/** Stand der Vorlage. Erhöhen, wenn die Beispielwohnung neue Funktionen zeigt: gespeicherte Beispielwohnungen werden dann beim Öffnen erneuert. */
export const SAMPLE_VERSION = 10

type P = [number, number]
type Size = Partial<{ w: number; d: number; h: number }>

/** Raumhöhe innen: Geschosshöhe minus Decke */
const STOREY = 2.75 - 0.08

/**
 * Beispielhaus zum Ausprobieren: bunt, zwei Etagen und Dachterrasse.
 * - Erdgeschoss: die bisherige Wohnung (ca. 75 m²) plus Diele mit blauer Treppe, davor Terrasse, Pooldeck mit Pool
 *   (Abdeckung auf und zu) und Garten mit Blumen, Bäumen, Teich, Tieren und Vögeln.
 * - Obergeschoss: Heimkino mit Sternenhimmel, Kinderzimmer, Gästezimmer, Bad und Galerie mit Wendeltreppe.
 * - Dach: Dachterrasse mit Dachgarten und einem Dachhaus mit Satteldach.
 * Wird komplett über Befehle aufgebaut, damit es dieselben Regeln einhält wie selbst gezeichnete Pläne.
 */
export function createSampleHome(now = new Date()): Home {
  let home = createHome('Beispielwohnung', now)
  const eg = home.floors[0].id
  const run = (cmd: Command) => {
    home = apply(home, cmd, now)
  }
  const floorOf = (id: string) => home.floors.find((x) => x.id === id)!
  const wall = (fl: string, a: P, b: P, thickness?: number, height = STOREY) => {
    const id = newId()
    run(addWall(fl, { x: a[0], y: a[1] }, { x: b[0], y: b[1] }, id))
    run(updateWall(fl, id, { height, ...(thickness ? { thickness } : {}) }))
    return id
  }
  const door = (fl: string, wallId: string, offset: number, width = 0.885) => run(addOpening(fl, { wallId, kind: 'door', offset, width, height: 2.01, sill: 0 }))
  const win = (fl: string, wallId: string, offset: number, width: number, sill = 0.9, height = 1.26) => run(addOpening(fl, { wallId, kind: 'window', offset, width, height, sill }))
  const room = (fl: string, name: string, pts: P[], style: Partial<Omit<Room, 'id' | 'name' | 'polygon'>> = {}) => {
    const id = newId()
    run(addRoom(fl, name, pts.map(([x, y]) => ({ x, y })), id))
    if (Object.keys(style).length) run(updateRoom(fl, id, style))
    return id
  }
  // Wandelemente auf der Raumseite: tap ist ein Punkt auf der gewünschten Seite der Wand
  const sw = (fl: string, kind: SwitchKind, wallId: string, offset: number, x: number, y: number) => {
    const floor = floorOf(fl)
    const w = floor.walls.find((x) => x.id === wallId)
    if (w) run(addFixture(fl, switchOnWall(floor, kind, w, offset, { x, y })))
  }
  /** Möbel aus der Bibliothek; size ändert einzelne Maße (z. B. Vorhang passend zur Fensterbreite) */
  const put = (fl: string, catalogId: string, x: number, y: number, rotation = 0, size?: Size) => {
    const item = CATALOG.find((c) => c.id === catalogId)
    if (!item) throw new Error(`Unbekannte Vorlage ${catalogId}`)
    const id = newId()
    const device = demoDeviceFor(item.shape, id)
    run(addFurniture(fl, { name: catalogId === 'monitor' ? 'PC-Bildschirm' : item.name, shape: item.shape, size: { ...item.size, ...size }, position: { x, y }, rotation, note: '', ...(device ? { device } : {}) }, id))
  }

  // ================= Erdgeschoss =================
  const f = eg
  run(updateFloorProps(f, { facade: '#f2a65a' }))
  // Außenwände im Uhrzeigersinn, an jeder Abzweigung geteilt
  const ring: P[] = [
    [0, 0],
    [6, 0],
    [10, 0],
    [10, 1.5],
    [10, 3],
    [10, 4.5],
    [10, 7.5],
    [7.5, 7.5],
    [5, 7.5],
    [0, 7.5],
    [0, 4.5],
  ]
  const outer = ring.map((p, i) => wall(f, p, ring[(i + 1) % ring.length], 0.3))
  const [wTop1, wTop2, wRightTerrace, wRightKitchen, wEntry, wRightOffice, wBotOffice, wBotBath, wBotBed, wLeftBed, wLeftLiving] = outer
  void wRightTerrace
  const wKitchen = wall(f, [6, 0], [6, 3])
  const wHallLiving = wall(f, [6, 3], [6, 4.5])
  wall(f, [6, 3], [10, 3])
  const wBedLiving = wall(f, [0, 4.5], [5, 4.5])
  wall(f, [5, 4.5], [6, 4.5])
  const wHallBath = wall(f, [6, 4.5], [7.5, 4.5])
  const wHallOffice = wall(f, [7.5, 4.5], [10, 4.5])
  const wBedBath = wall(f, [5, 4.5], [5, 7.5])
  const wRightBath = wall(f, [7.5, 4.5], [7.5, 7.5])
  // Anbau mit Diele und Treppe nach oben
  const wWingN = wall(f, [10, 1.5], [14, 1.5], 0.3)
  const wWingE = wall(f, [14, 1.5], [14, 7.5], 0.3)
  const wWingS = wall(f, [14, 7.5], [10, 7.5], 0.3)

  door(f, wEntry, 0.75, 1.01)
  door(f, wHallLiving, 0.75)
  door(f, wBedLiving, 4.2)
  door(f, wHallBath, 0.75, 0.76)
  door(f, wHallOffice, 1.0)
  // Haustür zum Garten
  door(f, wWingS, 2.6, 1.01)
  run(addOpening(f, { wallId: wKitchen, kind: 'opening', offset: 1.6, width: 1.4, height: 2.1, sill: 0 }))
  win(f, wTop1, 1.6, 1.4)
  win(f, wTop1, 4.4, 1.4)
  win(f, wTop2, 2.2, 1.2)
  win(f, wLeftLiving, 2.5, 1.6)
  win(f, wBotBed, 2.5, 1.4)
  win(f, wBotBath, 1.25, 0.6, 1.4, 0.8)
  win(f, wBotOffice, 1.25, 1.2)
  win(f, wWingN, 2.0, 1.2)
  win(f, wWingS, 0.9, 1.0)

  room(f, 'Wohnen & Essen', [[0, 0], [6, 0], [6, 4.5], [0, 4.5]], { color: '#f7e7c6' })
  room(f, 'Küche', [[6, 0], [10, 0], [10, 3], [6, 3]], { color: '#d7efe1' })
  room(f, 'Flur', [[6, 3], [10, 3], [10, 4.5], [6, 4.5]], { color: '#fde2b8' })
  room(f, 'Schlafzimmer', [[0, 4.5], [5, 4.5], [5, 7.5], [0, 7.5]], { color: '#e3dcf3' })
  room(f, 'Bad', [[5, 4.5], [7.5, 4.5], [7.5, 7.5], [5, 7.5]], { color: '#d8ecf5' })
  room(f, 'Arbeitszimmer', [[7.5, 4.5], [10, 4.5], [10, 7.5], [7.5, 7.5]], { color: '#f6dccf' })
  room(f, 'Diele', [[10, 1.5], [14, 1.5], [14, 7.5], [10, 7.5]], { color: '#fff1c9', surface: 'tiles' })
  // Außenbereiche: zählen nicht zur Wohnfläche, haben keine Decke
  room(f, 'Terrasse', [[0, -4], [14, -4], [14, 1.5], [10, 1.5], [10, 0], [0, 0]], { outdoor: true, surface: 'stone' })
  room(f, 'Pooldeck', [[14, -4], [24, -4], [24, 3], [14, 3]], { outdoor: true, surface: 'deck' })
  room(f, 'Garten', [[-6, -4], [0, -4], [0, 7.5], [14, 7.5], [14, 3], [24, 3], [24, 14], [-6, 14]], { outdoor: true, surface: 'grass' })
  room(f, 'Teichgarten', [[-6, 14], [10, 14], [10, 22], [-6, 22]], { outdoor: true, surface: 'grass' })
  room(f, 'Tierweide', [[10, 14], [24, 14], [24, 22], [10, 22]], { outdoor: true, surface: 'grass' })

  // Lichtschalter neben den Türen
  sw(f, 'switch', wHallLiving, 1.3, 5.8, 4.3)
  sw(f, 'switch', wKitchen, 2.75, 6.2, 2.75)
  sw(f, 'switch', wEntry, 1.38, 9.8, 4.38)
  sw(f, 'switch', wBedLiving, 3.55, 3.55, 4.7)
  sw(f, 'switch', wHallBath, 1.3, 7.3, 4.7)
  sw(f, 'switch', wHallOffice, 1.6, 9.1, 4.7)
  sw(f, 'switch', wWingS, 1.95, 12.05, 7.3)
  // Außenlicht: Garten (Gartenleuchten) und Pooldeck (Unterwasserlicht)
  sw(f, 'switch', wBotBed, 4.3, 0.7, 7.8)
  sw(f, 'switch', wWingE, 0.9, 14.3, 2.4)
  sw(f, 'switch', wTop1, 5.7, 5.7, -0.3)
  // Jedes Fenster hat einen Rollladen und daneben einen eigenen Schalter (Außenwände: Raumseite wird automatisch gewählt)
  sw(f, 'blind', wTop1, 0.7, 0.7, 0.2)
  sw(f, 'blind', wTop1, 5.3, 5.3, 0.2)
  sw(f, 'blind', wLeftLiving, 3.5, 0.2, 1.0)
  sw(f, 'blind', wTop2, 1.4, 7.4, 0.2)
  sw(f, 'blind', wBotBed, 1.5, 3.5, 7.3)
  sw(f, 'blind', wBotBath, 1.75, 5.75, 7.3)
  sw(f, 'blind', wBotOffice, 2.05, 7.95, 7.3)
  sw(f, 'blind', wWingN, 2.8, 12.8, 1.7)
  sw(f, 'blind', wWingS, 0.3, 13.7, 7.3)
  // Heizkörper, wo möglich unter den Fenstern
  sw(f, 'heater', wTop1, 1.6, 1.6, 0.2)
  sw(f, 'heater', wLeftLiving, 2.5, 0.2, 2.0)
  sw(f, 'heater', wRightKitchen, 0.75, 9.8, 2.25)
  sw(f, 'heater', wLeftBed, 0.6, 0.2, 6.9)
  sw(f, 'heater', wRightBath, 2.2, 7.3, 6.7)
  sw(f, 'heater', wRightOffice, 2.1, 9.8, 6.6)
  // Klimaanlagen knapp unter der Decke im Wohnzimmer und im Schlafzimmer
  sw(f, 'ac', wBedLiving, 1.8, 1.8, 4.3)
  sw(f, 'ac', wBedLiving, 2.5, 2.5, 4.7)
  // Steckdosen auf 30 cm
  sw(f, 'socket', wTop1, 2.3, 2.3, 0.2)
  sw(f, 'socket', wLeftLiving, 0.6, 0.2, 3.9)
  sw(f, 'socket', wKitchen, 2.5, 6.2, 2.5)
  sw(f, 'socket', wBedLiving, 2.0, 2.0, 4.7)
  sw(f, 'socket', wBotOffice, 0.4, 9.6, 7.3)
  // Fensterkontakte neben den Fenstern von Schlafzimmer, Bad und Arbeitszimmer (knapp unter dem Fenstersturz)
  sw(f, 'contact', wBotBed, 3.4, 2.5, 7.3)
  sw(f, 'contact', wBotBath, 0.75, 6.25, 7.3)
  sw(f, 'contact', wBotOffice, 1.95, 8.75, 7.3)
  // Rauchmelder in Schlafzimmer, Wohnzimmer und Flur (Pflicht in Schlafräumen und Fluren), Bewegungsmelder am Eingang
  sw(f, 'smoke', wLeftBed, 1.5, 0.2, 6.0)
  sw(f, 'smoke', wBedLiving, 0.6, 0.6, 4.3)
  sw(f, 'smoke', wHallOffice, 2.2, 9.7, 4.3)
  sw(f, 'motion', wEntry, 1.4, 9.8, 3.75)
  // Hauspanel (Tablet) im Flur zwischen Bad- und Arbeitszimmertür: öffnet die Hauszentrale.
  // Liegt so, dass man es sieht, sobald man den Flur betritt
  sw(f, 'panel', wHallOffice, 0.2, 7.7, 4.3)

  // Fernseher mittig zwischen den beiden Fenstern, damit kein Vorhang davor hängt; Sitzecke davor
  put(f, 'rug', 3.3, 2.0)
  put(f, 'tv-board', 3.0, 0.38, 0, { w: 1.1 })
  put(f, 'sofa-3', 3.3, 3.2, 180)
  put(f, 'coffee-table', 3.3, 2.0)
  put(f, 'armchair', 4.85, 2.0, 90)
  put(f, 'dining-table', 1.2, 2.2, 90)
  put(f, 'chair', 0.55, 1.8, -90)
  put(f, 'chair', 0.55, 2.6, -90)
  put(f, 'chair', 1.85, 1.8, 90)
  put(f, 'chair', 1.85, 2.6, 90)
  put(f, 'plant', 0.55, 0.55)
  put(f, 'floor-lamp', 5.65, 2.75)
  // 49-Zoll-Fernseher zwischen den Vorhängen
  put(f, 'tv-wall', 3.0, 0.19, 0, { w: 1.09 })
  put(f, 'table-plant', 2.62, 0.38)
  // Vorhänge so breit wie das Fenster plus je 10 cm
  put(f, 'curtain', 1.6, 0.23, 0, { w: 1.6 })
  put(f, 'curtain', 4.4, 0.23, 0, { w: 1.6 })
  put(f, 'curtain', 0.23, 2.0, -90, { w: 1.8 })
  put(f, 'pendant', 1.2, 2.2, 0, { h: STOREY })
  put(f, 'shelf', 0.6, 4.265, 180)
  // Elefant über dem Sofa
  put(f, 'art-elephant', 3.3, 4.42, 180)

  put(f, 'counter-60', 6.4, 0.45)
  put(f, 'kitchen-sink', 7.1, 0.45)
  put(f, 'stove', 7.8, 0.45)
  put(f, 'counter-60', 8.4, 0.45)
  put(f, 'fridge', 9.0, 0.475)
  put(f, 'wall-cabinet', 6.4, 0.325)
  put(f, 'wall-cabinet', 7.0, 0.325)
  put(f, 'wall-cabinet', 8.4, 0.325)
  put(f, 'round-table', 8.6, 2.2)
  put(f, 'pendant', 8.6, 2.2, 0, { h: STOREY })
  put(f, 'plant', 6.35, 2.6)
  put(f, 'chair', 7.75, 2.2, -90)
  put(f, 'chair', 9.45, 2.2, 90)

  put(f, 'bed-160', 2.5, 6.3, 180)
  put(f, 'nightstand', 1.4, 7.12, 180)
  put(f, 'nightstand', 3.6, 7.12, 180)
  put(f, 'wardrobe-4', 0.45, 5.6, -90)
  put(f, 'rug', 2.5, 6.0)
  put(f, 'bedside-lamp', 1.4, 7.12, 180)
  put(f, 'bedside-lamp', 3.6, 7.12, 180)
  put(f, 'curtain', 2.5, 7.29, 180, { w: 1.6 })
  put(f, 'art-fox', 4.92, 5.6, 90)
  put(f, 'plant', 4.6, 6.85)

  put(f, 'bathtub', 6.25, 6.97)
  put(f, 'toilet', 5.36, 5.3, -90)
  put(f, 'washbasin', 7.21, 5.4, 90)
  put(f, 'mirror', 7.425, 5.4, 90)
  void wBedBath
  put(f, 'art-penguin', 5.08, 6.1, -90)

  put(f, 'desk', 8.7, 7.0, 180)
  put(f, 'office-chair', 8.7, 6.35)
  put(f, 'shelf', 9.675, 5.3, 90)
  put(f, 'monitor', 8.7, 7.15, 180)
  put(f, 'desk-lamp', 9.2, 7.12, 180)
  put(f, 'art-owl', 7.58, 5.7, -90)
  put(f, 'plant', 7.85, 6.0)

  put(f, 'coat-rack', 8.3, 3.25)
  put(f, 'art-cat', 7.0, 3.08)

  // Diele: blaue Treppe nach oben an der Ostwand, Garderobe an der Haustür, Giraffe und Wal an den Wänden
  put(f, 'stairs', 13.33, 4.27)
  put(f, 'coat-rack', 10.35, 6.3, -90)
  // Der Hund liegt in seinem Bett neben der Treppe und schaut in die Diele
  put(f, 'dog-bed', 11.3, 2.3)
  put(f, 'dog', 11.3, 2.3, 0, { h: 0.55 })
  put(f, 'plant', 12.45, 7.0)
  put(f, 'art-giraffe', 11.0, 1.67)
  put(f, 'art-whale', 10.17, 5.0, -90)

  // Terrasse: Esstisch, Grill, Lichterkette
  put(f, 'garden-table', 4.0, -2.0)
  put(f, 'garden-chair', 3.4, -2.8)
  put(f, 'garden-chair', 4.6, -2.8)
  put(f, 'garden-chair', 3.4, -1.2, 180)
  put(f, 'garden-chair', 4.6, -1.2, 180)
  put(f, 'bbq', 1.0, -3.3)
  put(f, 'outdoor-sofa', 8.5, -3.35)
  put(f, 'string-lights', 6.0, -3.9)
  put(f, 'potted-tree', 12.9, -3.3)
  put(f, 'flower-bed', 12.0, -0.8, 90)

  // Pooldeck: Pool mit Rollabdeckung, Liegen, Sonnenschirm, Gartenleuchten
  put(f, 'pool', 19.3, -0.6)
  put(f, 'sun-lounger', 16.3, -3.2, 90)
  put(f, 'sun-lounger', 18.7, -3.2, 90)
  put(f, 'parasol', 17.5, -3.2)
  put(f, 'potted-tree', 23.3, -3.3)
  put(f, 'potted-tree', 23.3, 2.3)
  put(f, 'garden-lamp', 14.6, 2.5)
  put(f, 'garden-lamp', 23.5, 0.6)
  put(f, 'garden-lamp', 14.6, -3.6)

  // Garten: viele Blumen, Bäume, Teich mit Enten, Tiere und Vögel
  put(f, 'path', 11.4, 9.9)
  put(f, 'garden-lamp', 10.75, 8.4)
  put(f, 'garden-lamp', 12.05, 10.3)
  put(f, 'garden-lamp', 10.75, 12.2)
  put(f, 'flower-bed', 2.5, 8.1)
  put(f, 'flower-bed', 7.0, 8.1)
  put(f, 'flower-bed', -0.6, 3.5, 90)
  put(f, 'flower-bed', 15.0, 5.2, 90)
  put(f, 'flowers', -3.0, 6.0)
  put(f, 'flowers', 2.0, 12.6)
  put(f, 'flowers', 15.5, 11.8)
  put(f, 'flowers', 20.0, 12.4)
  put(f, 'flowers', -3.8, 1.5)
  put(f, 'flowers', 21.5, 5.0)
  put(f, 'tree', -3.5, 10.5)
  put(f, 'apple-tree', 4.5, 11.0)
  put(f, 'cherry-tree', 16.5, 8.6)
  put(f, 'tree', 21.0, 9.0)
  put(f, 'conifer', -4.4, -2.4)
  put(f, 'conifer', 22.6, 12.6)
  put(f, 'bush', -1.2, 12.6)
  put(f, 'bush', 13.2, 12.8)
  put(f, 'bush', -4.6, 4.0)
  put(f, 'bush', 18.4, 4.2)
  put(f, 'pond', 8.3, 11.2)
  // Hecke zum Teichgarten mit Durchgang bei x 2 bis 3,4
  put(f, 'hedge', -4, 13.65)
  put(f, 'hedge', 0, 13.65)
  put(f, 'hedge', 5.4, 13.65)
  put(f, 'hedge', 8.7, 13.65, 0, { w: 2.6 })
  for (const y of [-2, 2, 6, 10]) put(f, 'hedge', -5.65, y, 90)
  for (const x of [12.5, 15.5, 18.5, 21.5]) put(f, 'fence', x, 13.95)
  put(f, 'birdhouse', -2.4, 8.6)
  put(f, 'bird-bath', 14.9, 9.7)
  put(f, 'cat', 1.2, 9.3, 30)
  put(f, 'rabbit', -2.6, 11.9, -40)
  put(f, 'rabbit', -2.15, 12.45, 60)
  put(f, 'hedgehog', 6.3, 13.0, 120)
  put(f, 'squirrel', -2.7, 10.2, -70)
  put(f, 'bird', 13.0, 13.95, 0, { h: 1.12 })
  put(f, 'bird', 0.6, 13.65, 180, { h: 1.42 })
  put(f, 'bird', 20.4, 13.95, 90, { h: 1.12 })
  put(f, 'bird-flock', 6.0, 10.0)
  put(f, 'bird-flock', 19.0, 7.5, 0, { h: 11 })
  put(f, 'butterflies', -3.0, 6.0)
  put(f, 'butterflies', 2.5, 8.6)
  put(f, 'butterflies', 20.0, 12.0)

  // ---- Teichgarten: Koiteich, Pinguine an der Eisscholle, Chamäleon am Ast ----
  put(f, 'koi-pond', 3.2, 18.2)
  put(f, 'penguins', -1.8, 18.6, 20)
  put(f, 'chameleon', 7.6, 16.0, -30)
  put(f, 'flowers', -4.2, 15.4)
  put(f, 'flowers', 1.6, 20.9)
  put(f, 'flowers', 7.8, 20.9)
  put(f, 'flower-bed', 6.6, 15.0)
  put(f, 'tree', -4.3, 20.6)
  put(f, 'cherry-tree', 8.4, 18.8)
  put(f, 'bush', -0.6, 20.6)
  put(f, 'garden-lamp', 1.6, 15.2)
  put(f, 'garden-chair', -3.2, 16.0, 60)
  put(f, 'garden-chair', -2.4, 15.4, 20)
  put(f, 'butterflies', 6.5, 15.4)
  put(f, 'bird', 0.4, 15.6, 40, { h: 0.2 })
  for (const x of [-4, 0, 4, 8]) put(f, 'hedge', x, 21.7)
  put(f, 'hedge', -5.65, 16.2, 90)
  put(f, 'hedge', -5.65, 19.8, 90, { w: 3.2 })

  // ---- Tierweide: Lamas, Alpakas, Esel und Zesel mit Unterstand, Heu und Tränke ----
  for (const x of [11.5, 14.5, 17.5, 20.5]) put(f, 'rail-fence', x, 21.9)
  put(f, 'rail-fence', 23.0, 21.9, 0, { w: 2 })
  for (const y of [15.5, 18.5]) put(f, 'rail-fence', 23.9, y, 90)
  put(f, 'rail-fence', 23.9, 20.9, 90, { w: 1.8 })
  for (const y of [15.5, 18.5]) put(f, 'rail-fence', 10.1, y, 90)
  put(f, 'rail-fence', 10.1, 20.9, 90, { w: 1.8 })
  put(f, 'shelter', 21.4, 20.3, 180)
  put(f, 'hay-bale', 18.4, 20.8, 15)
  put(f, 'hay-bale', 18.6, 20.0, -10)
  put(f, 'trough', 13.2, 20.9)
  put(f, 'llama', 14.0, 16.2, 120)
  put(f, 'llama', 15.4, 19.7, 160)
  put(f, 'alpaca', 18.5, 15.8, 200)
  put(f, 'alpaca', 17.4, 20.1, 200)
  put(f, 'donkey', 12.8, 18.8, 70)
  put(f, 'zesel', 22.3, 18.3, -110)
  put(f, 'bird', 12.5, 21.9, 0, { h: 1.2 })
  put(f, 'bird-flock', 16.0, 18.0, 0, { h: 9 })

  // ================= Obergeschoss =================
  const og = createFloor('Obergeschoss', 1)
  run(addFloor(og.name, og.level, og))
  const o = og.id
  run(updateFloorProps(o, { facade: '#5fb7c9' }))
  const ringO: P[] = [
    [0, 0],
    [6, 0],
    [10, 0],
    [10, 1.5],
    [14, 1.5],
    [14, 7.5],
    [10, 7.5],
    [7.5, 7.5],
    [0, 7.5],
    [0, 4.5],
  ]
  const outerO = ringO.map((p, i) => wall(o, p, ringO[(i + 1) % ringO.length], 0.3))
  const [oTopKino, oTopKids, oRightKids, oGalN, oGalE, oGalS, oBotBath, oBotGuest, oLeftGuest, oLeftKino] = outerO
  void oTopKino
  void oRightKids
  void oLeftKino
  wall(o, [10, 1.5], [10, 3], 0.3)
  const oGalDoor = wall(o, [10, 4.5], [10, 3], 0.3)
  const oGalSouth = wall(o, [10, 4.5], [10, 7.5], 0.3)
  wall(o, [6, 0], [6, 3])
  const oKinoDoor = wall(o, [6, 3], [6, 4.5])
  const oKidsDoor = wall(o, [10, 3], [6, 3])
  const oKinoGuest = wall(o, [0, 4.5], [6, 4.5])
  const oGuestDoor = wall(o, [6, 4.5], [7.5, 4.5])
  const oBathDoor = wall(o, [7.5, 4.5], [10, 4.5])
  const oGuestBath = wall(o, [7.5, 4.5], [7.5, 7.5])

  door(o, oKinoDoor, 0.75)
  door(o, oKidsDoor, 3.0, 0.8)
  door(o, oGuestDoor, 0.75, 0.8)
  door(o, oBathDoor, 1.0, 0.8)
  door(o, oGalDoor, 0.65, 1.01)
  // Das Kino hat keine Fenster
  win(o, oTopKids, 2.0, 1.4)
  win(o, oGalN, 2.6, 1.0)
  win(o, oGalE, 4.5, 1.2)
  win(o, oGalS, 2.0, 1.4)
  win(o, oBotBath, 1.25, 0.6, 1.4, 0.8)
  win(o, oBotGuest, 2.0, 1.4)
  win(o, oLeftGuest, 0.8, 0.9)

  room(o, 'Kino', [[0, 0], [6, 0], [6, 4.5], [0, 4.5]], { color: '#26304a', surface: 'carpet', ceiling: 'stars' })
  room(o, 'Kinderzimmer', [[6, 0], [10, 0], [10, 3], [6, 3]], { color: '#ffd6e0' })
  room(o, 'Flur oben', [[6, 3], [10, 3], [10, 4.5], [6, 4.5]], { color: '#ffe9a8', surface: 'tiles' })
  room(o, 'Gästezimmer', [[0, 4.5], [7.5, 4.5], [7.5, 7.5], [0, 7.5]], { color: '#dff0c8' })
  room(o, 'Bad oben', [[7.5, 4.5], [10, 4.5], [10, 7.5], [7.5, 7.5]], { color: '#cfe9ff', surface: 'tiles' })
  room(o, 'Galerie', [[10, 1.5], [14, 1.5], [14, 7.5], [10, 7.5]], { color: '#fff6d6' })

  sw(o, 'switch', oKinoDoor, 1.3, 5.8, 4.3)
  sw(o, 'switch', oKidsDoor, 2.45, 7.55, 2.8)
  sw(o, 'switch', oGalDoor, 1.3, 9.8, 3.2)
  sw(o, 'switch', oKinoGuest, 5.8, 5.8, 4.7)
  sw(o, 'switch', oBathDoor, 1.55, 9.05, 4.7)
  sw(o, 'switch', oGalSouth, 0.2, 10.3, 4.7)
  sw(o, 'blind', oTopKids, 2.9, 8.9, 0.2)
  sw(o, 'blind', oBotGuest, 2.9, 4.6, 7.3)
  sw(o, 'heater', oGuestBath, 2.2, 7.3, 6.7)
  sw(o, 'smoke', oKinoGuest, 3.0, 3.0, 4.3)
  sw(o, 'smoke', oKidsDoor, 1.0, 9.0, 2.8)

  // Heimkino: Leinwand an der Westwand, Beamer an der Decke, zwei Sesselreihen (hinten auf Podest), Sitzsäcke, Popcorn
  put(o, 'cinema-screen', 0.19, 2.25, -90)
  put(o, 'projector', 3.0, 2.25, 90, { h: STOREY })
  put(o, 'cinema-seats', 3.0, 2.25, 90, { w: 2.6 })
  put(o, 'cinema-seats-raised', 4.4, 2.25, 90, { w: 2.6 })
  put(o, 'beanbag', 1.5, 1.15)
  put(o, 'beanbag', 1.5, 3.35)
  put(o, 'popcorn', 5.55, 0.45)
  for (const x of [1.5, 3.0, 4.5]) {
    put(o, 'acoustic-panel', x, 0.175)
    put(o, 'acoustic-panel', x, 4.415, 180)
  }

  // Kinderzimmer
  put(o, 'bed-90', 8.8, 0.65, 90)
  put(o, 'desk', 6.95, 0.5)
  put(o, 'office-chair', 6.95, 1.15)
  put(o, 'shelf', 6.24, 1.9, -90)
  put(o, 'rug', 8.4, 2.1)
  put(o, 'beanbag', 9.4, 2.4)
  put(o, 'cat', 9.5, 1.6, -30)
  put(o, 'art-parrot', 8.2, 2.92, 180)
  put(o, 'art-lion', 9.83, 2.2, 90)

  // Flur oben
  put(o, 'art-fox', 8.8, 3.08)

  // Gästezimmer
  put(o, 'bed-160', 2.5, 6.3, 180)
  put(o, 'nightstand', 1.4, 7.12, 180)
  put(o, 'nightstand', 3.6, 7.12, 180)
  put(o, 'bedside-lamp', 1.4, 7.12, 180)
  put(o, 'bedside-lamp', 3.6, 7.12, 180)
  put(o, 'wardrobe-2', 0.45, 5.4, -90)
  put(o, 'dresser', 6.0, 7.1, 180)
  put(o, 'art-cat', 2.5, 4.58)

  // Bad oben
  put(o, 'shower', 9.4, 6.9)
  put(o, 'toilet', 7.86, 5.6, -90)
  put(o, 'washbasin', 9.62, 5.3, 90)
  put(o, 'mirror', 9.835, 5.3, 90)
  put(o, 'art-whale', 7.58, 6.6, -90)

  // Galerie: Treppenauge mit Geländer, blaue Wendeltreppe aufs Dach, Leseecke
  put(o, 'spiral-stairs', 11.02, 2.52, 270)
  put(o, 'railing', 12.77, 4.3, 90, { w: 3.7 })
  put(o, 'railing', 13.3225, 6.12, 0, { w: 1.055 })
  put(o, 'armchair', 10.65, 6.85, 180)
  put(o, 'floor-lamp', 11.35, 7.1)
  put(o, 'shelf', 10.33, 5.4, -90)
  put(o, 'plant', 12.0, 7.05)
  put(o, 'art-elephant', 10.17, 6.4, -90)
  put(o, 'art-owl', 13.4, 7.33, 180)

  // ================= Dach =================
  const roof = createFloor('Dachterrasse', 2)
  run(addFloor(roof.name, roof.level, roof))
  const r = roof.id
  run(updateFloorProps(r, { facade: '#ffd84d' }))
  // Brüstung rundherum (1,10 m), an der Nordseite übernimmt das Dachhaus
  const PARAPET = 1.1
  wall(r, [0, 0], [10, 0], 0.3, PARAPET)
  wall(r, [10, 0], [10, 1.5], 0.3, PARAPET)
  wall(r, [13.2, 1.5], [14, 1.5], 0.3, PARAPET)
  wall(r, [14, 1.5], [14, 7.5], 0.3, PARAPET)
  wall(r, [14, 7.5], [0, 7.5], 0.3, PARAPET)
  wall(r, [0, 7.5], [0, 0], 0.3, PARAPET)
  // Dachhaus über der Wendeltreppe mit rotem Satteldach
  const HUT = 2.4
  const hN = wall(r, [10, 1.5], [13.2, 1.5], 0.3, HUT)
  wall(r, [10, 4.3], [10, 1.5], 0.3, HUT)
  const hS = wall(r, [10, 4.3], [13.2, 4.3], 0.3, HUT)
  const hE = wall(r, [13.2, 1.5], [13.2, 4.3], 0.3, HUT)
  void hN
  door(r, hS, 2.0)
  win(r, hE, 1.4, 0.8, 1.0, 0.9)
  room(r, 'Dachhaus', [[10, 1.5], [13.2, 1.5], [13.2, 4.3], [10, 4.3]], { color: '#fff1c9', roof: { color: '#e05a4f' } })
  room(r, 'Dachgarten', [[0, 0], [10, 0], [10, 4.3], [13.2, 4.3], [13.2, 1.5], [14, 1.5], [14, 7.5], [0, 7.5]], { outdoor: true, surface: 'deck' })
  sw(r, 'switch', hS, 2.6, 12.6, 4.1)
  sw(r, 'switch', hS, 1.4, 11.4, 4.6)

  // Dachgarten: Rasen, Blumenbeete an der Brüstung, Bäumchen in Kübeln, Lounge mit Schirm und Lichterkette, Vögel
  put(r, 'lawn', 3.0, 3.0)
  put(r, 'flowers', 7.2, 2.6)
  put(r, 'flower-bed', 2.5, 0.55)
  put(r, 'flower-bed', 6.5, 0.55)
  put(r, 'flower-bed', 0.55, 4.5, 90)
  put(r, 'flower-bed', 13.45, 5.5, 90)
  put(r, 'potted-tree', 0.6, 0.6)
  put(r, 'potted-tree', 9.4, 0.6)
  put(r, 'potted-tree', 0.6, 6.9)
  put(r, 'potted-tree', 13.4, 7.0)
  put(r, 'outdoor-sofa', 5.0, 6.9, 180)
  put(r, 'garden-table', 5.0, 5.7)
  put(r, 'garden-chair', 4.4, 4.9)
  put(r, 'garden-chair', 5.6, 4.9)
  put(r, 'parasol', 7.6, 5.6)
  put(r, 'string-lights', 5.0, 7.25)
  put(r, 'bush', 11.0, 6.6)
  put(r, 'butterflies', 7.2, 2.6)
  put(r, 'bird', 4.0, 0, 0, { h: PARAPET + 0.12 })
  put(r, 'bird', 4.3, 0, 20, { h: PARAPET + 0.12 })
  put(r, 'bird', 12.5, 7.5, 180, { h: PARAPET + 0.12 })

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

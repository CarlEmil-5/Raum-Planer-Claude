import { isStairs, isSunken, stairRisers } from './catalog'
import { pointInPolygon } from './geometry'
import type { Floor, Furniture, Home, Room, Vec2, Wall } from './model'

/**
 * Bauteile, die durch Böden und Decken gehen: Treppen (Loch in der Decke darunter und im Boden darüber)
 * sowie eingelassene Becken (Pool, Teich: Loch im Boden und im Gelände). Reine Geometrie in Plankoordinaten.
 */

/** Breite des Beckenrands (Randsteine) eines Pools in m */
export const POOL_RIM = 0.25
/** Randsteine eines Teichs in m */
export const POND_RIM = 0.18

/** Punkt im lokalen System eines Möbels (x = Breite, z = Tiefe, Vorderseite +z) in Plankoordinaten */
export function localToPlan(f: Pick<Furniture, 'position' | 'rotation'>, x: number, z: number): Vec2 {
  const a = (f.rotation * Math.PI) / 180
  const c = Math.cos(a)
  const s = Math.sin(a)
  return { x: f.position.x + x * c - z * s, y: f.position.y + x * s + z * c }
}

/** Richtung (lokal) als Blickwinkel im Plan: 0 = +y, wie im Rundgang */
export function localHeading(f: Pick<Furniture, 'rotation'>, dx: number, dz: number): number {
  const a = (f.rotation * Math.PI) / 180
  const x = dx * Math.cos(a) - dz * Math.sin(a)
  const y = dx * Math.sin(a) + dz * Math.cos(a)
  return Math.atan2(x, y)
}

const ellipse = (f: Furniture, rx: number, rz: number, n = 28): Vec2[] => Array.from({ length: n }, (_, i) => localToPlan(f, Math.cos((i / n) * Math.PI * 2) * rx, Math.sin((i / n) * Math.PI * 2) * rz))
const rect = (f: Furniture, hw: number, hd: number): Vec2[] => [localToPlan(f, -hw, -hd), localToPlan(f, hw, -hd), localToPlan(f, hw, hd), localToPlan(f, -hw, hd)]

/** Umriss der Öffnung, die eine Treppe in der Decke über ihr braucht */
export function stairOutline(f: Furniture): Vec2[] {
  if (f.shape === 'spiral-stairs') return ellipse(f, f.size.w / 2 + 0.03, f.size.d / 2 + 0.03)
  return rect(f, f.size.w / 2 + 0.02, f.size.d / 2)
}

/** Umriss des Lochs, das ein Becken im Boden braucht (innen, ohne Randsteine) */
export function sunkenOutline(f: Furniture): Vec2[] {
  if (f.shape === 'pond' || f.shape === 'koi-pond') return ellipse(f, f.size.w / 2 - POND_RIM, f.size.d / 2 - POND_RIM, 40)
  return rect(f, f.size.w / 2 - POOL_RIM, f.size.d / 2 - POOL_RIM)
}

/** Nächsthöhere bzw. nächsttiefere Etage */
export function floorAbove(home: Home, floor: Floor): Floor | undefined {
  return [...home.floors].sort((a, b) => a.level - b.level).find((f) => f.level > floor.level)
}
export function floorBelow(home: Home, floor: Floor): Floor | undefined {
  return [...home.floors].sort((a, b) => b.level - a.level).find((f) => f.level < floor.level)
}

/** Ein Loch, das vollständig in diesem Raum liegt (sonst ließe es sich nicht sauber ausschneiden) */
const inside = (room: Room, hole: Vec2[]) => hole.every((p) => pointInPolygon(p, room.polygon))

/** Löcher in der Decke eines Raums: Treppen, die von hier nach oben führen */
export function ceilingHoles(floor: Floor, room: Room): Vec2[][] {
  return floor.furniture.filter((f) => isStairs(f.shape)).map(stairOutline).filter((h) => inside(room, h))
}

/** Löcher im Boden eines Raums: Treppen von der Etage darunter und eingelassene Becken */
export function floorHoles(floor: Floor, room: Room, below: Floor | undefined): Vec2[][] {
  const stairs = below ? below.furniture.filter((f) => isStairs(f.shape)).map(stairOutline) : []
  const basins = floor.furniture.filter((f) => isSunken(f.shape)).map(sunkenOutline)
  return [...stairs, ...basins].filter((h) => inside(room, h))
}

/** Eingelassene Becken der Etage (für Löcher im Gelände) */
export const sunkenOutlines = (floor: Floor): Vec2[][] => floor.furniture.filter((f) => isSunken(f.shape)).map(sunkenOutline)

// ---------- Treppen im Rundgang ----------

/** Abstand vor der untersten bzw. hinter der obersten Stufe, an dem man steht */
const STAND = 0.5

export interface StairSpot {
  id: string
  /** Hier steht man, um die Treppe zu benutzen, mit Blick zur Treppe */
  stand: Vec2
  heading: number
  /** Ziel: Etage, Standpunkt und Blickrichtung nach dem Gehen */
  toFloorId: string
  arrive: Vec2
  arriveHeading: number
  up: boolean
}

/** Untere Kante (Antritt) und obere Kante (Austritt) einer Treppe: Standpunkte und Laufrichtung */
export function stairEnds(f: Furniture): { bottom: Vec2; top: Vec2; upHeading: number } {
  if (f.shape === 'spiral-stairs') {
    const { start, end } = spiralSweep(f)
    const r = f.size.w / 2 + STAND
    // Lokal: Winkel 0 zeigt nach +z (vorne), Stufen drehen gegen den Uhrzeigersinn (Draufsicht)
    const at = (ang: number) => localToPlan(f, Math.sin(ang) * r, Math.cos(ang) * r)
    const bottom = at(start)
    const top = at(end)
    // Unten blickt man zur Mitte (auf die erste Stufe), oben geht man vom Treppenauge weg
    const center = f.position
    return { bottom, top, upHeading: Math.atan2(top.x - center.x, top.y - center.y) }
  }
  return { bottom: localToPlan(f, 0, f.size.d / 2 + STAND), top: localToPlan(f, 0, -f.size.d / 2 - STAND), upHeading: localHeading(f, 0, -1) }
}

/** Wendeltreppe: Stufen von Winkel start bis end (Bogenmaß, lokal, 0 = vorne) */
export function spiralSweep(f: Furniture): { start: number; end: number; steps: number } {
  const steps = stairRisers(f.size.h) - 1
  const sweep = (300 * Math.PI) / 180
  return { start: 0, end: sweep, steps }
}

/** Treppen auf dieser Etage nach oben und Treppen von unten, die hier ankommen */
export function stairSpots(home: Home, floor: Floor): StairSpot[] {
  const spots: StairSpot[] = []
  const above = floorAbove(home, floor)
  if (above)
    for (const f of floor.furniture.filter((x) => isStairs(x.shape))) {
      const e = stairEnds(f)
      const toBottom = Math.atan2(e.bottom.x - f.position.x, e.bottom.y - f.position.y) + Math.PI
      spots.push({ id: f.id, stand: e.bottom, heading: f.shape === 'spiral-stairs' ? toBottom : e.upHeading, toFloorId: above.id, arrive: e.top, arriveHeading: e.upHeading, up: true })
    }
  const below = floorBelow(home, floor)
  if (below)
    for (const f of below.furniture.filter((x) => isStairs(x.shape))) {
      const e = stairEnds(f)
      // Oben steht man mit dem Rücken zur Treppe; zum Hinuntergehen dreht man sich um
      const down = e.upHeading + Math.PI
      const awayFromStairs = f.shape === 'spiral-stairs' ? Math.atan2(e.bottom.x - f.position.x, e.bottom.y - f.position.y) : down
      spots.push({ id: `${f.id}-down`, stand: e.top, heading: down, toFloorId: below.id, arrive: e.bottom, arriveHeading: awayFromStairs, up: false })
    }
  return spots
}

/** Treppe in Reichweite (etwa 1,3 m um den Standplatz) */
export function stairInReach(home: Home, floor: Floor, pos: Vec2, reach = 1.3): StairSpot | undefined {
  return stairSpots(home, floor)
    .filter((s) => Math.hypot(s.stand.x - pos.x, s.stand.y - pos.y) <= reach)
    .sort((a, b) => Math.hypot(a.stand.x - pos.x, a.stand.y - pos.y) - Math.hypot(b.stand.x - pos.x, b.stand.y - pos.y))[0]
}

/**
 * Wie weit jedes Wandende zur Eckbildung über seinen Endpunkt hinaus verlängert wird ([Anfang, Ende], in m).
 * - Ecke (zwei Wände treffen sich im Winkel) oder freies Ende: halbe Wandstärke, damit die Außenecke geschlossen ist.
 * - Stoß (T, die Wand trifft auf eine durchgehende Wand): knapp bis vor deren Mitte der Gegenseite, damit die
 *   Stirnseite verdeckt in der anderen Wand liegt und nicht in deren Oberfläche flackert.
 * - Gerade Fortsetzung einer anderen Wand: nur 3 mm, damit zwischen beiden Stücken kein haarfeiner Spalt bleibt,
 *   durch den man ins Wandinnere sieht (eine längere Überlappung würde mit anderer Raumfarbe flackern).
 */
/** Überlappung gerade fortgesetzter Wandstücke in m */
export const WALL_SEAM = 0.003

export function wallEndExtensions(walls: Wall[]): Map<string, [number, number]> {
  const dir = (w: Wall) => {
    const l = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1
    return { x: (w.b.x - w.a.x) / l, y: (w.b.y - w.a.y) / l }
  }
  const near = (p: Vec2, q: Vec2) => Math.hypot(p.x - q.x, p.y - q.y) < 0.01
  const parallel = (a: Wall, b: Wall) => Math.abs(dir(a).x * dir(b).y - dir(a).y * dir(b).x) < 0.02
  const onSegment = (p: Vec2, w: Wall) => {
    const u = dir(w)
    const len = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y)
    const t = (p.x - w.a.x) * u.x + (p.y - w.a.y) * u.y
    const off = Math.abs((p.x - w.a.x) * u.y - (p.y - w.a.y) * u.x)
    return off < 0.01 && t > 0.01 && t < len - 0.01
  }
  const extension = (w: Wall, p: Vec2): number => {
    const touching = walls.filter((o) => o.id !== w.id && (near(o.a, p) || near(o.b, p)))
    if (touching.some((o) => parallel(o, w))) return WALL_SEAM
    // Durchgehende Wand: p liegt mitten auf ihr, oder zwei gerade fortgesetzte Stücke treffen sich in p
    const through = walls.filter((o) => o.id !== w.id && !parallel(o, w) && onSegment(p, o))
    for (const o of touching) if (touching.some((x) => x !== o && parallel(x, o))) through.push(o)
    if (through.length) return Math.max(0, Math.min(w.thickness / 2, Math.min(...through.map((o) => o.thickness)) / 2 - 0.004))
    return w.thickness / 2
  }
  return new Map(walls.map((w) => [w.id, [extension(w, w.a), extension(w, w.b)]]))
}

/**
 * Stößt das Wandende an eine andere Wand ([Anfang, Ende])? Dann liegt seine Stirnseite verdeckt in oder genau auf
 * der anderen Wand und wird nicht gezeichnet (sonst blitzt sie an der Kante als feine Linie durch).
 */
export function wallEndJoined(walls: Wall[]): Map<string, [boolean, boolean]> {
  const near = (p: Vec2, q: Vec2) => Math.hypot(p.x - q.x, p.y - q.y) < 0.01
  const onSegment = (p: Vec2, w: Wall) => {
    const len = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1
    const u = { x: (w.b.x - w.a.x) / len, y: (w.b.y - w.a.y) / len }
    const t = (p.x - w.a.x) * u.x + (p.y - w.a.y) * u.y
    return Math.abs((p.x - w.a.x) * u.y - (p.y - w.a.y) * u.x) < 0.01 && t > -0.01 && t < len + 0.01
  }
  const joined = (w: Wall, p: Vec2) => walls.some((o) => o.id !== w.id && (near(o.a, p) || near(o.b, p) || onSegment(p, o)))
  return new Map(walls.map((w) => [w.id, [joined(w, w.a), joined(w, w.b)]]))
}

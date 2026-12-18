import { centroid, dist, distToSegment, labelPoint, pointInPolygon, wallPieces } from './geometry'
import { fixturePose } from './fixtures'
import { footprint } from './catalog'
import type { Floor, Room, Vec2 } from './model'

/**
 * Rundgang in Ich-Perspektive: begehbare Fläche, Kollision mit Wänden und Startpunkt pro Raum.
 * Reine Geometrie, damit sie ohne Browser getestet werden kann.
 */

/** Massives Wandstück auf Fußbodenhöhe; r ist die halbe Wandstärke */
export interface Segment {
  a: Vec2
  b: Vec2
  r: number
}

/** Durchgänge (Türen, Durchgänge, bodentiefe Fenster unter 40 cm Brüstung bleiben fest) */
const PASSABLE_BELOW = 0.05

/** Alle Wandstücke, an denen man nicht vorbeikommt. Türen und Durchgänge bleiben frei. */
export function solidSegments(floor: Floor): Segment[] {
  const segs: Segment[] = []
  for (const w of floor.walls) {
    const len = dist(w.a, w.b)
    if (len < 1e-6) continue
    const ux = (w.b.x - w.a.x) / len
    const uy = (w.b.y - w.a.y) / len
    const gaps = floor.openings.filter((o) => o.wallId === w.id && o.sill <= PASSABLE_BELOW && o.kind !== 'window')
    for (const p of wallPieces(len, w.height, gaps)) {
      if (p.bottom > 0.3) continue // Sturz über der Tür
      segs.push({ a: { x: w.a.x + ux * p.from, y: w.a.y + uy * p.from }, b: { x: w.a.x + ux * p.to, y: w.a.y + uy * p.to }, r: w.thickness / 2 })
    }
  }
  return segs
}

function closestOnSegment(p: Vec2, a: Vec2, b: Vec2): Vec2 {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const l2 = dx * dx + dy * dy
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2))
  return { x: a.x + t * dx, y: a.y + t * dy }
}

/**
 * Bewegt von pos nach next und schiebt die Figur (Kreis mit radius) aus Wänden heraus.
 * Große Schritte werden unterteilt, damit man nicht durch dünne Wände springt.
 */
export function collide(pos: Vec2, next: Vec2, segs: readonly Segment[], radius = 0.22): Vec2 {
  const steps = Math.max(1, Math.ceil(dist(pos, next) / 0.05))
  let p = pos
  for (let s = 1; s <= steps; s++) {
    p = { x: p.x + (next.x - pos.x) / steps, y: p.y + (next.y - pos.y) / steps }
    for (let iter = 0; iter < 3; iter++) {
      for (const seg of segs) {
        const c = closestOnSegment(p, seg.a, seg.b)
        const d = dist(p, c)
        const min = seg.r + radius
        if (d < min) {
          if (d < 1e-9) continue
          p = { x: c.x + ((p.x - c.x) / d) * min, y: c.y + ((p.y - c.y) / d) * min }
        }
      }
    }
  }
  return p
}

/** Blickrichtung als Winkel in der Ebene (0 = Richtung +y im Plan) für die Kamera */
export const headingTo = (from: Vec2, to: Vec2): number => Math.atan2(to.x - from.x, to.y - from.y)

/**
 * Guter Startpunkt in einem Raum: in der Tür stehend mit Blick in den Raum,
 * sonst in einer Ecke mit Blick zur Raummitte.
 */
export function spawnPoint(room: Room, floor: Floor): { pos: Vec2; heading: number } {
  const c = centroid(room.polygon)
  // Punkt sicher im Raum (bei L-Formen liegt der Schwerpunkt mitunter außerhalb)
  const mid2 = labelPoint(room.polygon)
  const inside = (p: Vec2) => pointInPolygon(p, room.polygon)
  // Hohe Möbel (Schrank, Kühlschrank, Stehleuchte) direkt vor der Nase verdecken den Blick in den Raum
  const tall = floor.furniture.filter((f) => f.size.h > 0.9 && pointInPolygon(f.position, room.polygon)).map((f) => footprint(f.position, f.rotation, f.size.w + 0.3, f.size.d + 0.3))
  const blocked = (q: Vec2, h: number) => [0, 0.4, 0.8, 1.2].some((t) => tall.some((fp) => pointInPolygon({ x: q.x + Math.sin(h) * t, y: q.y + Math.cos(h) * t }, fp)))
  let first: { pos: Vec2; heading: number } | undefined
  for (const o of floor.openings) {
    if (o.kind === 'window') continue
    const w = floor.walls.find((x) => x.id === o.wallId)
    if (!w) continue
    const len = dist(w.a, w.b)
    const u = { x: (w.b.x - w.a.x) / len, y: (w.b.y - w.a.y) / len }
    const mid = { x: w.a.x + u.x * o.offset, y: w.a.y + u.y * o.offset }
    for (const side of [1, -1]) {
      const p = { x: mid.x - u.y * side * 0.45, y: mid.y + u.x * side * 0.45 }
      if (!inside(p)) continue
      // Blick in den Raum: zur Raummitte, außer sie liegt schräg hinter der Wand (L-förmige Räume, Garten ums Haus);
      // dann geradeaus von der Tür weg. Ein Stück gehen, damit das offene Türblatt nicht die Sicht verdeckt.
      const into = Math.atan2(-u.y * side, u.x * side)
      const toMid = headingTo(p, mid2)
      const off = Math.atan2(Math.sin(toMid - into), Math.cos(toMid - into))
      const h = Math.abs(off) < Math.PI / 3 ? toMid : into + Math.sign(off) * (Math.PI / 4)
      const step = Math.min(0.75, Math.max(0, dist(p, mid2) - 0.6))
      const at = (st: number, hh: number) => {
        const q = { x: p.x + Math.sin(hh) * st, y: p.y + Math.cos(hh) * st }
        return { pos: inside(q) ? q : p, heading: hh }
      }
      first ??= at(step, h)
      // Freien Blick suchen: erst wie geplant, dann etwas weiter oder kürzer hinein, dann leicht gedreht
      for (const hh of [h, h - 0.5, h + 0.5])
        for (const st of [step, 0.3, 1.2]) {
          const spot = at(st, hh)
          if (!blocked(spot.pos, hh)) return spot
        }
    }
  }
  if (first) return first
  // Ecke mit dem größten Abstand zur Mitte, 35 % zur Mitte hin
  const corner = [...room.polygon].sort((a, b) => dist(b, c) - dist(a, c))[0]
  const p = { x: corner.x + (c.x - corner.x) * 0.35, y: corner.y + (c.y - corner.y) * 0.35 }
  return { pos: inside(p) ? p : c, heading: headingTo(p, c) }
}

/** In welchem Raum steht man gerade? */
export const roomAt = (floor: Floor, p: Vec2): Room | undefined => floor.rooms.find((r) => pointInPolygon(p, r.polygon))

/** Abstand vom Hauspanel, in dem es im Rundgang bedienbar ist (etwa ein Schritt vor dem Standplatz) */
export const PANEL_REACH = 1.2
/** Hier steht man zum Bedienen: 75 cm vor der Wand, Blick aufs Panel */
const PANEL_STAND = 0.75

export interface PanelSpot {
  id: string
  /** Mitte des Panels auf der Wand */
  point: Vec2
  /** Standplatz davor und Blickrichtung zum Panel */
  stand: Vec2
  heading: number
  mountHeight: number
}

/** Hauspanels der Etage mit Standplatz, für den Rundgang (Hingehen und Bedienen) */
export function panelSpots(floor: Floor): PanelSpot[] {
  return floor.fixtures
    .filter((f) => f.kind === 'panel')
    .map((f) => {
      const { point, normal } = fixturePose(floor, f)
      const stand = { x: point.x + normal.x * PANEL_STAND, y: point.y + normal.y * PANEL_STAND }
      return { id: f.id, point, stand, heading: headingTo(stand, point), mountHeight: f.mountHeight }
    })
}

/** Nächstes Hauspanel in Reichweite (und nicht hinter einer Wand, also im selben Raum wie man selbst) */
export function panelInReach(floor: Floor, pos: Vec2, reach = PANEL_REACH): PanelSpot | undefined {
  const here = roomAt(floor, pos)
  return panelSpots(floor)
    .filter((s) => dist(s.point, pos) <= reach && (!here || roomAt(floor, s.stand)?.id === here.id))
    .sort((a, b) => dist(a.point, pos) - dist(b.point, pos))[0]
}

/** Abstand eines Punkts zum Rand eines Vielecks (0 innen) */
function outsideDistance(p: Vec2, poly: readonly Vec2[]): number {
  if (pointInPolygon(p, poly)) return 0
  let best = Infinity
  for (let i = 0; i < poly.length; i++) best = Math.min(best, distToSegment(p, poly[i], poly[(i + 1) % poly.length]))
  return best
}

/**
 * Begehbar: innerhalb eines Raums der Etage (mit etwas Spielraum für Türlaibungen).
 * So läuft man im Garten nicht über das Grundstück hinaus und aus der Haustür nicht ins Leere.
 */
export function walkable(floor: Floor, p: Vec2, slack = 0.3): boolean {
  if (!floor.rooms.length) return true
  return floor.rooms.some((r) => outsideDistance(p, r.polygon) <= slack)
}

/** Schritt nur zulassen, wenn er begehbar endet; sonst entlang einer Achse gleiten */
export function keepWalkable(floor: Floor, before: Vec2, after: Vec2): Vec2 {
  if (walkable(floor, after) || !walkable(floor, before)) return after
  const alongX = { x: after.x, y: before.y }
  if (walkable(floor, alongX)) return alongX
  const alongY = { x: before.x, y: after.y }
  if (walkable(floor, alongY)) return alongY
  return before
}

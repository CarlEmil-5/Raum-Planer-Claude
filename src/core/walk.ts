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
  const blocked = (q: Vec2, h: number, reach = [0, 0.4, 0.8, 1.2]) => reach.some((t) => tall.some((fp) => pointInPolygon({ x: q.x + Math.sin(h) * t, y: q.y + Math.cos(h) * t }, fp)))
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
  // Ohne Tür (Garten, Weide): von einer Ecke aus zur Mitte schauen, 35 % zur Mitte hin.
  // Erst die entfernteste Ecke, dann die anderen, bis nichts Hohes (Baum, Tier, Unterstand) direkt vor der Nase steht.
  const spots = [...room.polygon]
    .sort((a, b) => dist(b, c) - dist(a, c))
    .flatMap((corner) => [0.35, 0.25, 0.45].map((k) => ({ x: corner.x + (c.x - corner.x) * k, y: corner.y + (c.y - corner.y) * k })))
    .filter(inside)
    .map((p) => ({ pos: p, heading: headingTo(p, c) }))
  return spots.find((s) => !blocked(s.pos, s.heading, [0, 0.5, 1, 1.5, 2, 2.5])) ?? spots.find((s) => !blocked(s.pos, s.heading)) ?? spots[0] ?? { pos: c, heading: 0 }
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

/**
 * Weg um Hindernisse herum (Treppen, Becken, Wände) zu einem Ziel: A* auf einem 20-cm-Raster,
 * danach geglättet (Ecken abgekürzt, wo die Sicht frei ist). Liefert Wegpunkte ohne den Start,
 * oder undefined, wenn das Ziel nicht erreichbar ist.
 */
export function findRoute(floor: Floor, segs: readonly Segment[], from: Vec2, to: Vec2, radius = 0.22): Vec2[] | undefined {
  const cell = 0.2
  const free = (p: Vec2) => walkable(floor, p, 0.05) && segs.every((s) => distToSegment(p, s.a, s.b) >= s.r + radius - 0.01)
  const clear = (a: Vec2, b: Vec2) => {
    const n = Math.max(1, Math.ceil(dist(a, b) / 0.08))
    for (let i = 1; i <= n; i++) if (!free({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n })) return false
    return true
  }
  if (clear(from, to)) return [to]
  const pad = 4
  const x0 = Math.min(from.x, to.x) - pad
  const y0 = Math.min(from.y, to.y) - pad
  const nx = Math.ceil((Math.abs(to.x - from.x) + 2 * pad) / cell) + 1
  const ny = Math.ceil((Math.abs(to.y - from.y) + 2 * pad) / cell) + 1
  const at = (i: number, j: number): Vec2 => ({ x: x0 + i * cell, y: y0 + j * cell })
  const ok = new Map<number, boolean>()
  const isFree = (i: number, j: number) => {
    const k = j * nx + i
    let v = ok.get(k)
    if (v === undefined) ok.set(k, (v = i >= 0 && j >= 0 && i < nx && j < ny && free(at(i, j))))
    return v
  }
  const near = (p: Vec2) => {
    // Nächste freie Rasterzelle zu einem Punkt
    const ci = Math.round((p.x - x0) / cell)
    const cj = Math.round((p.y - y0) / cell)
    for (let r = 0; r <= 3; r++)
      for (let di = -r; di <= r; di++)
        for (let dj = -r; dj <= r; dj++) if (Math.max(Math.abs(di), Math.abs(dj)) === r && isFree(ci + di, cj + dj)) return [ci + di, cj + dj] as const
    return undefined
  }
  const s = near(from)
  const g = near(to)
  if (!s || !g) return undefined
  const key = (i: number, j: number) => j * nx + i
  const goal = key(g[0], g[1])
  const cost = new Map<number, number>([[key(s[0], s[1]), 0]])
  const prev = new Map<number, number>()
  const open: [number, number][] = [[dist(at(s[0], s[1]), at(g[0], g[1])), key(s[0], s[1])]]
  const done = new Set<number>()
  let found = false
  while (open.length && done.size < 20000) {
    // Kleinste Schätzung zuerst (kleine Listen, daher einfache Suche)
    let bi = 0
    for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i
    const [, cur] = open.splice(bi, 1)[0]
    if (done.has(cur)) continue
    done.add(cur)
    if (cur === goal) {
      found = true
      break
    }
    const ci = cur % nx
    const cj = Math.floor(cur / nx)
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const ni = ci + di
      const nj = cj + dj
      if (!isFree(ni, nj) || (di && dj && (!isFree(ci + di, cj) || !isFree(ci, cj + dj)))) continue
      const nk = key(ni, nj)
      const c = (cost.get(cur) ?? 0) + (di && dj ? Math.SQRT2 : 1) * cell
      if (c < (cost.get(nk) ?? Infinity)) {
        cost.set(nk, c)
        prev.set(nk, cur)
        open.push([c + dist(at(ni, nj), at(g[0], g[1])), nk])
      }
    }
  }
  if (!found) return undefined
  const cells: Vec2[] = []
  for (let k: number | undefined = goal; k !== undefined; k = prev.get(k)) cells.unshift(at(k % nx, Math.floor(k / nx)))
  const raw = [from, ...cells.slice(1), to]
  // Glätten: von jedem Punkt so weit wie möglich geradeaus
  const route: Vec2[] = []
  let i = 0
  while (i < raw.length - 1) {
    let j = raw.length - 1
    while (j > i + 1 && !clear(raw[i], raw[j])) j--
    route.push(raw[j])
    i = j
  }
  return route
}

/**
 * Guter Standplatz, um etwas (z. B. ein Tier) anzuschauen: bevorzugt vor ihm, in `forward`-Richtung,
 * im selben Raum, frei von Wänden und Hindernissen. Ohne passenden Platz undefined.
 */
export function viewSpot(floor: Floor, segs: readonly Segment[], target: Vec2, forward: Vec2, radius = 0.3): Vec2 | undefined {
  const room = roomAt(floor, target)?.id
  const base = Math.atan2(forward.x, forward.y)
  for (const r of [1.6, 1.35, 1.1, 0.9])
    for (const a of [0, 0.45, -0.45, 0.9, -0.9, 1.4, -1.4]) {
      const p = { x: target.x + Math.sin(base + a) * r, y: target.y + Math.cos(base + a) * r }
      if (!walkable(floor, p, 0.05) || roomAt(floor, p)?.id !== room) continue
      if (segs.every((s) => distToSegment(p, s.a, s.b) >= s.r + radius)) return p
    }
  return undefined
}

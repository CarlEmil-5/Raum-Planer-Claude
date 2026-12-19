import { footprint, isAnimalArt } from './catalog'
import { dist } from './geometry'
import type { Floor, Furniture, Opening, Vec2, Wall } from './model'

/**
 * Passt-Prüfung: findet Möbel, die sich überschneiden, in Wände ragen, Türen blockieren,
 * keinen Platz zum Öffnen haben oder gar nicht erreichbar sind.
 * Reine Logik, alle Längen in Metern.
 */

export type FitSeverity = 'error' | 'warn'
export type FitKind = 'overlap' | 'wall' | 'door' | 'front' | 'reach'

export interface FitIssue {
  /** Stabil für dieselbe Ursache, damit die Liste nicht springt */
  key: string
  kind: FitKind
  severity: FitSeverity
  message: string
  /** Beteiligte Möbel */
  furnitureIds: string[]
  openingId?: string
  /** Stelle im Plan, an die gesprungen werden kann */
  at: Vec2
}

/** Platzbedarf in m, angelehnt an DIN 18011 (Bewegungsflächen in Wohnungen), bewusst etwas großzügig gerundet */
export const FIT_RULES = {
  /** Fläche vor Schränken, Regalen und Küchenzeilen */
  front: 0.7,
  /** Freie Seite neben dem Bett zum Aufstehen */
  bedSide: 0.5,
  /** Breite eines Durchgangs (zweimal Körperradius) */
  passage: 0.6,
  /** Unter diesem Maß gilt eine Überschneidung als Berührung */
  touch: 0.015,
} as const

type Layer = 'floor' | 'wall' | 'top' | 'ceiling' | 'rug'

/** An der Wand hängend, auf anderen Möbeln stehend oder von der Decke hängend */
const WALL = new Set(['tv-wall', 'art', 'mirror', 'curtain', 'wall-cabinet', 'cinema-screen', 'acoustic-panel'])
/** Auf etwas liegend oder sitzend: Hund im Hundebett, Vogel auf Zaun oder Brüstung */
const TOP = new Set(['table-plant', 'monitor', 'desk-lamp', 'bedside-lamp', 'dog', 'bird'])
/**
 * Über dem Boden: Deckenleuchte, Beamer, fliegende Tiere, Lichterkette, Schirm und Baumkronen
 * (unter Krone und Schirm darf etwas stehen, der dünne Stamm zählt nicht als Hindernis)
 */
const CEILING = new Set(['pendant', 'projector', 'bird-flock', 'butterflies', 'string-lights', 'parasol', 'tree', 'apple-tree', 'cherry-tree'])
/** Flach am Boden wie ein Teppich: Rasenstück, Trittsteine, Blumenwiese */
const FLAT = new Set(['rug', 'lawn', 'path', 'flowers'])
/** Braucht Platz davor zum Öffnen oder Benutzen */
const FRONT = new Set(['wardrobe', 'shelf', 'counter', 'stove', 'kitchen-sink', 'tall', 'sideboard'])
const TABLES = new Set(['table', 'desk', 'round-table'])

export function layerOf(shape: string): Layer {
  if (FLAT.has(shape)) return 'rug'
  if (WALL.has(shape) || isAnimalArt(shape)) return 'wall'
  if (TOP.has(shape)) return 'top'
  if (CEILING.has(shape)) return 'ceiling'
  return 'floor'
}

/** Stühle dürfen unter Tische geschoben werden, Teppiche liegen unter allem */
function mayOverlap(a: Furniture, b: Furniture): boolean {
  return (a.shape === 'chair' && TABLES.has(b.shape)) || (b.shape === 'chair' && TABLES.has(a.shape))
}

// ---------- Geometrie: Rechtecke beliebiger Lage ----------

type Poly = Vec2[]

const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y })
const dot = (a: Vec2, b: Vec2) => a.x * b.x + a.y * b.y

/** Eindringtiefe zweier konvexer Vielecke (Trennachsen-Test). 0 = berühren sich nicht. */
export function penetration(a: Poly, b: Poly): number {
  let min = Infinity
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const e = sub(poly[(i + 1) % poly.length], poly[i])
      const len = Math.hypot(e.x, e.y)
      if (len < 1e-9) continue
      const n = { x: -e.y / len, y: e.x / len }
      const pa = a.map((p) => dot(p, n))
      const pb = b.map((p) => dot(p, n))
      const overlap = Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb))
      if (overlap <= 0) return 0
      min = Math.min(min, overlap)
    }
  }
  return min
}

function rect(center: Vec2, u: Vec2, halfLen: number, halfDepth: number): Poly {
  const n = { x: -u.y, y: u.x }
  return [
    { x: center.x - u.x * halfLen - n.x * halfDepth, y: center.y - u.y * halfLen - n.y * halfDepth },
    { x: center.x + u.x * halfLen - n.x * halfDepth, y: center.y + u.y * halfLen - n.y * halfDepth },
    { x: center.x + u.x * halfLen + n.x * halfDepth, y: center.y + u.y * halfLen + n.y * halfDepth },
    { x: center.x - u.x * halfLen + n.x * halfDepth, y: center.y - u.y * halfLen + n.y * halfDepth },
  ]
}

const shapeOf = (f: Furniture): Poly => footprint(f.position, f.rotation, f.size.w, f.size.d)

/** Richtung der Vorderseite (lokal +z) und der Breite (lokal +x) im Plan */
function axes(f: Furniture) {
  const a = (f.rotation * Math.PI) / 180
  return { right: { x: Math.cos(a), y: Math.sin(a) }, front: { x: -Math.sin(a), y: Math.cos(a) } }
}

/** Streifen vor einer Seite des Möbels */
function strip(f: Furniture, side: 'front' | 'left' | 'right', depth: number): Poly {
  const { right, front } = axes(f)
  const { w, d } = f.size
  if (side === 'front') {
    const c = { x: f.position.x + front.x * (d / 2 + depth / 2), y: f.position.y + front.y * (d / 2 + depth / 2) }
    return rect(c, right, w / 2, depth / 2)
  }
  // Seitlich nur der vordere Teil (beim Bett das Fußende): am Kopfende stehen oft Nachttische
  const s = side === 'right' ? 1 : -1
  const len = d * 0.6
  const along = d / 2 - len / 2
  const c = { x: f.position.x + right.x * s * (w / 2 + depth / 2) + front.x * along, y: f.position.y + right.y * s * (w / 2 + depth / 2) + front.y * along }
  return rect(c, front, len / 2, depth / 2)
}

/** Wandabschnitte ohne Türen und Durchgänge als Rechtecke */
function wallRects(floor: Floor): { wall: Wall; poly: Poly }[] {
  const out: { wall: Wall; poly: Poly }[] = []
  for (const w of floor.walls) {
    const len = dist(w.a, w.b)
    if (len < 1e-6) continue
    const u = { x: (w.b.x - w.a.x) / len, y: (w.b.y - w.a.y) / len }
    const gaps = floor.openings
      .filter((o) => o.wallId === w.id && o.kind !== 'window')
      .map((o) => [o.offset - o.width / 2, o.offset + o.width / 2] as const)
      .sort((p, q) => p[0] - q[0])
    let from = 0
    for (const [g0, g1] of [...gaps, [len, len] as const]) {
      const to = Math.max(from, Math.min(len, g0))
      if (to - from > 1e-3) {
        const mid = (from + to) / 2
        out.push({ wall: w, poly: rect({ x: w.a.x + u.x * mid, y: w.a.y + u.y * mid }, u, (to - from) / 2, w.thickness / 2) })
      }
      from = Math.max(from, g1)
    }
  }
  return out
}

/** Fläche, die ein Türblatt beim Öffnen überstreicht (Quadrat auf der Aufschlagseite), und der Durchgang dahinter */
function doorZones(floor: Floor, o: Opening): { swing: Poly; passage: Poly; center: Vec2 } | null {
  const w = floor.walls.find((x) => x.id === o.wallId)
  if (!w) return null
  const len = dist(w.a, w.b)
  if (len < 1e-6) return null
  const u = { x: (w.b.x - w.a.x) / len, y: (w.b.y - w.a.y) / len }
  const n = { x: -u.y, y: u.x }
  const c = { x: w.a.x + u.x * o.offset, y: w.a.y + u.y * o.offset }
  const t = w.thickness / 2
  // Gleiche Aufschlagseite wie im Plan und in 3D: zur Normalen n hin
  const swingDepth = o.kind === 'door' ? o.width : FIT_RULES.passage
  const half = o.width / 2 - 0.02
  let swing: Poly
  if (o.kind === 'door') {
    // Viertelkreis um das Band (Anschlag bei offset − width/2, wie im Plan), als Vieleck
    const hinge = { x: c.x - (u.x * o.width) / 2 + n.x * t, y: c.y - (u.y * o.width) / 2 + n.y * t }
    const r = o.width - 0.02
    swing = [hinge]
    for (let k = 0; k <= 8; k++) {
      const a = (k / 8) * (Math.PI / 2)
      swing.push({ x: hinge.x + r * (Math.cos(a) * u.x + Math.sin(a) * n.x), y: hinge.y + r * (Math.cos(a) * u.y + Math.sin(a) * n.y) })
    }
  } else swing = rect({ x: c.x + n.x * (t + swingDepth / 2), y: c.y + n.y * (t + swingDepth / 2) }, u, half, swingDepth / 2 - 0.01)
  const passage = rect({ x: c.x - n.x * (t + FIT_RULES.passage / 2), y: c.y - n.y * (t + FIT_RULES.passage / 2) }, u, half, FIT_RULES.passage / 2 - 0.01)
  return { swing, passage, center: c }
}

const centerOf = (ps: Poly): Vec2 => ({ x: ps.reduce((s, p) => s + p.x, 0) / ps.length, y: ps.reduce((s, p) => s + p.y, 0) / ps.length })
const cm = (m: number) => `${Math.round(m * 100)} cm`

// ---------- Erreichbarkeit über ein Raster ----------

const CELL = 0.1

interface Grid {
  x0: number
  y0: number
  nx: number
  ny: number
  free: Uint8Array
  reach: Uint8Array
}

function pointInPoly(p: Vec2, poly: Poly): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]
    const b = poly[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

/** Abstand eines Punkts zu einem konvexen Vieleck (0 innen) */
function distToPoly(p: Vec2, poly: Poly): number {
  if (pointInPoly(p, poly)) return 0
  let best = Infinity
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    const ab = sub(b, a)
    const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
    best = Math.min(best, Math.hypot(p.x - (a.x + ab.x * t), p.y - (a.y + ab.y * t)))
  }
  return best
}

/**
 * Wo kann ein Mensch (Durchmesser 60 cm) stehen, und welche dieser Stellen erreicht er von einer Tür aus?
 * Hindernisse sind Wände und Möbel auf dem Boden.
 */
function buildGrid(floor: Floor, obstacles: Poly[]): Grid | null {
  const pts = floor.rooms.flatMap((r) => r.polygon)
  if (!pts.length) return null
  const minX = Math.min(...pts.map((p) => p.x)) - 0.5
  const minY = Math.min(...pts.map((p) => p.y)) - 0.5
  const nx = Math.ceil((Math.max(...pts.map((p) => p.x)) + 0.5 - minX) / CELL)
  const ny = Math.ceil((Math.max(...pts.map((p) => p.y)) + 0.5 - minY) / CELL)
  if (nx * ny > 400_000) return null
  const r = FIT_RULES.passage / 2 - 0.02
  const free = new Uint8Array(nx * ny)
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const p = { x: minX + (i + 0.5) * CELL, y: minY + (j + 0.5) * CELL }
      if (!floor.rooms.some((room) => pointInPoly(p, room.polygon))) continue
      if (obstacles.some((o) => distToPoly(p, o) < r)) continue
      free[j * nx + i] = 1
    }
  // Startpunkte: freie Zellen an Haustüren (Türen, hinter denen kein Raum liegt).
  // Gibt es keine, gilt die größte zusammenhängende freie Fläche als Zugang.
  const reach = new Uint8Array(nx * ny)
  const queue: number[] = []
  const cellAt = (i: number, j: number): Vec2 => ({ x: minX + (i + 0.5) * CELL, y: minY + (j + 0.5) * CELL })
  const inAnyRoom = (p: Vec2) => floor.rooms.some((room) => pointInPoly(p, room.polygon))
  for (const o of floor.openings) {
    if (o.kind === 'window') continue
    const w = floor.walls.find((x) => x.id === o.wallId)
    const z = doorZones(floor, o)
    if (!w || !z) continue
    const len = dist(w.a, w.b)
    const n = { x: -(w.b.y - w.a.y) / len, y: (w.b.x - w.a.x) / len }
    const k = w.thickness / 2 + 0.3
    const outsideA = !inAnyRoom({ x: z.center.x + n.x * k, y: z.center.y + n.y * k })
    const outsideB = !inAnyRoom({ x: z.center.x - n.x * k, y: z.center.y - n.y * k })
    if (outsideA === outsideB) continue
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const c = j * nx + i
        if (free[c] && !reach[c] && dist(cellAt(i, j), z.center) < o.width / 2 + w.thickness / 2 + 0.35) {
          reach[c] = 1
          queue.push(c)
        }
      }
  }
  if (!queue.length) {
    // größte Zusammenhangskomponente suchen
    const comp = new Int32Array(nx * ny).fill(-1)
    let best = -1
    let bestSize = 0
    let id = 0
    for (let c0 = 0; c0 < nx * ny; c0++) {
      if (!free[c0] || comp[c0] >= 0) continue
      const st = [c0]
      comp[c0] = id
      let size = 0
      while (st.length) {
        const c = st.pop()!
        size++
        const i = c % nx
        const j = (c - i) / nx
        for (const [a, b] of [
          [i + 1, j],
          [i - 1, j],
          [i, j + 1],
          [i, j - 1],
        ]) {
          if (a < 0 || b < 0 || a >= nx || b >= ny) continue
          const m = b * nx + a
          if (free[m] && comp[m] < 0) {
            comp[m] = id
            st.push(m)
          }
        }
      }
      if (size > bestSize) {
        bestSize = size
        best = id
      }
      id++
    }
    for (let c = 0; c < nx * ny; c++) if (comp[c] === best && best >= 0) reach[c] = 1
  }
  while (queue.length) {
    const k = queue.pop()!
    const i = k % nx
    const j = (k - i) / nx
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const a = i + di
      const b = j + dj
      if (a < 0 || b < 0 || a >= nx || b >= ny) continue
      const m = b * nx + a
      if (free[m] && !reach[m]) {
        reach[m] = 1
        queue.push(m)
      }
    }
  }
  return { x0: minX, y0: minY, nx, ny, free, reach }
}

/** Gibt es eine erreichbare Stehfläche, die das Vieleck höchstens `within` entfernt berührt? */
function reachable(g: Grid, poly: Poly, within: number): boolean {
  const xs = poly.map((p) => p.x)
  const ys = poly.map((p) => p.y)
  const i0 = Math.max(0, Math.floor((Math.min(...xs) - within - g.x0) / CELL))
  const i1 = Math.min(g.nx - 1, Math.ceil((Math.max(...xs) + within - g.x0) / CELL))
  const j0 = Math.max(0, Math.floor((Math.min(...ys) - within - g.y0) / CELL))
  const j1 = Math.min(g.ny - 1, Math.ceil((Math.max(...ys) + within - g.y0) / CELL))
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      if (!g.reach[j * g.nx + i]) continue
      if (distToPoly({ x: g.x0 + (i + 0.5) * CELL, y: g.y0 + (j + 0.5) * CELL }, poly) <= within) return true
    }
  return false
}

/** Gibt es im Raum überhaupt eine von einer Tür aus erreichbare Stehfläche? */
function roomReached(g: Grid, poly: Poly): boolean {
  for (let j = 0; j < g.ny; j++)
    for (let i = 0; i < g.nx; i++) if (g.reach[j * g.nx + i] && pointInPoly({ x: g.x0 + (i + 0.5) * CELL, y: g.y0 + (j + 0.5) * CELL }, poly)) return true
  return false
}

// ---------- Prüfung ----------

export function checkFit(floor: Floor): FitIssue[] {
  const issues: FitIssue[] = []
  const items = floor.furniture
  const floorItems = items.filter((f) => layerOf(f.shape) === 'floor')
  const polys = new Map(items.map((f) => [f.id, shapeOf(f)]))
  const walls = wallRects(floor)

  // 1. Möbel überschneiden sich
  for (let i = 0; i < floorItems.length; i++)
    for (let j = i + 1; j < floorItems.length; j++) {
      const a = floorItems[i]
      const b = floorItems[j]
      if (mayOverlap(a, b)) continue
      const p = penetration(polys.get(a.id)!, polys.get(b.id)!)
      if (p > FIT_RULES.touch)
        issues.push({
          key: `overlap:${[a.id, b.id].sort().join(':')}`,
          kind: 'overlap',
          severity: 'error',
          message: `${a.name} und ${b.name} überschneiden sich um ${cm(p)}`,
          furnitureIds: [a.id, b.id],
          at: centerOf([a.position, b.position]),
        })
    }

  // 2. Möbel ragen in eine Wand (Wandmöbel dürfen bündig anliegen)
  for (const f of items) {
    const layer = layerOf(f.shape)
    if (layer === 'ceiling' || layer === 'top') continue
    const tol = layer === 'wall' ? 0.03 : FIT_RULES.touch
    let worst = 0
    for (const w of walls) worst = Math.max(worst, penetration(polys.get(f.id)!, w.poly))
    if (worst > tol)
      issues.push({ key: `wall:${f.id}`, kind: 'wall', severity: 'error', message: `${f.name} ragt ${cm(worst)} in eine Wand`, furnitureIds: [f.id], at: f.position })
  }

  // 3. Türen: Aufschlag und Durchgang müssen frei sein
  for (const o of floor.openings) {
    if (o.kind === 'window') continue
    const z = doorZones(floor, o)
    if (!z) continue
    const blocking = floorItems.filter((f) => penetration(polys.get(f.id)!, z.swing) > FIT_RULES.touch || penetration(polys.get(f.id)!, z.passage) > FIT_RULES.touch)
    if (blocking.length) {
      issues.push({
        key: `door:${o.id}`,
        kind: 'door',
        severity: 'error',
        message: `${blocking.map((f) => f.name).join(', ')} ${blocking.length > 1 ? 'blockieren' : 'blockiert'} ${o.kind === 'door' ? 'die Tür beim Öffnen' : 'den Durchgang'}`,
        furnitureIds: blocking.map((f) => f.id),
        openingId: o.id,
        at: z.center,
      })
    }
  }

  // 4. Platz vor Schränken und neben dem Bett
  const solid = [...walls.map((w) => w.poly), ...floorItems.map((f) => polys.get(f.id)!)]
  const freeDepth = (f: Furniture, side: 'front' | 'left' | 'right', need: number) => {
    // größte freie Tiefe in 5-cm-Schritten bis `need`
    const own = polys.get(f.id)!
    const others = solid.filter((s) => s !== own)
    for (let d = 0.05; d <= need + 1e-9; d += 0.05) {
      const s = strip(f, side, d)
      if (others.some((o) => penetration(s, o) > FIT_RULES.touch)) return d - 0.05
    }
    return need
  }
  for (const f of floorItems) {
    if (FRONT.has(f.shape)) {
      const d = freeDepth(f, 'front', FIT_RULES.front)
      if (d < FIT_RULES.front)
        issues.push({
          key: `front:${f.id}`,
          kind: 'front',
          severity: 'warn',
          message: `Vor ${f.name} sind nur ${cm(d)} frei, zum Öffnen und Davorstehen braucht es ${cm(FIT_RULES.front)}`,
          furnitureIds: [f.id],
          at: f.position,
        })
    }
    if (f.shape === 'bed') {
      const best = Math.max(freeDepth(f, 'left', FIT_RULES.bedSide), freeDepth(f, 'right', FIT_RULES.bedSide))
      if (best < FIT_RULES.bedSide)
        issues.push({
          key: `front:${f.id}`,
          kind: 'front',
          severity: 'warn',
          message: `Neben ${f.name} sind höchstens ${cm(best)} frei, zum Aufstehen braucht es mindestens ${cm(FIT_RULES.bedSide)} an einer Seite`,
          furnitureIds: [f.id],
          at: f.position,
        })
    }
  }

  // 5. Erreichbarkeit: Kommt man von einer Tür aus an jedes Möbel heran?
  // Stühle schiebt man beiseite, sie versperren keinen Weg
  const grid = buildGrid(floor, [...walls.map((w) => w.poly), ...floorItems.filter((f) => f.shape !== 'chair').map((f) => polys.get(f.id)!)])
  if (grid && grid.reach.some((v) => v)) {
    // Stühle werden vom Tisch weggezogen, sie müssen nicht selbst erreichbar sein
    const cut = floorItems.filter((f) => f.shape !== 'chair' && !reachable(grid, polys.get(f.id)!, 0.45))
    // Pro Raum zusammenfassen: ist alles darin abgeschnitten, ist der Raum selbst nicht erreichbar
    const byRoom = new Map<string, Furniture[]>()
    for (const f of cut) {
      const room = floor.rooms.find((r) => pointInPoly(f.position, r.polygon))
      const k = room?.id ?? ''
      byRoom.set(k, [...(byRoom.get(k) ?? []), f])
    }
    for (const [roomId, list] of byRoom) {
      const room = floor.rooms.find((r) => r.id === roomId)
      if (room && list.length >= 2 && !roomReached(grid, room.polygon)) {
        issues.push({
          key: `reach-room:${room.id}`,
          kind: 'reach',
          severity: 'warn',
          message: `${room.name} ist von keiner Tür aus erreichbar (kein ${cm(FIT_RULES.passage)} breiter Weg)`,
          furnitureIds: list.map((f) => f.id),
          at: list[0].position,
        })
        continue
      }
      for (const f of list)
        issues.push({ key: `reach:${f.id}`, kind: 'reach', severity: 'warn', message: `Kein ${cm(FIT_RULES.passage)} breiter Weg zu ${f.name}`, furnitureIds: [f.id], at: f.position })
    }
  }

  const order: Record<FitKind, number> = { door: 0, overlap: 1, wall: 2, reach: 3, front: 4 }
  return issues.sort((a, b) => order[a.kind] - order[b.kind] || a.message.localeCompare(b.message, 'de'))
}

const cache = new WeakMap<Floor, FitIssue[]>()

/** Wie checkFit, merkt sich das Ergebnis je Etagen-Objekt (Etagen sind unveränderlich) */
export function checkFitCached(floor: Floor): FitIssue[] {
  let r = cache.get(floor)
  if (!r) {
    r = checkFit(floor)
    cache.set(floor, r)
  }
  return r
}

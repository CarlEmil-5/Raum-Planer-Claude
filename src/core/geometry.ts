import type { Vec2 } from './model'

export const dist = (p: Vec2, q: Vec2): number => Math.hypot(q.x - p.x, q.y - p.y)

export const snapToGrid = (p: Vec2, step: number): Vec2 => ({
  x: Math.round(p.x / step) * step,
  y: Math.round(p.y / step) * step,
})

/** Rastet auf den nächsten Punkt ein, wenn er näher als die Toleranz liegt. */
export function snapToPoints(p: Vec2, points: readonly Vec2[], tolerance: number): Vec2 | null {
  let best: Vec2 | null = null
  let bestD = tolerance
  for (const q of points) {
    const d = dist(p, q)
    if (d <= bestD) {
      best = q
      bestD = d
    }
  }
  return best
}

/** Begrenzt die Richtung von a nach p auf Vielfache von stepDeg (z. B. 45°), Länge bleibt erhalten. */
export function snapAngle(a: Vec2, p: Vec2, stepDeg = 45): Vec2 {
  const len = dist(a, p)
  if (len === 0) return p
  const step = (stepDeg * Math.PI) / 180
  const ang = Math.round(Math.atan2(p.y - a.y, p.x - a.x) / step) * step
  return { x: a.x + Math.cos(ang) * len, y: a.y + Math.sin(ang) * len }
}

/** Verschiebt b so, dass die Strecke a→b die gewünschte Länge hat. Richtung bleibt gleich. */
export function setLength(a: Vec2, b: Vec2, length: number): Vec2 {
  const len = dist(a, b)
  if (len === 0) return { x: a.x + length, y: a.y }
  const k = length / len
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }
}

/** Fläche eines Polygons in m² (Gaußsche Trapezformel), immer positiv. */
export function polygonArea(poly: readonly Vec2[]): number {
  let s = 0
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]
    const q = poly[(i + 1) % poly.length]
    s += p.x * q.y - q.x * p.y
  }
  return Math.abs(s) / 2
}

export function centroid(poly: readonly Vec2[]): Vec2 {
  const n = poly.length
  return {
    x: poly.reduce((s, p) => s + p.x, 0) / n,
    y: poly.reduce((s, p) => s + p.y, 0) / n,
  }
}

/** Kürzester Abstand von p zur Strecke a–b. */
export function distToSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const l2 = dx * dx + dy * dy
  if (l2 === 0) return dist(p, a)
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2))
  return dist(p, { x: a.x + t * dx, y: a.y + t * dy })
}

/** Längenangabe für die Anzeige: unter 10 m in cm, sonst in m mit zwei Nachkommastellen. */
export function formatLength(m: number): string {
  if (Math.abs(m) < 10) return `${Math.round(m * 100)} cm`
  return `${m.toFixed(2).replace('.', ',')} m`
}

export function formatArea(m2: number): string {
  return `${m2.toFixed(2).replace('.', ',')} m²`
}

/** Liegt p im Polygon? (Strahlverfahren) */
export function pointInPolygon(p: Vec2, poly: readonly Vec2[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]
    const b = poly[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

/** Projektion von p auf die Strecke a–b: Abstand entlang der Strecke (m, begrenzt) und seitlicher Abstand. */
export function projectOnSegment(p: Vec2, a: Vec2, b: Vec2): { along: number; dist: number; length: number } {
  const length = dist(a, b)
  if (length === 0) return { along: 0, dist: dist(p, a), length }
  const ux = (b.x - a.x) / length
  const uy = (b.y - a.y) / length
  const along = Math.max(0, Math.min(length, (p.x - a.x) * ux + (p.y - a.y) * uy))
  return { along, dist: dist(p, { x: a.x + ux * along, y: a.y + uy * along }), length }
}

export const samePoint = (p: Vec2, q: Vec2, eps = 1e-6): boolean => Math.abs(p.x - q.x) < eps && Math.abs(p.y - q.y) < eps

export interface WallPiece {
  /** Anfang und Ende entlang der Wand in m */
  from: number
  to: number
  /** Unter- und Oberkante in m über Fußboden */
  bottom: number
  top: number
}

/**
 * Zerlegt eine Wand mit Öffnungen in massive Quader (für 3D): Wandstücke zwischen den Öffnungen,
 * Brüstung unter Fenstern und Sturz über Türen und Fenstern. Öffnungen werden auf die Wand begrenzt.
 */
export function wallPieces(
  length: number,
  height: number,
  openings: readonly { offset: number; width: number; sill: number; height: number }[],
): WallPiece[] {
  const holes = openings
    .map((o) => {
      const from = Math.max(0, o.offset - o.width / 2)
      const to = Math.min(length, o.offset + o.width / 2)
      const bottom = Math.min(height, Math.max(0, o.sill))
      const top = Math.min(height, bottom + o.height)
      return { from, to, bottom, top }
    })
    .filter((o) => o.to - o.from > 1e-6 && o.top - o.bottom > 1e-6)
    .sort((a, b) => a.from - b.from)

  const pieces: WallPiece[] = []
  let cursor = 0
  for (const o of holes) {
    const from = Math.max(o.from, cursor)
    if (from > cursor + 1e-6) pieces.push({ from: cursor, to: from, bottom: 0, top: height })
    if (o.to > from + 1e-6) {
      if (o.bottom > 1e-6) pieces.push({ from, to: o.to, bottom: 0, top: o.bottom })
      if (o.top < height - 1e-6) pieces.push({ from, to: o.to, bottom: o.top, top: height })
    }
    cursor = Math.max(cursor, o.to)
  }
  if (cursor < length - 1e-6) pieces.push({ from: cursor, to: length, bottom: 0, top: height })
  return pieces
}

/** Begrenzungsrahmen einer Punktmenge, oder null bei leerer Menge. */
export function bounds(points: readonly Vec2[]): { min: Vec2; max: Vec2 } | null {
  if (!points.length) return null
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const p of points) {
    minX = Math.min(minX, p.x)
    minY = Math.min(minY, p.y)
    maxX = Math.max(maxX, p.x)
    maxY = Math.max(maxY, p.y)
  }
  return { min: { x: minX, y: minY }, max: { x: maxX, y: maxY } }
}

/**
 * Gute Stelle für die Beschriftung eines Raums: der Schwerpunkt, wenn er gut im Raum liegt,
 * sonst der Punkt im Raum mit dem größten Abstand zu den Rändern (z. B. bei L-förmigen Gärten um das Haus).
 */
export function labelPoint(poly: readonly Vec2[]): Vec2 {
  const c = centroid(poly)
  const n = poly.length
  const edge = (p: Vec2) => Math.min(...poly.map((a, i) => distToSegment(p, a, poly[(i + 1) % n])))
  const b = bounds(poly)
  if (!b || n < 3) return c
  const size = Math.min(b.max.x - b.min.x, b.max.y - b.min.y)
  if (pointInPolygon(c, poly) && edge(c) >= size * 0.25) return c
  const step = Math.max(b.max.x - b.min.x, b.max.y - b.min.y) / 48
  let best = c
  let bestD = pointInPolygon(c, poly) ? edge(c) : -1
  for (let x = b.min.x + step / 2; x < b.max.x; x += step)
    for (let y = b.min.y + step / 2; y < b.max.y; y += step) {
      const p = { x, y }
      if (!pointInPolygon(p, poly)) continue
      // Gleich gute Stellen: die näher am Schwerpunkt
      const d = edge(p) - dist(p, c) * 1e-3
      if (d > bestD) {
        bestD = d
        best = p
      }
    }
  return best
}

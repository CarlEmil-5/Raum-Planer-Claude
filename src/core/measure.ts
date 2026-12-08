import { footprint } from './catalog'
import { dist } from './geometry'
import type { Floor, Vec2 } from './model'

/**
 * Fang für das Messwerkzeug: Ecken (Wandenden, Raumecken, Möbelecken) vor Kanten
 * (Wandoberflächen beidseitig, Möbelkanten). So misst man lichte Maße von Wand zu Wand.
 */
export interface MeasureSnap {
  point: Vec2
  kind: 'corner' | 'edge' | 'free'
}

function projectClamped(p: Vec2, a: Vec2, b: Vec2): Vec2 {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const l2 = dx * dx + dy * dy
  if (l2 < 1e-12) return a
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2))
  return { x: a.x + dx * t, y: a.y + dy * t }
}

/** Kanten und Ecken, an denen gefangen werden kann */
export function measureTargets(floor: Floor): { corners: Vec2[]; edges: [Vec2, Vec2][] } {
  const corners: Vec2[] = []
  const edges: [Vec2, Vec2][] = []
  for (const w of floor.walls) {
    const len = dist(w.a, w.b)
    if (len < 1e-6) continue
    const n = { x: (-(w.b.y - w.a.y) / len) * (w.thickness / 2), y: ((w.b.x - w.a.x) / len) * (w.thickness / 2) }
    for (const s of [1, -1]) {
      const a = { x: w.a.x + n.x * s, y: w.a.y + n.y * s }
      const b = { x: w.b.x + n.x * s, y: w.b.y + n.y * s }
      edges.push([a, b])
      corners.push(a, b)
    }
  }
  for (const r of floor.rooms) {
    corners.push(...r.polygon)
    r.polygon.forEach((p, i) => edges.push([p, r.polygon[(i + 1) % r.polygon.length]]))
  }
  for (const f of floor.furniture) {
    if (f.shape === 'rug') continue
    const fp = footprint(f.position, f.rotation, f.size.w, f.size.d)
    corners.push(...fp)
    fp.forEach((p, i) => edges.push([p, fp[(i + 1) % fp.length]]))
  }
  return { corners, edges }
}

export function snapMeasure(p: Vec2, targets: { corners: Vec2[]; edges: [Vec2, Vec2][] }, tolerance: number): MeasureSnap {
  let best: Vec2 | null = null
  let bestD = tolerance * 0.7 // Ecken etwas enger fangen, damit Kanten erreichbar bleiben
  for (const c of targets.corners) {
    const d = dist(p, c)
    if (d < bestD) {
      bestD = d
      best = c
    }
  }
  if (best) return { point: best, kind: 'corner' }
  bestD = tolerance
  for (const [a, b] of targets.edges) {
    const q = projectClamped(p, a, b)
    const d = dist(p, q)
    if (d < bestD) {
      bestD = d
      best = q
    }
  }
  return best ? { point: best, kind: 'edge' } : { point: p, kind: 'free' }
}

/** Gesamtlänge eines Messzugs */
export const pathLength = (pts: readonly Vec2[]): number => pts.slice(1).reduce((s, p, i) => s + dist(pts[i], p), 0)

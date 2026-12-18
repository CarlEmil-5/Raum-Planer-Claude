import { isStairs, stairRisers } from './catalog'
import { pointInPolygon } from './geometry'
import type { Floor, Furniture, Home, Vec2 } from './model'
import { floorAbove, floorBelow, localToPlan, POOL_RIM, spiralSweep } from './structures'

/**
 * Begehbare Wege mit Höhe: Treppen hoch und runter und die Stufen in den Pool.
 * Im Rundgang läuft man auf einem solchen Weg Stufe für Stufe; die Augenhöhe folgt den Stufen.
 * Reine Geometrie in Plankoordinaten, damit sie ohne Browser getestet werden kann.
 */

/** Stufen in den Pool: Anzahl der Stufen (Trittflächen) und Tiefe einer Stufe in m */
export const POOL_STEPS = { count: 4, tread: 0.32 }
/** Raum für die Abdeckungsrolle am Kopfende des Pools in m */
export const POOL_HOUSING = 0.5

/** Wo man an einem Ende eines Wegs ankommt */
export type PathEnd = { kind: 'floor'; floorId: string } | { kind: 'basin'; basinId: string }

export interface WalkLink {
  id: string
  /** Möbel, zu dem der Weg gehört (Treppe oder Pool) */
  itemId: string
  kind: 'stairs' | 'pool'
  /** Abgetastete Punkte im Plan, Höhe der Lauffläche je Punkt (relativ zur unteren Etage bzw. zum Gelände) */
  points: Vec2[]
  heights: number[]
  /** Weglänge bis zu jedem Punkt */
  cum: number[]
  length: number
  /** Versatz der Höhen gegenüber der Etage, auf der man gerade ist (oben auf der Treppe negativ) */
  base: number
  /** Ende bei s = 0 und bei s = length */
  start: PathEnd
  end: PathEnd
}

/** Bereich, in dem man tiefer steht (Poolbecken): Begrenzung und Höhe der Lauffläche */
export interface Basin {
  id: string
  /** Bodenhöhe relativ zur Etage (negativ) */
  depth: number
  polygon: Vec2[]
  /** Hält einen Punkt im Becken (mit Abstand zu den Wänden) */
  clamp: (p: Vec2) => Vec2
}

const STEP = 0.02

/** Weg aus Stützpunkten; Höhe je Punkt aus einer Funktion des Stützpunkts */
function sample(legs: { from: Vec2; to: Vec2 }[], height: (p: Vec2, leg: number, t: number) => number): Pick<WalkLink, 'points' | 'heights' | 'cum' | 'length'> {
  const points: Vec2[] = []
  const heights: number[] = []
  const cum: number[] = []
  let total = 0
  legs.forEach((leg, li) => {
    const len = Math.hypot(leg.to.x - leg.from.x, leg.to.y - leg.from.y)
    const n = Math.max(1, Math.ceil(len / STEP))
    for (let i = li === 0 ? 0 : 1; i <= n; i++) {
      const t = i / n
      const p = { x: leg.from.x + (leg.to.x - leg.from.x) * t, y: leg.from.y + (leg.to.y - leg.from.y) * t }
      if (points.length) total += Math.hypot(p.x - points[points.length - 1].x, p.y - points[points.length - 1].y)
      points.push(p)
      heights.push(height(p, li, t))
      cum.push(total)
    }
  })
  return { points, heights, cum, length: total }
}

/** Ins lokale System eines Möbels (x = Breite, z = Tiefe) */
export function planToLocal(f: Pick<Furniture, 'position' | 'rotation'>, p: Vec2): { x: number; z: number } {
  const a = (f.rotation * Math.PI) / 180
  const dx = p.x - f.position.x
  const dy = p.y - f.position.y
  return { x: dx * Math.cos(a) + dy * Math.sin(a), z: -dx * Math.sin(a) + dy * Math.cos(a) }
}

/** Abstand der Laufpunkte vor der untersten und hinter der obersten Stufe */
const LANDING = 0.45

/** Gehweg über eine Treppe von unten (s = 0) nach oben; Höhen von 0 bis zur Treppenhöhe */
export function stairWalk(f: Furniture, rise = f.size.h): Pick<WalkLink, 'points' | 'heights' | 'cum' | 'length'> {
  const h = f.size.h
  if (f.shape === 'spiral-stairs') {
    const R = f.size.w / 2
    const { start, end, steps } = spiralSweep(f)
    const a = (end - start) / steps
    const step = h / (steps + 1)
    // Lauflinie etwa in der Mitte der Stufen, dort sind sie bequem breit
    const rp = R * 0.6
    const at = (th: number, r: number) => localToPlan(f, Math.sin(th) * r, Math.cos(th) * r)
    const enter = start - 0.3
    const leave = end - a / 2
    const arc = Array.from({ length: 41 }, (_, i) => at(enter + ((leave - enter) * i) / 40, rp))
    const legs = [{ from: at(enter, R + LANDING), to: arc[0] }, ...arc.slice(1).map((p, i) => ({ from: arc[i], to: p })), { from: arc[arc.length - 1], to: at(leave, R + LANDING) }]
    return sample(legs, (p) => {
      const l = planToLocal(f, p)
      const r = Math.hypot(l.x, l.z)
      let th = Math.atan2(l.x, l.z)
      if (th < start - 0.5) th += Math.PI * 2
      if (r > R + 0.01) return th > (start + end) / 2 ? rise : 0
      if (th < start) return 0
      const i = Math.min(steps - 1, Math.floor((th - start) / a))
      return (i + 1) * step
    })
  }
  const { d } = f.size
  const n = stairRisers(h)
  const g = d / (n - 1)
  const step = h / n
  return sample([{ from: localToPlan(f, 0, d / 2 + LANDING), to: localToPlan(f, 0, -d / 2 - LANDING) }], (p) => {
    const z = planToLocal(f, p).z
    if (z > d / 2) return 0
    if (z < -d / 2) return rise
    return (Math.min(n - 2, Math.floor((d / 2 - z) / g)) + 1) * step
  })
}

/** Stufen in den Pool am Ende gegenüber der Abdeckungsrolle: vom Rand (s = 0) bis auf den Beckenboden */
export function poolWalk(f: Furniture): Pick<WalkLink, 'points' | 'heights' | 'cum' | 'length'> {
  const iw = f.size.w - 2 * POOL_RIM
  const depth = f.size.h
  const { count, tread } = POOL_STEPS
  const rise = depth / (count + 1)
  const edge = iw / 2
  return sample([{ from: localToPlan(f, edge + LANDING - 0.05, 0), to: localToPlan(f, edge - count * tread - 0.4, 0) }], (p) => {
    const x = planToLocal(f, p).x
    if (x > edge) return 0
    const k = Math.ceil((edge - x) / tread)
    return k <= count ? -k * rise : -depth
  })
}

/** Becken, in dem man steht: zwischen Rolle und Stufen, mit Abstand zu den Wänden */
export function poolBasin(f: Furniture): Basin {
  const iw = f.size.w - 2 * POOL_RIM
  const id = f.size.d - 2 * POOL_RIM
  const pad = 0.28
  const x0 = -iw / 2 + POOL_HOUSING + pad
  const x1 = iw / 2 - POOL_STEPS.count * POOL_STEPS.tread - 0.12
  const z1 = id / 2 - pad
  return {
    id: f.id,
    depth: -f.size.h,
    polygon: [localToPlan(f, x0, -z1), localToPlan(f, x1, -z1), localToPlan(f, x1, z1), localToPlan(f, x0, z1)],
    clamp: (p) => {
      const l = planToLocal(f, p)
      return localToPlan(f, Math.max(x0, Math.min(x1, l.x)), Math.max(-z1, Math.min(z1, l.z)))
    },
  }
}

/** Alle Wege, die von dieser Etage aus begehbar sind, und die Becken darin */
export function walkLinks(home: Home, floor: Floor): { links: WalkLink[]; basins: Basin[] } {
  const links: WalkLink[] = []
  const above = floorAbove(home, floor)
  const below = floorBelow(home, floor)
  if (above)
    for (const f of floor.furniture.filter((x) => isStairs(x.shape)))
      links.push({ id: f.id, itemId: f.id, kind: 'stairs', ...stairWalk(f, above.elevation - floor.elevation), base: 0, start: { kind: 'floor', floorId: floor.id }, end: { kind: 'floor', floorId: above.id } })
  if (below)
    for (const f of below.furniture.filter((x) => isStairs(x.shape)))
      links.push({ id: f.id, itemId: f.id, kind: 'stairs', ...stairWalk(f, floor.elevation - below.elevation), base: below.elevation - floor.elevation, start: { kind: 'floor', floorId: below.id }, end: { kind: 'floor', floorId: floor.id } })
  const basins: Basin[] = []
  for (const f of floor.furniture.filter((x) => x.shape === 'pool')) {
    basins.push(poolBasin(f))
    links.push({ id: `${f.id}-steps`, itemId: f.id, kind: 'pool', ...poolWalk(f), base: 0, start: { kind: 'floor', floorId: floor.id }, end: { kind: 'basin', basinId: f.id } })
  }
  return { links, basins }
}

/** Ort, Höhe (mit Versatz) und Laufrichtung an der Stelle s des Wegs */
export function pathAt(link: WalkLink, s: number): { pos: Vec2; height: number; tangent: Vec2 } {
  const c = link.cum
  const t = Math.max(0, Math.min(link.length, s))
  let lo = 0
  let hi = c.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (c[mid] <= t) lo = mid
    else hi = mid
  }
  const span = c[hi] - c[lo] || 1
  const k = (t - c[lo]) / span
  const a = link.points[lo]
  const b = link.points[hi]
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
  return {
    pos: { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k },
    // Stufen: Höhe des Punkts, auf dem man steht (kein Gleiten zwischen den Stufen)
    height: link.base + (k < 0.5 ? link.heights[lo] : link.heights[hi]),
    tangent: { x: (b.x - a.x) / len, y: (b.y - a.y) / len },
  }
}

/** Ist das Ende („start“ oder „end“) des Wegs dort, wo man gerade steht (Etage oder Becken)? */
export const endIsHere = (end: PathEnd, floorId: string, basinId: string | null): boolean =>
  basinId ? end.kind === 'basin' && end.basinId === basinId : end.kind === 'floor' && end.floorId === floorId

/**
 * Betritt man gerade einen Weg? Man steht nah an einem Ende, das hier liegt, und geht in den Weg hinein.
 * Liefert den Weg und die Stelle s, an der man einsteigt.
 */
export function enterLink(links: readonly WalkLink[], floorId: string, basinId: string | null, pos: Vec2, move: Vec2, reach = 0.42): { link: WalkLink; s: number } | undefined {
  const m = Math.hypot(move.x, move.y)
  if (m < 1e-6) return undefined
  for (const link of links) {
    for (const atEnd of [false, true]) {
      if (!endIsHere(atEnd ? link.end : link.start, floorId, basinId)) continue
      const s = atEnd ? link.length : 0
      const { pos: e, tangent } = pathAt(link, s)
      const inward = atEnd ? { x: -tangent.x, y: -tangent.y } : tangent
      if (Math.hypot(pos.x - e.x, pos.y - e.y) > reach) continue
      if ((move.x * inward.x + move.y * inward.y) / m < 0.5) continue
      return { link, s }
    }
  }
  return undefined
}

/** Ist ein Punkt in einem der Becken? */
export const basinAt = (basins: readonly Basin[], p: Vec2): Basin | undefined => basins.find((b) => pointInPolygon(p, b.polygon))

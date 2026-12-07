import type { Vec2 } from './model'

/**
 * Vermessung aus einem Raumfoto (ohne LiDAR).
 * Grundlage: Die vier Bodenecken eines rechteckigen Raums bilden im Foto ein perspektivisch verzerrtes Viereck.
 * Daraus lässt sich das echte Seitenverhältnis des Bodens berechnen (Zhang & He, „Whiteboard scanning“, 2004),
 * mit der Annahme quadratischer Pixel und Bildmitte als Hauptpunkt. Eine bekannte Länge ergibt dann die Maße.
 */

type V3 = [number, number, number]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

export interface AspectResult {
  /** Verhältnis Kante 1 (A→B) zu Kante 2 (B→C) */
  ratio: number
  /** Geschätzte Brennweite in Pixeln, falls bestimmbar */
  focal: number | null
}

/**
 * Seitenverhältnis eines Rechtecks aus seinen vier Bildecken A, B, C, D (in Umlaufreihenfolge, Bildpixel).
 * Liefert null, wenn die Ecken kein brauchbares Viereck bilden.
 */
export function rectangleAspect(corners: readonly Vec2[], imageSize: { w: number; h: number }): AspectResult | null {
  if (corners.length !== 4 || !isConvex(corners)) return null
  const cx = imageSize.w / 2
  const cy = imageSize.h / 2
  const [A, B, C, D] = corners.map((p): V3 => [p.x - cx, p.y - cy, 1])
  // Zuordnung nach Zhang: m1 = (0,0), m2 = (w,0), m3 = (0,h), m4 = (w,h)
  const m1 = A
  const m2 = B
  const m3 = D
  const m4 = C
  const k2 = dot(cross(m1, m4), m3) / dot(cross(m2, m4), m3)
  const k3 = dot(cross(m1, m4), m2) / dot(cross(m3, m4), m2)
  if (!Number.isFinite(k2) || !Number.isFinite(k3)) return null
  const n2: V3 = [k2 * m2[0] - m1[0], k2 * m2[1] - m1[1], k2 * m2[2] - m1[2]]
  const n3: V3 = [k3 * m3[0] - m1[0], k3 * m3[1] - m1[1], k3 * m3[2] - m1[2]]

  let focal: number | null = null
  const denom = n2[2] * n3[2]
  if (Math.abs(denom) > 1e-9) {
    const f2 = -(n2[0] * n3[0] + n2[1] * n3[1]) / denom
    // Nur plausible Brennweiten (etwa 0,3- bis 5-fache Bildbreite) verwenden
    const span = Math.max(imageSize.w, imageSize.h)
    if (f2 > (0.3 * span) ** 2 && f2 < (5 * span) ** 2) focal = Math.sqrt(f2)
  }
  if (focal === null && Math.abs(denom) > 1e-6 * Math.max(1, Math.abs(n2[0] * n3[0]))) {
    // Starke Perspektive, aber keine plausible Brennweite: Ergebnis wäre unzuverlässig
    return null
  }
  const q = (n: V3) => (focal ? (n[0] ** 2 + n[1] ** 2) / focal ** 2 + n[2] ** 2 : n[0] ** 2 + n[1] ** 2)
  const ratio = Math.sqrt(q(n2) / q(n3))
  return Number.isFinite(ratio) && ratio > 0 ? { ratio, focal } : null
}

/** Ist das Viereck konvex und nicht entartet? */
export function isConvex(pts: readonly Vec2[]): boolean {
  if (pts.length !== 4) return false
  let sign = 0
  for (let i = 0; i < 4; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % 4]
    const c = pts[(i + 2) % 4]
    const z = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)
    if (Math.abs(z) < 1e-9) return false
    const s = Math.sign(z)
    if (sign && s !== sign) return false
    sign = s
  }
  return true
}

/** Homografie (3×3, zeilenweise) aus vier Punktpaaren src → dst. */
export function homography(src: readonly Vec2[], dst: readonly Vec2[]): number[] | null {
  const M: number[][] = []
  for (let i = 0; i < 4; i++) {
    const { x, y } = src[i]
    const { x: u, y: v } = dst[i]
    M.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u])
    M.push([0, 0, 0, x, y, 1, -v * x, -v * y, v])
  }
  // Gauß-Elimination mit Pivotsuche
  for (let c = 0; c < 8; c++) {
    let p = c
    for (let r = c + 1; r < 8; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r
    if (Math.abs(M[p][c]) < 1e-12) return null
    ;[M[c], M[p]] = [M[p], M[c]]
    for (let r = 0; r < 8; r++) {
      if (r === c) continue
      const k = M[r][c] / M[c][c]
      for (let j = c; j < 9; j++) M[r][j] -= k * M[c][j]
    }
  }
  return [...M.map((row, i) => row[8] / row[i]), 1]
}

export function applyHomography(H: readonly number[], p: Vec2): Vec2 {
  const w = H[6] * p.x + H[7] * p.y + H[8]
  return { x: (H[0] * p.x + H[1] * p.y + H[2]) / w, y: (H[3] * p.x + H[4] * p.y + H[5]) / w }
}

/**
 * Maße des Bodens aus Foto-Ecken: Kante 1 (A→B) ist bekannt. Kante 2 (B→C) wird entweder übergeben
 * oder aus der Perspektive geschätzt. Liefert auch die Homografie Foto → Boden (m), um weitere Punkte zu übertragen.
 */
export function measureFloor(
  corners: readonly Vec2[],
  imageSize: { w: number; h: number },
  edge1: number,
  edge2?: number,
): { width: number; depth: number; estimated: boolean; toFloor: number[] } | null {
  if (!(edge1 > 0)) return null
  let depth = edge2 && edge2 > 0 ? edge2 : NaN
  let estimated = false
  if (!Number.isFinite(depth)) {
    const a = rectangleAspect(corners, imageSize)
    if (!a) return null
    depth = edge1 / a.ratio
    estimated = true
  }
  const H = homography(corners, [
    { x: 0, y: 0 },
    { x: edge1, y: 0 },
    { x: edge1, y: depth },
    { x: 0, y: depth },
  ])
  if (!H) return null
  return { width: edge1, depth, estimated, toFloor: H }
}
